// Where files name other files: imports in code, and scenes in code, in scene files and in `game.json`. With it, files can move without breaking anything. Needs no page.
import { typescriptLanguage } from "@codemirror/lang-javascript";
import { endings, folderOf, sceneName, type Texts } from "./build";
import { lastOf, linkTo, resolve } from "./paths";

type SyntaxNode = ReturnType<typeof typescriptLanguage.parser.parse>["topNode"];

/** One place in a file that names another one. */
export interface Named {
  line: number;
  /** The file that it means. */
  target: string;
  /** False for a text that is the same as the name of a scene, and may mean something else. */
  sure: boolean;
}
interface Found extends Named {
  kind: "import" | "scene";
  /** Where the text is, without its quotes. */
  from: number;
  to: number;
  text: string;
  /** A node gets its name from its scene, because it has none itself. */
  givesName: boolean;
  /** Something is made with the name of the scene, and other lines may look for it. */
  makesName: boolean;
}

/** A place that may still have an old name. */
export interface Doubt { path: string; line: number; text: string }

/** All places in a file that name another file of the project. */
export function namesIn(path: string, source: string, paths: readonly string[]): Named[] {
  return findIn(path, source, new Set(paths), paths).map(({ line, target, sure }) => ({ line, target, sure }));
}

/** Where an import leads, in the order in which a running game looks for it. */
const choicesFor = (from: string, to: string): string[] => {
  const target = resolve(from, to);
  return target === undefined ? [] : [target, `${target}.ts`, `${target}/index.ts`];
};

function findIn(path: string, source: string, known: ReadonlySet<string>, paths: readonly string[]): Found[] {
  const isCode = path.endsWith(endings.code), isSettings = lastOf(path) === endings.settings;
  if (!isCode && !isSettings && !path.endsWith(endings.scene)) return [];
  const found: Found[] = [], folder = folderOf(path, paths);
  // Data is read as a value in code, which it is, so both have the same tree.
  const before = isCode ? "" : "(", text = before + source;
  const read = (node: SyntaxNode) => text.slice(node.from + 1, node.to - 1);
  const add = (node: SyntaxNode, more: Pick<Found, "kind" | "target"> & Partial<Found>) => {
    const from = node.from + 1 - before.length, to = node.to - 1 - before.length;
    found.push({ sure: true, givesName: false, makesName: false, line: source.slice(0, from).split("\n").length, from, to, text: source.slice(from, to), ...more });
  };
  typescriptLanguage.parser.parse(text).iterate({
    enter({ name, node }) {
      if (name !== "String") return;
      const value = read(node), { parent } = node;
      if (!parent || value === "" || value.includes("\\")) return;
      const callee = parent.name === "ArgList" && parent.firstChild?.nextSibling?.from === node.from ? parent.prevSibling : null;
      if (isCode && (/^(Import|Export)Declaration$/.test(parent.name) || callee?.name === "DynamicImport" || callee?.name === "import")) {
        const target = /^\.{1,2}(\/|$)/.test(value) ? choicesFor(path, value).find((one) => known.has(one)) : undefined;
        if (target !== undefined) add(node, { kind: "import", target });
        return;
      }
      const target = `${folder}${value}${endings.scene}`;
      if (!known.has(target) || folderOf(target, paths) !== folder) return;
      if (isCode) {
        const call = callee ? text.slice(callee.from, callee.to) : "";
        // The name of a node, which is no scene.
        if (/\.find$/.test(call) || parent.name === "Property" && parent.firstChild?.from === node.from) return;
        add(node, { kind: "scene", target, sure: /\bworld\s*\.\s*(go|add)$/.test(call), makesName: /\.\s*add$/.test(call) });
        return;
      }
      if (parent.name !== "Property" || parent.firstChild!.from === node.from) {
        if (inScripts(parent, read)) add(node, { kind: "scene", target, sure: false });
        return;
      }
      const key = read(parent.firstChild!), inside = inScripts(parent, read);
      if (key === "scene" || key === "room" || (key === "start" && isSettings && parent.parent?.parent?.name === "ParenthesizedExpression")) {
        const others = parent.parent!.getChildren("Property").map((one) => read(one.firstChild!)), isStep = others.includes("do");
        add(node, { kind: "scene", target, givesName: key === "scene" && !inside && !isStep && !others.includes("name"), makesName: key === "scene" && isStep });
      } else if (inside) add(node, { kind: "scene", target, sure: false });
    },
  });
  return found;
}

/** Whether a value in a file of data is a setting of a script, which can mean anything. */
function inScripts(from: SyntaxNode, read: (node: SyntaxNode) => string): boolean {
  for (let node: SyntaxNode | null = from; node; node = node.parent) if (node.name === "Property" && node.firstChild && read(node.firstChild) === "scripts") return true;
  return false;
}

/**
 * The texts of all files after some of them have moved, so that everything still finds what it found before. They come back under their old paths. `moves` has the new path of each file that moves.
 * What can't be decided is in `doubts`, under its new path.
 */
export function afterMoves(texts: Texts, moves: ReadonlyMap<string, string>): { texts: Record<string, string>; doubts: Doubt[] } {
  const now = (path: string) => moves.get(path) ?? path, paths = Object.keys(texts), later = paths.map(now);
  const known = new Set(paths), knownLater = new Set(later), result: Record<string, string> = {}, doubts: Doubt[] = [];
  for (const [path, source] of Object.entries(texts)) {
    const here = now(path), folder = folderOf(here, later);
    let text = source;
    for (const { from, to, line, target, kind, sure, text: old, givesName, makesName } of findIn(path, source, known, paths).reverse()) {
      const there = now(target);
      if (kind === "import") {
        if (choicesFor(here, old).find((one) => knownLater.has(one)) !== there) text = text.slice(0, from) + newImport(here, there, old, path, target, knownLater) + text.slice(to);
        continue;
      }
      const reached = folderOf(there, later) === folder, name = reached ? sceneName(there, folder) : undefined;
      if (name === old) continue;
      if (!sure || name === undefined) {
        doubts.push({ path: here, line, text: old });
        continue;
      }
      const renamed = lastOf(name) !== lastOf(old);
      // Scripts find the node by this name, so it keeps it.
      text = `${text.slice(0, from)}${name}${givesName && renamed ? `", "name": "${lastOf(old)}` : ""}${text.slice(to)}`;
      if (makesName && renamed) doubts.push({ path: here, line, text: lastOf(old) });
    }
    result[path] = text;
  }
  return { texts: result, doubts: doubts.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line) };
}

/** Written the same way as before: with or without `.ts`, and with or without `index`. */
function newImport(from: string, to: string, old: string, oldFrom: string, oldTo: string, known: ReadonlySet<string>): string {
  const full = linkTo(from, to), way = choicesFor(oldFrom, old).indexOf(oldTo);
  const short = way === 0 ? full : way === 2 && /.\/index\.ts$/.test(full) ? full.slice(0, -"/index.ts".length) : full.slice(0, -".ts".length);
  return choicesFor(from, short).find((one) => known.has(one)) === to ? short : full;
}
