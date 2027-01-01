// Finds where the names in a program are made and used, and what a value is made of. It reads the code, and never runs it.
import { typescriptLanguage } from "@codemirror/lang-javascript";
import type { SyntaxNode } from "@lezer/common";

export interface CodeFile {
  path: string;
  source: string;
}

export interface NamePlace {
  path: string;
  from: number;
  to: number;
}

export interface FoundName {
  name: string;
  /** Where it is made. */
  made: NamePlace;
  /** Everywhere else it stands, apart from imports. */
  uses: NamePlace[];
}

interface Binding {
  name: string;
  node: SyntaxNode;
  uses: SyntaxNode[];
  /** For an imported name: the module, and its name there. */
  imported?: { from: string; name: string };
}

interface FileNames {
  source: string;
  bindings: Binding[];
  top: Map<string, Binding>;
  /** Names that are used but not made here. */
  free: string[];
  freeAt: { name: string; from: number }[];
  /** What a name means at this place. */
  resolve(name: string, at: SyntaxNode): Binding | undefined;
}

/** Finds the variable, function or type that stands at a position. */
export function findName(files: CodeFile[], path: string, at: number): FoundName | undefined {
  const file = files.find((item) => item.path === path);
  if (!file) return undefined;
  const here = read(file.source).bindings.find(({ node, uses }) => [node, ...uses].some(({ from, to }) => from <= at && at <= to));
  const home = here && follow(files, path, here);
  if (!home) return undefined;
  const uses = files.flatMap((other) => read(other.source).bindings
    .filter((binding) => follow(files, other.path, binding)?.binding === home.binding)
    .flatMap((binding) => binding.uses.map(({ from, to }) => ({ path: other.path, from, to }))));
  const { name, node } = home.binding;
  return { name, made: { path: home.path, from: node.from, to: node.to }, uses };
}

/** The names a program uses without making them, such as `console`. */
export const freeNames = (source: string): string[] => read(source).free;
/** The same with every place where they are used. */
export const freePlaces = (source: string): { name: string; from: number }[] => read(source).freeAt;

/** The names a program makes outside its loops, blocks and functions. */
export const madeNames = (source: string): string[] => [...read(source).top.keys()];

/** Where a program makes one of those names. */
export function placeOfName(source: string, name: string): { from: number; to: number } | undefined {
  const node = read(source).top.get(name)?.node;
  return node && { from: node.from, to: node.to };
}

/** The names whose value a program replaces, or may change by calling something on it, as in `scores.push(1)`. */
export function changedNames(source: string): string[] {
  const found = new Set<string>();
  typescriptLanguage.parser.parse(source).topNode.cursor().iterate(({ node }) => {
    if (!["AssignmentExpression", "PostfixExpression", "UnaryExpression", "CallExpression"].includes(node.name)) return;
    let target = node.name === "UnaryExpression" ? node.lastChild : node.firstChild;
    if (node.name === "CallExpression" && target?.name !== "MemberExpression") return;
    while (target?.name === "MemberExpression") target = target.firstChild;
    if (target?.name === "VariableName") found.add(source.slice(target.from, target.to));
  });
  return [...found];
}

/** Follows imports to the file that makes the name. A name from a package leads to its import. */
function follow(files: CodeFile[], path: string, binding: Binding, steps = 0): { path: string; binding: Binding } | undefined {
  const { imported } = binding;
  if (!imported?.from.startsWith(".") || steps > 9) return { path, binding };
  const target = new URL(imported.from, `file:///${path}`).pathname.slice(1).replace(/\.ts$/, "");
  const file = files.find((item) => item.path === `${target}.ts` || item.path === `${target}/index.ts`);
  const next = file && read(file.source).top.get(imported.name);
  return next ? follow(files, file.path, next, steps + 1) : { path, binding };
}

const cache = new Map<string, FileNames>();

function read(source: string): FileNames {
  const known = cache.get(source);
  if (known) return known;
  if (cache.size > 60) cache.clear();
  const names = analyse(source);
  cache.set(source, names);
  return names;
}

const SCOPES = ["Script", "Block", "ForStatement", "CatchClause", "SwitchBody"];
const isScope = (node: SyntaxNode) => SCOPES.includes(node.name) || node.getChild("ParamList") !== null;

function analyse(source: string): FileNames {
  const root = typescriptLanguage.parser.parse(source).topNode;
  const textOf = ({ from, to }: SyntaxNode) => source.slice(from, to);
  const scopes = new Map<number, Map<string, Binding>>(); // by node id and start, because node objects are made anew
  const keyOf = (node: SyntaxNode) => node.from * 1000 + node.type.id;
  const bindings: Binding[] = [];
  const used: SyntaxNode[] = [];

  root.cursor().iterate(({ node }) => {
    const parent = node.parent!;
    if (node.name === "VariableDefinition" || node.name === "TypeDefinition") {
      // A function's own name belongs outside it, and its parameters inside.
      let scope = parent.getChild("ParamList") && parent.name !== "ArrowFunction" ? parent.parent! : parent;
      while (!isScope(scope) && scope.parent) scope = scope.parent;
      const names = scopes.get(keyOf(scope)) ?? new Map<string, Binding>();
      scopes.set(keyOf(scope), names);
      const name = textOf(node);
      if (names.has(name)) return void used.push(node);
      const binding: Binding = { name, node, uses: [] };
      if (parent.name === "ImportGroup") {
        const original = node.prevSibling?.name === "as" ? node.prevSibling.prevSibling! : node;
        const module = parent.parent!.getChild("String");
        if (module) binding.imported = { from: textOf(module).slice(1, -1), name: textOf(original) };
      }
      names.set(name, binding);
      bindings.push(binding);
    } else if (node.name === "VariableName" || node.name === "TypeName") {
      if (parent.name !== "ImportGroup") used.push(node);
    } else if (node.name === "PropertyDefinition" && parent.name === "Property" && !node.nextSibling && !node.prevSibling) {
      used.push(node); // { board } is short for { board: board }
    }
  });

  const resolve = (name: string, at: SyntaxNode) => {
    for (let node: SyntaxNode | null = at; node; node = node.parent) {
      const found = isScope(node) && scopes.get(keyOf(node))?.get(name);
      if (found) return found;
    }
    return undefined;
  };
  const freeAt: { name: string; from: number }[] = [];
  for (const node of used) {
    const binding = resolve(textOf(node), node);
    if (binding) binding.uses.push(node);
    else freeAt.push({ name: textOf(node), from: node.from });
  }
  return { source, bindings, top: scopes.get(keyOf(root)) ?? new Map(), free: [...new Set(freeAt.map(({ name }) => name))], freeAt, resolve };
}

