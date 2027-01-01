// Scenes in a program: what `scene("battle/fight", { enemy: "bear", armor: slider(3, 0, 10) })` asks for, and where its controls stand in the code. Needs no page.
import { typescriptLanguage } from "@codemirror/lang-javascript";
import { freeNames } from "@lasse-engine/studio/src/tools";

type Simple = string | number | boolean;

/** How a setting can be changed below the scene. */
export type Control =
  | { kind: "slider"; low: number; high: number; step: number }
  | { kind: "toggle" }
  | { kind: "choice"; options: Simple[] }
  | { kind: "color" };

export interface Setting { value: unknown; control?: Control }

/** One call of `scene`. */
export interface SceneCall {
  scene: string;
  /** What to call it below the code, when several are next to each other. */
  title?: string;
  settings: Record<string, Setting>;
  /** Where the call stands. */
  line?: number;
}

/** What plays scenes, which a project brings along. A scene that is there stays until the next one runs. */
export interface SceneView {
  /** Gives what is wrong, if it can't start. Without a `path` it is something in the call itself. */
  run(scene: string, settings: Record<string, unknown>): Promise<{ message: string; path?: string; line?: number } | undefined>;
  /** Changes settings while it runs. */
  set(values: Record<string, unknown>): void;
  focus(): void;
  destroy(): void;
}
export type OpenScene = (place: HTMLElement, options: { title: string; onAgain(): void }) => SceneView;

/** A browser has about 16 drawing surfaces for all its pages, so a program can't have many. */
export const MOST_SCENES = 6;

const isSimple = (value: unknown): value is Simple => ["string", "number", "boolean"].includes(typeof value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads what the sandbox sent. Anyone's code runs there, so it could be anything. */
export function readScenes(data: unknown, lineOf: (line: number) => number | undefined): SceneCall[] {
  return (Array.isArray(data) ? data : []).slice(0, MOST_SCENES).flatMap((item): SceneCall[] => {
    if (!isObject(item) || typeof item.scene !== "string" || !isObject(item.settings)) return [];
    const line = Number.isInteger(item.line) && (item.line as number) > 0 ? lineOf(item.line as number) : undefined;
    const settings = Object.entries(item.settings).flatMap(([name, setting]): [string, Setting][] => {
      if (!isObject(setting)) return [];
      const control = readControl(setting.control, setting.value);
      return [[name, { value: setting.value, ...(control && { control }) }]];
    });
    return [{ scene: item.scene.slice(0, 300), ...(typeof item.title === "string" && { title: item.title.slice(0, 200) }), settings: Object.fromEntries(settings), ...(line !== undefined && { line }) }];
  });
}

function readControl(data: unknown, value: unknown): Control | undefined {
  if (!isObject(data)) return undefined;
  const { kind, low, high, step, options } = data;
  if (kind === "slider") return [value, low, high, step].every(Number.isFinite) ? { kind, low: low as number, high: high as number, step: step as number } : undefined;
  if (kind === "toggle") return typeof value === "boolean" ? { kind } : undefined;
  if (kind === "color") return typeof value === "string" ? { kind } : undefined;
  return kind === "choice" && Array.isArray(options) && options.every(isSimple) ? { kind, options: options.slice(0, 100) } : undefined;
}

// ---- The code and the controls are the same thing ----

export interface CodeChange { from: number; to: number; insert: string }

const CONTROLS = ["slider", "toggle", "choice", "color"];
type Tree = ReturnType<typeof typescriptLanguage.parser.parse>["topNode"];
const children = (node: Tree): Tree[] => {
  const all: Tree[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) all.push(child);
  return all;
};
const isPunctuation = ({ name }: Tree) => /^[^\w]+$/.test(name) || name.endsWith("Comment");
const argumentsOf = (call: Tree): Tree[] => {
  const list = call.getChild("ArgList");
  return list ? children(list).filter((node) => !isPunctuation(node)) : [];
};
const callee = (call: Tree, source: string) => (call.firstChild?.name === "VariableName" ? source.slice(call.firstChild.from, call.firstChild.to) : undefined);

function sceneCalls(source: string): Tree[] {
  const calls: Tree[] = [];
  typescriptLanguage.parser.parse(source).iterate({ enter: ({ node }) => { if (node.name === "CallExpression" && callee(node, source) === "scene") calls.push(node); } });
  return calls;
}

/** Which of the program's calls of `scene` stands on this line, counted from 0. Undefined when there isn't exactly one. */
export function callOnLine(source: string, line: number): number | undefined {
  const found = sceneCalls(source).flatMap(({ from }, i) => (source.slice(0, from).split("\n").length === line ? [i] : []));
  return found.length === 1 ? found[0] : undefined;
}

/**
 * The changes that give a control another value in the code. Undefined when the value doesn't stand right there, such as one that is calculated, or when the code
 * says something else by now.
 */
export function changeInCode(source: string, call: number, name: string, before: unknown, value: unknown): CodeChange[] | undefined {
  const settings = sceneCalls(source)[call] && argumentsOf(sceneCalls(source)[call]!)[1];
  if (settings?.name !== "ObjectExpression") return undefined;
  for (const property of settings.getChildren("Property")) {
    const key = property.firstChild, control = property.lastChild;
    if (!key || !control || source.slice(key.from, key.to).replace(/^["']|["']$/g, "") !== name) continue;
    if (control.name !== "CallExpression" || !CONTROLS.includes(callee(control, source) ?? "")) return undefined;
    const values = argumentsOf(control), textOf = ({ from, to }: Tree) => source.slice(from, to);
    const read = (node: Tree): unknown => {
      const text = textOf(node);
      if (node.name === "String") return text.slice(1, -1);
      return /^(true|false|-?[\d.]+(e-?\d+)?)$/.test(text) ? JSON.parse(text.replace(/^(-?)\./, "$10.").replace(/\.$/, "")) : undefined;
    };
    const [first] = values;
    if (!first || read(first) !== before) return undefined;
    if (callee(control, source) !== "choice") return [{ from: first.from, to: first.to, insert: JSON.stringify(value) }];
    // The first one is the chosen one, so the two change places.
    const other = values.find((node) => read(node) === value);
    if (!other || other.from === first.from) return undefined;
    return [{ from: first.from, to: first.to, insert: textOf(other) }, { from: other.from, to: other.to, insert: textOf(first) }];
  }
  return undefined;
}

// ---- Types ----

const declarations: Record<string, string> = {
  scene: "declare function scene(name: string, settings?: Record<string, unknown>, options?: { name?: string }): void;",
  slider: "declare function slider(value: number, low?: number, high?: number, step?: number): number;",
  toggle: "declare function toggle(value: boolean): boolean;",
  choice: "declare function choice<T extends string | number | boolean>(...values: T[]): T;",
  color: "declare function color(value: string): string;",
};

/** What the type checker has to know about these words, for the ones that the programs use and don't make themselves. */
export function sceneTypes(source: string, above: string[]): string[] {
  const used = new Set([source, ...above].flatMap(freeNames));
  const wanted = Object.keys(declarations).filter((name) => used.has(name));
  return wanted.length === 0 ? above : [wanted.map((name) => declarations[name]).join("\n"), ...above];
}
