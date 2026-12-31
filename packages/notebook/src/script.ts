// Turns a program of a notebook into a script for the sandbox, and reads what comes back.
import { neededPrograms, compile } from "@lasse-engine/studio/src/tools";
import { read } from "./read";
import { parse, parseExpressionAt, type Expression, type ModuleDeclaration, type Node, type Pattern, type Statement } from "acorn";
import { transform } from "sucrase";
import worker from "./generated/program";

export interface Problem {
  message: string;
  line?: number;
}

export interface Value {
  text: string;
  /** Missing for what can't leave the sandbox, such as a function. */
  value?: unknown;
}

/** What a program did. */
export interface ProgramResult {
  /** The lines it printed. */
  output: string[];
  /** What its own variables held at the end. Empty when it didn't get there. */
  values: Record<string, Value>;
  /** Why it could not start, or why it stopped. */
  error?: Problem;
  /** The values to compare with, and the answers to the questions, in the order in which they were given. */
  expected: Value[];
  answers: { yes: boolean; error?: string }[];
}

/** All of it is code, as text. */
export interface Changes {
  /** Other starting values, by the name of the variable. */
  given?: Record<string, string>;
  /** Other versions of functions, objects and classes, by name. */
  swaps?: Record<string, string>;
  /** Values that a test compares with. */
  expected?: string[];
  /** Questions about the program's variables. */
  questions?: string[];
  /** It is a file of a project, so it may export things. */
  isFile?: boolean;
  /** Whether it may use a single `&` or `|`. Default true. */
  bits?: boolean;
}

export interface Script {
  code: string;
  /** Turns what the sandbox sent into a result. */
  read(data: unknown): ProgramResult;
}

type Statements = (Statement | ModuleDeclaration)[];
const toJs = (source: string) => transform(source, { transforms: ["typescript"], disableESTransforms: true }).code;
const statementsOf = (code: string): Statements => parse(code, { ecmaVersion: "latest", sourceType: "module" }).body;
const countLines = (text: string) => text.split("\n").length;

/** Makes a script, or says what is wrong. `above` are the programs that this one can use: they run first, without printing. */
export function toScript(source: string, above: string[] = [], { given = {}, swaps = {}, expected = [], questions = [], isFile = false, bits = true }: Changes = {}): Script | { error: Problem } {
  const compiled = read(source, { bits });
  if ("error" in compiled) return { error: { message: compiled.error, ...(compiled.line && { line: compiled.line }) } };
  const own = isFile ? withoutExports(toJs(source)) : toJs(source);
  if (statementsOf(own).some(({ type }) => /^(Import|Export)/.test(type))) {
    return { error: { message: isFile ? "A test can't try a file yet that imports others or exports a list of names." : "A program in a notebook is a single file, so it can't use import or export." } };
  }
  const needed = neededPrograms(source, above);
  if (needed.some((other) => "error" in read(other, { bits }))) {
    return { error: { message: "This program needs one of the programs above, and that one can't run. Fix that one first." } };
  }

  // What is changed can be in this program, or in one above it: then in the nearest one that has it.
  const programs = [...needed.map(toJs), own].map((code) => ({ code, edits: [] as Edit[] }));
  for (const [changes, find] of [[given, startOf], [swaps, makerOf]] as const) {
    for (const [name, value] of Object.entries(changes)) {
      const program = [...programs].reverse().find(({ code }) => find(code, name));
      if (!program) {
        return { error: { message: changes === given
          ? `Keep the line that gives \`${name}\` its first value. The test changes that value to check whether the program works for other values too.`
          : `Keep \`${name}\`. The test tries the program with another version of it.` } };
      }
      program.edits.push({ ...find(program.code, name)!, text: changes === given ? `(${toJs(`(${value})`).trim().replace(/;$/, "")})` : toJs(value) });
    }
  }
  const last = programs.pop()!;
  const { code, lineOf } = applyEdits(last.code, last.edits);

  let start = "";
  for (const other of programs) start += `${applyEdits(other.code, other.edits).code}\nreturn (() => {`; // each in a function, so that a name can be made again further down
  const names = [...new Set(statementsOf(own).flatMap(namesOf))];
  const before = countLines(worker) + countLines(start) - 1;
  const ask = (list: string[]) => `[${list.map((item) => `() => (${toJs(`(${item})`).trim().replace(/;$/, "")})`).join(",")}]`;
  return {
    code: `${worker}\n__jqRun(${before},function(__jqReady){"use strict";${start}__jqReady();${code}\nreturn {values:{${names.join(",")}},questions:${ask(questions)}};${"})();".repeat(programs.length)}},${ask(expected)});`,
    read: (data) => readResult(data, lineOf),
  };
}

/** Leaves out the word in front of what a file exports. Everything stays on its line. */
function withoutExports(code: string): string {
  const starts = statementsOf(code).flatMap((node) => (node.type === "ExportNamedDeclaration" && node.declaration ? [[node.start, node.declaration.start] as const] : []));
  return starts.reverse().reduce((text, [from, to]) => text.slice(0, from) + text.slice(from, to).replace(/[^\n]/g, " ") + text.slice(to), code);
}