/** What a value is, as far as the code says so plainly. */
export type Shape =
  | { kind: "list"; of: Typed | undefined }
  | { kind: "text" }
  | { kind: "console" }
  | { kind: "object"; members: { name: string; type: string; typed: Typed }[] };

/** A type or a value in some file, to be looked at when it is needed. */
interface Typed {
  path: string;
  node: SyntaxNode;
}

/** What stands before a dot, such as `state.board`. Undefined when that isn't certain, so that nothing wrong is suggested. */
export function shapeBefore(files: CodeFile[], path: string, dot: number): Shape | undefined {
  const file = files.find((item) => item.path === path);
  if (!file) return undefined;
  const node = typescriptLanguage.parser.parse(file.source).resolveInner(dot, -1);
  let whole = node;
  while (whole.parent && whole.parent.to === dot && ["MemberExpression", "CallExpression", "ArrayExpression"].includes(whole.parent.name)) whole = whole.parent;
  return shapeOf(files, { path, node: whole }, 0);
}

function shapeOf(files: CodeFile[], { path, node }: Typed, depth: number): Shape | undefined {
  if (depth > 20) return undefined;
  const names = read(files.find((file) => file.path === path)!.source);
  const text = names.source.slice(node.from, node.to);
  const again = (next: SyntaxNode | null | undefined, where = path) => (next ? shapeOf(files, { path: where, node: next }, depth + 1) : undefined);
  switch (node.name) {
    case "String": case "TemplateString": return { kind: "text" };
    case "ArrayExpression": case "ArrayType": {
      const first = node.name === "ArrayType" ? node.firstChild! : node.firstChild!.nextSibling;
      return { kind: "list", of: first && !["]", ","].includes(first.name) ? { path, node: first } : undefined };
    }
    case "ObjectType":
      return {
        kind: "object",
        members: node.getChildren("PropertyType").flatMap((property) => {
          const name = property.getChild("PropertyDefinition");
          const type = property.getChild("TypeAnnotation")?.lastChild;
          return name && type ? [{ name: names.source.slice(name.from, name.to), type: names.source.slice(type.from, type.to), typed: { path, node: type } }] : [];
        }),
      };
    case "VariableName": case "TypeName": {
      if (text === "string") return { kind: "text" };
      const binding = names.resolve(text, node);
      if (!binding) return text === "console" ? { kind: "console" } : undefined;
      const home = follow(files, path, binding)!;
      return shapeOfMade(files, home.path, home.binding.node, depth + 1);
    }
    case "CallExpression": {
      const called = node.firstChild!;
      const binding = called.name === "VariableName" ? names.resolve(names.source.slice(called.from, called.to), called) : undefined;
      const home = binding && follow(files, path, binding);
      const made = home?.binding.node.parent;
      return made?.name === "FunctionDeclaration" ? again(made.getChild("TypeAnnotation")?.lastChild, home!.path) : undefined;
    }
    case "MemberExpression": {
      const whole = again(node.firstChild);
      if (whole?.kind === "list" && node.getChild("[")) return whole.of && shapeOf(files, whole.of, depth + 1);
      const last = node.lastChild!;
      const member = whole?.kind === "object" && whole.members.find(({ name }) => name === names.source.slice(last.from, last.to));
      return member ? shapeOf(files, member.typed, depth + 1) : undefined;
    }
    default: return undefined;
  }
}

/** The shape of a variable, parameter or type, from the place that makes it. */
function shapeOfMade(files: CodeFile[], path: string, made: SyntaxNode, depth: number): Shape | undefined {
  const parent = made.parent!;
  const next = (node: SyntaxNode | null | undefined) => (node ? shapeOf(files, { path, node }, depth) : undefined);
  if (parent.name === "InterfaceDeclaration") return next(parent.getChild("ObjectType"));
  if (parent.name === "TypeAliasDeclaration") return next(parent.lastChild!.name === ";" ? parent.lastChild!.prevSibling : parent.lastChild);
  if (parent.name === "ForOfSpec") {
    const list = next(parent.getChild("of")?.nextSibling);
    return list?.kind === "list" && list.of ? shapeOf(files, list.of, depth) : undefined;
  }
  if (parent.name !== "VariableDeclaration" && parent.name !== "ParamList") return undefined;
  const after = made.nextSibling;
  if (after?.name === "TypeAnnotation") return next(after.lastChild);
  return after?.name === "Equals" ? next(after.nextSibling) : undefined;
}
