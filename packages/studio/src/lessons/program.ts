import type { Plain } from "@lasse-engine/lessons";
import { parse, type Pattern } from "acorn";
import { transform } from "sucrase";
import program from "../generated/program";
import { read } from "./read";
import { neededPrograms } from "@lasse-engine/studio/src/tools";

export interface Problem {
  message: string;
  line?: number;
}

/** What a program did. */
export interface ProgramResult {
  /** The lines it printed. */
  output: string[];
  /** What its own variables held at the end. Empty when it didn't get there. */
  values: Record<string, { text: string; value?: unknown }>;
  /** Why it could not start, or why it stopped. */
  error?: Problem;
}

/**
 * Turns a learner's program into a script for the sandbox. `given` replaces what variables start with, so that a
 * program can be tried with other values. `above` are programs whose variables it uses: they run first, without printing.
 * `versions` replaces whole functions, by name. Line numbers stay the same.
 */
export function prepare(source: string, given: Record<string, Plain> = {}, above: string[] = [], versions: Record<string, string> = {}): { script: string } | { error: Problem } {
  const compiled = read(source, { above });
  if ("error" in compiled) return { error: { message: compiled.error, ...(compiled.line && { line: compiled.line }) } };

  let { code } = transform(source, { transforms: ["typescript"], disableESTransforms: true });
  const { body } = parse(code, { ecmaVersion: "latest", sourceType: "module" });
  if (body.some(({ type }) => /^(Import|Export)/.test(type))) {
    return { error: { message: "These programs are a single file, so you can't use import or export here." } };
  }
  const names: string[] = [];
  const starts = new Map<string, { start: number; end: number }>();
  const functions = new Map<string, { start: number; end: number }>();
  for (const node of body) {
    if (node.type === "FunctionDeclaration") {
      names.push(node.id.name);
      functions.set(node.id.name, node);
    }
    if (node.type !== "VariableDeclaration") continue;
    for (const { id, init } of node.declarations) {
      names.push(...declared(id));
      if (id.type === "Identifier" && init) starts.set(id.name, init);
    }
  }

  const lost = Object.keys(versions).find((name) => !functions.has(name));
  if (lost) return { error: { message: `Keep the function \`${lost}\`. We try your test cases with other versions of it.` } };
  const changes = Object.entries(given).map(([name, value]) => ({ name, value: JSON.stringify(value), at: starts.get(name) }));
  const missing = changes.find(({ at }) => !at);
  if (missing) return { error: { message: `Keep the line that gives \`${missing.name}\` its first value. We change that value to check whether your code works for other values too.` } };
  changes.push(...Object.entries(versions).map(([name, value]) => ({ name, value, at: functions.get(name) })));
  for (const { value, at } of changes.sort((a, b) => b.at!.start - a.at!.start)) {
    const lines = code.slice(at!.start, at!.end).split("\n").length - 1;
    code = code.slice(0, at!.start) + value + "\n".repeat(Math.max(0, lines - value.split("\n").length + 1)) + code.slice(at!.end);
  }

  let start = "";
  for (const other of neededPrograms(source, above)) {
    if ("error" in read(other)) return { error: { message: "This program needs one of the programs above, and that one has a syntax error. Fix that one first." } };
    // Each in a function of its own, so that a name can be made again further down.
    start += `${transform(other, { transforms: ["typescript"], disableESTransforms: true }).code}\nreturn (() => {`;
  }
  const before = program.split("\n").length + start.split("\n").length - 1;
  return { script: `${program}\n__jqProgram(${before},function(__jqReady){"use strict";${start}__jqReady();${code}\nreturn {${[...new Set(names)].join(",")}};${"})();".repeat(start.split("\nreturn (() => {").length - 1)}});` };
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

/** The result comes from a place where learner code runs, so it could be anything. */
export function parseProgramResult(data: unknown): ProgramResult {
  const fail = (message: string): ProgramResult => ({ output: [], values: {}, error: { message } });
  if (data === "timeout") return fail("Your program took too long, so we stopped it. Is there a loop that never ends?");
  const { output, values, error } = (typeof data === "object" && data !== null ? data : {}) as Record<string, any>;
  if (typeof error === "string") return fail(error.slice(0, 300)); // the script itself could not start
  if (!Array.isArray(output) || !output.every((line) => typeof line === "string")) return fail("We couldn't run your program.");
  const lines = output.slice(0, 201).map((line) => line.slice(0, 1000));
  if (error !== undefined) {
    const line = Number.isInteger(error?.line) && error.line > 0 ? { line: error.line as number } : {};
    if (error?.above === true) return { output: [], values: {}, error: { message: `This program needs one of the programs above, and that one stops with an error: ${String(error.message).slice(0, 300)}` } };
    return { output: lines, values: {}, error: { message: String(error?.message).slice(0, 300), ...line } };
  }
  if (!Array.isArray(values)) return fail("We couldn't run your program.");
  const kept = values
    .filter((item) => typeof item?.[0] === "string" && typeof item[1]?.text === "string")
    .map(([name, { text, ...rest }]) => [name, { text: text.slice(0, 1000), ...("value" in rest && { value: rest.value }) }]);
  return { output: lines, values: Object.fromEntries(kept) };
}
