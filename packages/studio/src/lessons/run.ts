import type { ChangeTask, ChoiceTask, Plain, PredictTask, ProgramCheck, TypeCheck, WriteTask } from "@lasse-engine/lessons";
import { findTypeErrors, runScripts, type TypeProblem } from "@lasse-engine/studio/src/tools";
import { judgeChange, judgeChoice, judgePrediction, judgeProgram, judgeTypes, linesToTry, writePrediction, type CheckOutcome } from "./judge";
import { parseProgramResult, prepare, type Problem, type ProgramResult } from "./program";
import { read } from "./read";
import { neededPrograms } from "@lasse-engine/studio/src/tools";
import { vary } from "./vary";

export interface TaskResult {
  passed: boolean;
  /** For a program: one for each check, in order. Missing when the code has a mistake that keeps it from starting. */
  checks?: CheckOutcome[];
  /** Why the program could not start. */
  problem?: Problem;
  /** For a prediction: the learner's own answer, as JavaScript would print it. Show it in place of what they typed. */
  written?: string;
}

/** Runs a program in a hidden sandboxed frame, which is placed in `parent` for as long as it takes. `signal` stops it. It can use variables from the programs `above`, and `given` replaces what its own start with. */
export async function runProgram(parent: HTMLElement, source: string, signal?: AbortSignal, above: string[] = [], given: Record<string, Plain> = {}): Promise<ProgramResult> {
  return (await runWith(parent, source, [{ given, above }], signal))[0]!;
}

/** Runs a program once for each set of starting values and programs above it. */
function runWith(parent: HTMLElement, source: string, sets: { given: Record<string, Plain>; above: string[]; versions?: Record<string, string> | undefined }[], signal?: AbortSignal): Promise<ProgramResult[]> {
  const results: ProgramResult[] = [];
  const scripts: { id: string; code: string }[] = [];
  sets.forEach(({ given, above, versions }, i) => {
    const prepared = prepare(source, given, above, versions);
    if ("error" in prepared) results[i] = { output: [], values: {}, error: prepared.error };
    else scripts.push({ id: String(i), code: prepared.script });
  });
  if (scripts.length === 0) return Promise.resolve(results);
  return new Promise((resolve) => {
    let left = scripts.length;
    const stop = runScripts(parent, scripts, (id, data) => {
      results[Number(id)] = parseProgramResult(data);
      if (--left === 0) resolve(results);
    });
    const onAbort = () => {
      stop();
      for (const { id } of scripts) results[Number(id)] ??= { output: [], values: {}, error: { message: "Stopped." } };
      resolve(results);
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Checks a program someone wrote for a task. `above` gives the programs whose variables it can use in a check. */
export async function checkProgram<Check extends ProgramCheck>(
  parent: HTMLElement, task: Pick<WriteTask, "id"> & { checks: Check[] }, source: string, signal?: AbortSignal, above: (check: Check) => string[] = () => [],
): Promise<TaskResult> {
  const prepared = prepare(source);
  if ("error" in prepared) return { passed: false, problem: prepared.error };
  const results = await runWith(parent, source, task.checks.map((check) => ({ given: check.given ?? {}, above: above(check), versions: check.versions })), signal);
  const checks = task.checks.map((check, i) => judgeProgram(check, results[i]!));
  return { passed: checks.every(({ passed }) => passed), checks };
}

/** Checks a program someone changed after predicting. Gives one result for what it prints and one for what it uses. */
export async function checkChange(parent: HTMLElement, task: ChangeTask, source: string, signal?: AbortSignal): Promise<TaskResult> {
  const prepared = prepare(source);
  if ("error" in prepared) return { passed: false, problem: prepared.error };
  const [result, ...others] = await Promise.all([source, ...task.uses.map((use) => vary(source, use))]
    .map((program) => (program === undefined ? undefined : runProgram(parent, program, signal))));
  const checks = judgeChange(task, result!, new Map(task.uses.map((use, i) => [use, others[i]])));
  return { passed: checks.every(({ passed }) => passed), checks };
}

/**
 * Finds the type errors in a program, and tries out its types. Gives undefined for a program that can't be read, because
 * its syntax error comes first. The first call downloads the type checker, and rejects when that fails.
 */
export async function checkTypes(source: string, above: string[] = [], checks: TypeCheck[] = []): Promise<{ problems: TypeProblem[]; checks: CheckOutcome[] } | undefined> {
  if ("error" in read(source)) return undefined;
  const report = await findTypeErrors({ source, above: neededPrograms(source, above), lines: linesToTry(checks) });
  return { problems: report.problems, checks: judgeTypes(checks, report) };
}

/** Checks what someone thinks a program will print. Only the values and their order count. */
export const checkPrediction = (task: PredictTask, answer: string): TaskResult => ({
  passed: judgePrediction(task, answer),
  written: writePrediction(task, answer),
});

/** Checks which option someone picked, counted from 0. */
export const checkChoice = (task: ChoiceTask, answer: number): TaskResult => ({ passed: judgeChoice(task, answer) });
