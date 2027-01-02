import type { AnyNode, Function as FunctionNode, Pattern, Program, Statement } from "acorn";

/**
 * Adds recording calls to JavaScript for debug mode, without moving any line. They go to a `__jq` object in scope
 * (see `Recorder.forFile`): `enter`, `fail` and `exit` around every function, `step` before every statement with the
 * variables that have a value by then, and `ret` around returned values. `program` must be parsed from `code` with
 * `locations` and `preserveParens`. Also returns the lines that can hold a breakpoint.
 * With `whole`, what stands outside all functions is recorded too, for a program that runs from top to bottom.
 */
export function instrument(code: string, program: Program, whole = false): { code: string; lines: Set<number> } {
  const lines = new Set<number>();
  // At one position, text that ends something must come before text that starts something.
  const opening = new Map<number, string>();
  const closing = new Map<number, string>();
  const open = (at: number, text: string) => opening.set(at, (opening.get(at) ?? "") + text);
  const close = (at: number, text: string) => closing.set(at, (closing.get(at) ?? "") + text);

  const lineOf = (node: AnyNode) => node.loc!.start.line;
  const object = (names: string[]) => `{${[...new Set(names)].join(",")}}`;
  const step = (node: AnyNode, names: string[]) => {
    lines.add(lineOf(node));
    return `__jq.step(${lineOf(node)},${object(names)},${node.loc!.start.column});`;
  };

  function statements(list: Statement[], names: string[]): void {
    const known = [...names];
    for (const node of list) {
      const silent = node.type === "FunctionDeclaration" || node.type === "EmptyStatement"
        || (node.type === "ExpressionStatement" && node.directive !== undefined);
      if (!silent) open(node.start, step(node, known));
      visit(node, known);
      known.push(...declared(node));
    }
  }

  /** The body of an `if` or a loop, which may be a single statement without braces. */
  function body(node: Statement, names: string[]): void {
    if (node.type === "BlockStatement") {
      // Even an empty loop needs a step, or an endless one could not be stopped.
      if (node.body.length === 0) open(node.start + 1, step(node, names));
      return statements(node.body, names);
    }
    open(node.start, `{${step(node, names)}`);
    visit(node, names);
    close(node.end, "}");
  }

  function functionNode(node: FunctionNode, names: string[], name: string): void {
    if (node.async || node.generator) return; // these pause midway, which the recording can't follow
    for (const param of node.params) visit(param, names);
    const known = [...names, ...node.params.flatMap(patternNames)];
    const start = `__jq.enter(${JSON.stringify(name)});try{`;
    const end = "}catch(e){__jq.fail(e);throw e}finally{__jq.exit()}";
    if (node.body.type === "BlockStatement") {
      open(node.body.start + 1, start);
      statements(node.body.body, known);
      close(node.body.end - 1, end);
    } else {
      open(node.body.start, `{${start}${step(node.body, known)}return `);
      returned(node.body, known, lineOf(node.body));
      close(node.body.end, `${end}}`);
    }
  }

  function returned(value: AnyNode, names: string[], line: number): void {
    open(value.start, `__jq.ret(${line},${object(names)},(`);
    visit(value, names);
    close(value.end, "))");
  }

  function visit(node: AnyNode, names: string[], name = "(anonymous)"): void {
    switch (node.type) {
      case "FunctionDeclaration":
        // It can be called before variables around it have values, so only its own are recorded.
        return functionNode(node, [], node.id?.name ?? name);
      case "FunctionExpression":
      case "ArrowFunctionExpression":
        return functionNode(node, names, node.type === "FunctionExpression" && node.id ? node.id.name : name);
      case "ClassDeclaration":
      case "ClassExpression":
        return children(node, []);
      case "VariableDeclarator":
        if (node.init) visit(node.init, names, node.id.type === "Identifier" ? node.id.name : name);
        return;
      case "Property":
      case "MethodDefinition":
      case "PropertyDefinition":
        if (node.computed) visit(node.key, names);
        if (node.value) visit(node.value, names, node.key.type === "Identifier" ? node.key.name : name);
        return;
      case "BlockStatement":
        return statements(node.body, names);
      case "ReturnStatement":
        if (node.argument) returned(node.argument, names, lineOf(node));
        return;
      case "IfStatement":
        visit(node.test, names);
        body(node.consequent, names);
        if (node.alternate) body(node.alternate, names);
        return;
      case "WhileStatement":
      case "DoWhileStatement":
        visit(node.test, names);
        return body(node.body, names);
      case "ForStatement": {
        const inside = [...names, ...(node.init ? declared(node.init) : [])];
        if (node.init) visit(node.init, names);
        if (node.test) visit(node.test, inside);
        if (node.update) visit(node.update, inside);
        return body(node.body, inside);
      }
      case "ForInStatement":
      case "ForOfStatement":
        visit(node.right, names);
        return body(node.body, [...names, ...declared(node.left)]);
      case "SwitchStatement":
        visit(node.discriminant, names);
        for (const option of node.cases) {
          if (option.test) visit(option.test, names);
          statements(option.consequent, names);
        }
        return;
      case "CatchClause":
        return statements(node.body.body, [...names, ...(node.param ? patternNames(node.param) : [])]);
      default:
        return children(node, names);
    }
  }

  function children(node: AnyNode, names: string[]): void {
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child.type === "string") visit(child as AnyNode, names);
      }
    }
  }

  if (whole) statements(program.body as Statement[], []);
  else children(program, []);

  const positions = [...new Set([...opening.keys(), ...closing.keys()])].sort((a, b) => a - b);
  let out = "";
  let last = 0;
  for (const at of positions) {
    out += code.slice(last, at) + (closing.get(at) ?? "") + (opening.get(at) ?? "");
    last = at;
  }
  return { code: out + code.slice(last), lines };
}

function declared(node: AnyNode): string[] {
  if (node.type === "VariableDeclaration") return node.declarations.flatMap((item) => patternNames(item.id));
  return [];
}

function patternNames(pattern: Pattern): string[] {
  switch (pattern.type) {
    case "Identifier": return [pattern.name];
    case "ObjectPattern":
      return pattern.properties.flatMap((item) => patternNames(item.type === "RestElement" ? item : item.value));
    case "ArrayPattern": return pattern.elements.flatMap((item) => (item ? patternNames(item) : []));
    case "RestElement": return patternNames(pattern.argument);
    case "AssignmentPattern": return patternNames(pattern.left);
    default: return [];
  }
}
