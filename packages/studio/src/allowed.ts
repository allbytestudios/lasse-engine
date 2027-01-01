// Looks at a program before it runs, and says in plain words what it can't use. This isn't what keeps the page safe: code can hide what it does, and the closed
// frame around it stops it then (`sandbox/closed-page.ts`). It gives a clear message at the right line, and stops what nobody writes by accident.
import type { AnyNode, Program } from "acorn";
import browserNames from "./generated/browser-names";
import { freePlaces, madeNames } from "./names";

export interface Rules {
  /** Names of the browser that this code may use, such as "setTimeout". */
  names?: readonly string[];
  /** The longest that the code may be, in characters. Default 10,000. */
  longest?: number;
  /** The programs above, whose names it can use. */
  above?: readonly string[];
}

const LONGEST = 10_000;
/** What turns text into code, or hands over everything at once. */
const NEVER = new Set(["eval", "Function", "globalThis", "WebAssembly", "importScripts"]);
/** What browsers add, but every program may use. */
const HARMLESS = new Set(["structuredClone"]);
const BROWSER = new Set(browserNames.split(" "));
/** Names that the browser has, but that people also give to their own variables. They may come from a program above, so they only count when those are known. */
const WORDS = new Set("name status event length top parent open close closed stop find print origin history location screen external focus blur scroll self frames opener".split(" "));
const PACKAGE = /^@lasse-engine\/[\w-]+$/;

/** The first thing that this code can't use. `code` is the program without its types, and `program` was parsed from it with `locations`. */
export function notAllowed(code: string, program: Program, { names = [], longest = LONGEST, above }: Rules = {}): { error: string; line?: number } | undefined {
  if (code.length > longest) return { error: `This code is too long: it has ${code.length.toLocaleString("en")} characters, and ${longest.toLocaleString("en")} is the most` };
  const made = new Set(above?.flatMap(madeNames));
  const stops = (name: string) => !names.includes(name) && !made.has(name)
    && (NEVER.has(name) || name.startsWith("__jq") || /^(webkit|moz)[A-Z]/.test(name) || (BROWSER.has(name) && !HARMLESS.has(name) && (above !== undefined || !WORDS.has(name))));
  const found = freePlaces(code).filter(({ name }) => stops(name)).map(({ name, from }) => ({ error: unavailable(name), line: code.slice(0, from).split("\n").length }));
  const add = (node: AnyNode, error: string) => void found.push({ error, line: node.loc!.start.line });

  const look = (node: AnyNode): void => {
    if (node.type === "ImportExpression") add(node, "`import()` isn't available here. Write the import at the top of the file");
    else if (node.type === "MetaProperty" && node.meta.name === "import") add(node, unavailable("import.meta"));
    else if (node.type === "MemberExpression" && isHidden(node.property, node.computed)) add(node.property, unavailable(nameOf(node.property)!));
    else if (node.type === "ObjectPattern") {
      for (const one of node.properties) if (one.type === "Property" && isHidden(one.key, one.computed)) add(one, unavailable(nameOf(one.key)!));
    } else if ((node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") && node.source) {
      const from = String(node.source.value);
      if (!/^\.{1,2}\//.test(from) && !PACKAGE.test(from)) add(node, `This imports "${from}". Only the project's own files and the engine can be imported`);
    }
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child.type === "string") look(child as AnyNode);
    }
  };
  look(program);
  return found.sort((a, b) => a.line - b.line)[0];
}

const unavailable = (name: string) => `\`${name}\` isn't available here`;

/** The ways from any value to what made it, and from there to code made of text. */
const isHidden = (key: AnyNode, computed: boolean) => (computed ? key.type !== "Identifier" : true) && /^(constructor|__proto__)$/.test(nameOf(key) ?? "");
function nameOf(key: AnyNode): string | undefined {
  if (key.type === "ParenthesizedExpression") return nameOf(key.expression);
  if (key.type === "Identifier") return key.name;
  if (key.type === "TemplateLiteral" && key.expressions.length === 0) return key.quasis[0]!.value.cooked ?? undefined;
  return key.type === "Literal" ? String(key.value) : undefined;
}
