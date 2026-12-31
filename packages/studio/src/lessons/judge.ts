import type { ChangeTask, ChoiceTask, PredictTask, ProgramCheck, ProgramUse, TypeCheck } from "@lasse-engine/lessons";
import { describe, isSame, type TypeReport } from "@lasse-engine/studio/src/tools";
import type { ProgramResult } from "./program";

/** How one check went, in words that can be shown. */
export interface CheckOutcome {
  /** Completes the sentence "Check that...". */
  name: string;
  passed: boolean;
  /** What the program started with, when the check changed it: "prices = [7]". */
  given: string[];
  /** What it should have ended with: "total = 7". */
  expected: string[];
  /** What it really ended with. Empty when the program stopped early. */
  actual: string[];
  /** What went wrong. Missing when it passed. */
  detail?: string;
}

const pairs = (values: object = {}) => Object.entries(values).map(([name, value]) => `${name} = ${describe(value).text}`);

export function judgeProgram({ name, given, versions, holds = {}, prints }: ProgramCheck, result: ProgramResult): CheckOutcome {
  const actual = Object.keys(holds).filter((key) => Object.hasOwn(result.values, key)).map((key) => `${key} = ${result.values[key]!.text}`);
  const outcome = {
    name,
    given: pairs(given),
    expected: [...pairs(holds), ...(prints ?? []).map((line) => `prints ${line}`)],
    actual: result.error ? [] : [...actual, ...(prints ? result.output.map((line) => `prints ${line}`) : [])],
  };
  let detail = findProblem(holds, prints, result);
  const missed = versions && !result.error && Object.entries(holds).some(([key, value]) => value === false && result.values[key]?.value === true);
  if (missed) detail = "All your test cases pass, although this version has a mistake. Which input would show it?";
  return { ...outcome, passed: detail === undefined, ...(detail !== undefined && { detail }) };
}

export const missingVariable = (name: string) => `There's no variable named \`${name}\`. If you created it inside \`{ }\`, it only exists there, so create it outside.`;

function findProblem(holds: object, prints: string[] | undefined, { output, values, error }: ProgramResult): string | undefined {
  if (error) return error.message;
  for (const [name, expected] of Object.entries(holds)) {
    if (!Object.hasOwn(values, name)) return missingVariable(name);
    if (!isSame(values[name]!.value, expected)) return `\`${name}\` is ${values[name]!.text}, but it should be ${describe(expected).text}.`;
  }
  if (prints && !isSame(output, prints)) return output.length === 0 ? "It didn't print anything." : "It printed something different.";
  return undefined;
}

/** The lines to try for these checks, in the order in which `judgeTypes` expects their results. */
export const linesToTry = (checks: TypeCheck[]): string[] => checks.flatMap(({ allows, refuses }) => [...allows, ...refuses]);

/** Judges the types in a program: it has no type errors, and its types allow and refuse what they should. */
export function judgeTypes(checks: TypeCheck[], { problems, lines }: TypeReport): CheckOutcome[] {
  const outcome = (name: string, detail?: string): CheckOutcome =>
    ({ name, passed: detail === undefined, given: [], expected: [], actual: [], ...(detail !== undefined && { detail }) });
  const [first] = problems;
  const results = [...lines];
  return [
    outcome("there are no type errors", first && `There's one on line ${first.line}.`),
    ...checks.map(({ name, allows, refuses }) => {
      const allowed = results.splice(0, allows.length);
      const refused = results.splice(0, refuses.length);
      const missing = allows.find((_, i) => allowed[i] !== null);
      if (missing !== undefined) return outcome(name, `\`${missing}\` should be allowed, but it's a type error with your code.`);
      const extra = refuses.find((_, i) => refused[i] === null);
      return outcome(name, extra === undefined ? undefined : `\`${extra}\` should be a type error, but your code allows it.`);
    }),
  ];
}

/**
 * Judges a changed program: does it print the right thing, and does it really use what it must? `without` has what it
 * printed when each of those was changed (see vary.ts), or undefined for something the program doesn't have at all.
 */
export function judgeChange({ output, uses }: ChangeTask, result: ProgramResult, without: Map<ProgramUse, ProgramResult | undefined>): CheckOutcome[] {
  const prints = judgeProgram({ name: `it prints ${output.join(", then ")}`, prints: output }, result);
  if (!prints.passed && !result.error && result.output.length > 0) {
    prints.detail = `It prints ${result.output.join(", then ")}, but it should print ${output.join(", then ")}.`;
  }
  if (uses.length === 0) return [prints];
  const idle = uses.find((use) => {
    const other = without.get(use);
    return !other || (!other.error && isSame(other.output, result.output));
  });
  const array = uses.includes("list") ? ["an array (a list)"] : [];
  const parts = [...array, ...(uses.includes("loop") ? ["a loop"] : [])].join(" and ");
  const used = { name: `it uses ${parts}`, passed: idle === undefined, given: [], expected: [], actual: [] };
  if (idle === undefined) return [prints, used];
  const reason = !without.get(idle)
    ? `Right now, it doesn't have ${idle === "loop" ? "a loop" : "an array"}.`
    : { list: "Right now, it prints the same thing even when the array is empty.", loop: "Right now, it prints the same thing without the loop.", "each value": "Right now, the loop doesn't use the values in the array to get the result." }[idle];
  return [prints, { ...used, detail: `Your program needs to use ${parts}. ${reason}` }];
}

/** The values in a text, without what stands between and around them: lines, spaces, commas, quotes and brackets. */
const values = (text: string) => text.split(/[\s,;"'`[\]]+/).filter((value) => value !== "");

/** What counts is the right values in the right order, however they are written down. */
export function judgePrediction({ output, capitals }: PredictTask, answer: string): boolean {
  const expected = values(output.join("\n"));
  // Something like an empty list has no values, so there the signs themselves are the answer.
  if (expected.length === 0) return answer.replace(/\s/g, "") === output.join("").replace(/\s/g, "");
  const same = (text: string) => (capitals ? text : text.toLowerCase());
  return isSame(values(answer).map(same), expected.map(same));
}

/**
 * An answer as JavaScript would print it: `Dev, Ben` becomes `["Dev", "Ben"]` when the program prints a list. It keeps
 * the learner's own values, also wrong ones. An answer that can't be rewritten with certainty stays as it is.
 */
export function writePrediction(task: PredictTask, answer: string): string {
  const { output } = task;
  if (judgePrediction(task, answer)) return output.join("\n");
  const found = values(answer);
  if (found.length === 0) return answer;
  if (output.every((line) => !/[[\]{}]/.test(line) && values(line).length === 1)) return found.join("\n");
  const list = output.length === 1 ? output[0]!.match(/^\[([^[\]{}]*)\]$/) : null;
  if (!list || values(list[1]!).length !== list[1]!.split(",").length) return answer;
  const bare = /^(-?\d+(\.\d+)?|true|false|null|undefined)$/;
  return `[${found.map((value) => (bare.test(value) ? value : JSON.stringify(value))).join(", ")}]`;
}

export function judgeChoice({ options }: ChoiceTask, answer: number): boolean {
  return options[answer]?.best === true;
}