/** What a program calls, such as `addTax` and `counter.increase`. Comments and text don't count. Empty when it can't be read. */
export function callsIn(source: string): Set<string> {
  const found = new Set<string>();
  const nameOf = (node: Node): string | undefined => {
    const { type, name, object, property, computed } = node as Expression & { name?: string; object?: Node; property?: Node; computed?: boolean };
    if (type === "Identifier" || (type as string) === "ThisExpression") return name ?? "this";
    if (type !== "MemberExpression" || computed) return undefined;
    const before = nameOf(object!);
    return before && `${before}.${(property as Node & { name: string }).name}`;
  };
  const look = (node: Node): void => {
    if (node.type === "CallExpression") {
      const name = nameOf((node as Node & { callee: Node }).callee);
      if (name) found.add(name);
    }
    for (const value of Object.values(node)) for (const child of Array.isArray(value) ? value : [value]) if (typeof child?.type === "string") look(child as Node);
  };
  if (!("error" in compile(source))) look(parse(toJs(source), { ecmaVersion: "latest", sourceType: "module" }));
  return found;
}

/** Whether this is one value or question, so that it can't change the script around it. */
export function isExpression(source: string): boolean {
  try {
    const code = toJs(`(${source}\n)`);
    const { end } = parseExpressionAt(code, 0, { ecmaVersion: "latest", preserveParens: true });
    return /^[\s;]*$/.test(code.slice(end)) && !/\/\/|\/\*/.test(source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, ""));
  } catch {
    return false;
  }
}

/** Whether this code makes something with that name and nothing else, so that it can take the place of another version. */
export function makesOnly(source: string, name: string): boolean {
  if ("error" in compile(source)) return false;
  const names = statementsOf(toJs(source)).flatMap(namesOf);
  return names.length === 1 && names[0] === name;
}

// ---- Finding and changing parts of a program ----

interface Edit {
  start: number;
  end: number;
  text: string;
}

/** The first value of a variable. */
function startOf(code: string, name: string): { start: number; end: number } | undefined {
  for (const node of statementsOf(code)) {
    if (node.type !== "VariableDeclaration") continue;
    const found = node.declarations.find(({ id, init }) => id.type === "Identifier" && id.name === name && init);
    if (found) return found.init!;
  }
  return undefined;
}

/** The statement that makes a function, a class or a variable, when it makes nothing else. */
function makerOf(code: string, name: string): { start: number; end: number } | undefined {
  return statementsOf(code).find((node) => {
    const names = namesOf(node);
    return names.length === 1 && names[0] === name;
  });
}

function applyEdits(code: string, edits: Edit[]): { code: string; lineOf(line: number): number | undefined } {
  /** Where the line numbers move, from top to bottom: lines `from` to `to` were put in, in place of one line. */
  const moved: { from: number; to: number; by: number }[] = [];
  let result = "", at = 0;
  for (const { start, end, text } of [...edits].sort((a, b) => a.start - b.start)) {
    result += code.slice(at, start);
    const from = countLines(result);
    result += text;
    const by = countLines(text) - countLines(code.slice(start, end));
    if (by !== 0) moved.push({ from, to: from + countLines(text) - 1, by });
    at = end;
  }
  result += code.slice(at);
  return {
    code: result,
    lineOf(line) {
      let back = 0;
      for (const { from, to, by } of moved) {
        if (line > from && line <= to) return undefined; // in the version that the test put in
        if (line > to) back += by;
      }
      return line - back;
    },
  };
}

function namesOf(node: Statement | ModuleDeclaration): string[] {
  if (node.type === "FunctionDeclaration" || node.type === "ClassDeclaration") return [node.id.name];
  return node.type === "VariableDeclaration" ? node.declarations.flatMap(({ id }) => declared(id)) : [];
}

function declared(pattern: Pattern): string[] {
  switch (pattern.type) {
    case "Identifier": return [pattern.name];
    case "ArrayPattern": return pattern.elements.flatMap((item) => (item ? declared(item) : []));
    case "ObjectPattern": return pattern.properties.flatMap((item) => declared(item.type === "RestElement" ? item : item.value));
    case "RestElement": return declared(pattern.argument);
    case "AssignmentPattern": return declared(pattern.left);
    default: return [];
  }
}

// ---- Reading a result ----

export const failed = (message: string, line?: number): ProgramResult => ({ output: [], values: {}, expected: [], answers: [], error: { message, ...(line && { line }) } });

/** The result comes from a place where anyone's code runs, so it could be anything. */
function readResult(data: unknown, lineOf: (line: number) => number | undefined): ProgramResult {
  if (data === "timeout") return failed("This program took too long, so we stopped it. Is there a loop that never ends?");
  if (data === "stopped") return failed("Stopped.");
  const { output, values, expected, answers, error } = (typeof data === "object" && data !== null ? data : {}) as Record<string, any>;
  if (typeof error === "string") return failed(error.slice(0, 300)); // the script itself could not start
  if (!Array.isArray(output) || !output.every((line) => typeof line === "string")) return failed("We couldn't run this program.");
  const lines = output.slice(0, 201).map((line) => line.slice(0, 1000));
  if (error !== undefined) {
    if (error?.above === true) return failed(`This program needs one of the programs above, and that one stops with an error: ${String(error.message).slice(0, 300)}`);
    const line = Number.isInteger(error?.line) && error.line > 0 ? lineOf(error.line) : undefined;
    return { ...failed(String(error?.message).slice(0, 300), line), output: lines };
  }
  if (![values, expected, answers].every(Array.isArray)) return failed("We couldn't run this program.");
  const valueOf = (item: any): Value => ({ text: String(item?.text).slice(0, 1000), ...(typeof item === "object" && item !== null && "value" in item && { value: item.value }) });
  return {
    output: lines,
    values: Object.fromEntries(values.filter((item: any) => typeof item?.[0] === "string").map(([name, item]: [string, unknown]) => [name, valueOf(item)])),
    expected: expected.map(valueOf),
    answers: answers.map((item: any) => ({ yes: item?.yes === true, ...(typeof item?.error === "string" && { error: item.error.slice(0, 300) }) })),
  };
}
