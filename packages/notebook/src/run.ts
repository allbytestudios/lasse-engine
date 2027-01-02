// Runs programs and their tests. Where they run is up to the `Runner`: a sandboxed frame on a page (page.ts), or a worker in Node (node.ts).
import { isSame, type TypeReport, type TypeRequest, neededPrograms } from "@lasse-engine/studio/src/tools";
import { linkedFiles, type FilesAround } from "./linked";
import { sceneTypes } from "./scenes";
import { callsIn, failed, toScript, type Changes, type Problem, type ProgramResult, type Script } from "./script";
import type { Case, Step } from "./test-cell";

export interface Runner {
  /** Runs scripts, each on its own, and gives what each sent back: "timeout" when it took too long, and "stopped" after `signal`. */
  run(scripts: string[], signal?: AbortSignal): Promise<unknown[]>;
  /** Finds type errors. Only asked when a notebook needs it, because it can be a large download. */
  types(request: TypeRequest): Promise<TypeReport>;
}

/** How one case went, in words that can be shown. */
export interface CaseResult {
  name: string;
  passed: boolean;
  /** What the program started with, when the case changed it: "prices = [7]". */
  given: string[];
  expected: string[];
  /** What really came out. Empty when the program stopped early. */
  actual: string[];
  /** What went wrong. Missing when it passed. */
  detail?: string;
}

export interface TestResult {
  passed: boolean;
  /** One for each case, in order. Empty when the program can't start. */
  cases: CaseResult[];
  problem?: Problem;
}

/** The case that is added in front when a typed program has a type error. */
export const NO_TYPE_ERRORS = "there are no type errors";

export interface RunOptions {
  /** The programs that this one can use. */
  above?: string[];
  signal?: AbortSignal;
  /** Whether the programs may use a single `&` or `|`. Default true. */
  bits?: boolean;
}

export async function runProgram(runner: Runner, source: string, { above = [], signal, bits = true }: RunOptions = {}): Promise<ProgramResult> {
  return (await runAll(runner, source, above, [{ bits }], signal))[0]!;
}

/** Runs a program and records what it does, from the first breakpoint on. Nothing can be stopped halfway, so stepping goes through the recording afterwards. */
export async function debugProgram(runner: Runner, source: string, breakpoints: readonly number[], { above = [], signal, bits = true }: RunOptions = {}): Promise<{ result: ProgramResult; /** The lines that can hold a breakpoint. */ lines: ReadonlySet<number> }> {
  const script = toScript(source, above, { bits, breakpoints });
  if ("error" in script) return { result: { ...failed(script.error.message, script.error.line) }, lines: new Set() };
  const [data] = await runner.run([script.code], signal);
  return { result: script.read(data), lines: script.lines };
}

/** Runs a program for every case, and says which ones pass. With `types`, it also may not have type errors. */
export async function runTest(runner: Runner, source: string, cases: Case[], { above = [], signal, types = false, file, bits = true, calls = callsIn(source) }: RunOptions & { types?: boolean; /** What the tested code calls. Default is what is in `source`. */ calls?: ReadonlySet<string>; /** It is a file of a project, so it may export things and import others. */ file?: FilesAround } = {}): Promise<TestResult> {
  const linked = file && await linkedFiles(source, file, { bits });
  if (linked && "error" in linked) return { passed: false, cases: [], problem: linked.error };
  const plain = toScript(source, above, { linked, bits });
  if ("error" in plain) return { passed: false, cases: [], problem: plain.error };

  const tries = cases.flatMap(({ steps }) => steps.flatMap((step) => (step.kind === "allows" || step.kind === "refuses" ? [step.code] : [])));
  const report = types || tries.length > 0 ? await runner.types({ source, above: sceneTypes(source, neededPrograms(source, above)), lines: tries, ...(linked && { path: linked.path, files: linked.sources }) }) : undefined;
  const lines = [...(report?.lines ?? [])];

  const ran = cases.filter(needsRun);
  const results = await runAll(runner, source, above, ran.map((one) => ({ ...changesOf(one), linked, bits })), signal);
  const outcomes = cases.map((one) => judge(one, ran.includes(one) ? results[ran.indexOf(one)] : undefined, lines, calls));
  const [first] = report?.problems ?? [];
  if (first) outcomes.unshift({ name: NO_TYPE_ERRORS, passed: false, given: [], expected: [], actual: [], detail: `There's one on line ${first.line}: ${first.message}` });
  return { passed: outcomes.every(({ passed }) => passed), cases: outcomes };
}

async function runAll(runner: Runner, source: string, above: string[], all: Changes[], signal?: AbortSignal): Promise<ProgramResult[]> {
  const scripts = all.map((changes) => toScript(source, above, changes));
  const good = scripts.filter((script): script is Script => !("error" in script));
  const sent = good.length > 0 ? await runner.run(good.map(({ code }) => code), signal) : [];
  return scripts.map((script) => ("error" in script ? failed(script.error.message, script.error.line) : script.read(sent[good.indexOf(script)])));
}

const needsRun = ({ steps }: Case) => steps.some(({ kind }) => kind === "is" || kind === "true" || kind === "fails" || kind === "prints");
const only = <K extends Step["kind"]>(steps: Step[], kind: K) => steps.filter((step): step is Extract<Step, { kind: K }> => step.kind === kind);

/** What is asked where the program's variables are. */
const asked = (steps: Step[]) => steps.filter((step) => step.kind === "true" || step.kind === "fails");

function changesOf({ steps }: Case): Changes {
  return {
    given: Object.fromEntries(only(steps, "given").map(({ name, value }) => [name, value])),
    swaps: Object.fromEntries(only(steps, "swap").map(({ name, code }) => [name, code])),
    expected: only(steps, "is").map(({ value }) => value),
    questions: asked(steps).map((step) => (step.kind === "true" ? step.question : step.call)),
  };
}

const QUOTED = (text: string) => JSON.stringify(text);

/** `lines` has the answers for the lines that are tried against the types, and loses those of this case. `calls` is what the program calls. */
function judge({ name, steps }: Case, result: ProgramResult | undefined, lines: (string | null)[], calls: ReadonlySet<string>): CaseResult {
  const holds = only(steps, "is"), questions = asked(steps), prints = only(steps, "prints");
  const problems: string[] = [];
  const actual: string[] = [];
  for (const step of steps) {
    if (step.kind !== "allows" && step.kind !== "refuses") continue;
    const refused = lines.shift() !== null;
    if (step.kind === "allows" && refused) problems.push(`\`${step.code}\` should be allowed, but it's a type error with this code.`);
    if (step.kind === "refuses" && !refused) problems.push(`\`${step.code}\` should be a type error, but this code allows it.`);
  }
  const needed = only(steps, "calls").flatMap(({ names }) => names), unwanted = only(steps, "leaves").flatMap(({ names }) => names);
  const missing = needed.filter((one) => !calls.has(one));
  if (missing.length > 0) problems.push(`The program should still call ${missing.map((one) => `\`${one}\``).join(" and ")}.`);
  // Without its name, because finding it can be the task.
  else if (unwanted.some((one) => calls.has(one))) problems.push("The program still has a call that shouldn't be there.");
  if (result?.error) problems.push(`${result.error.path === undefined ? "" : `${result.error.path}, line ${result.error.line}: `}${result.error.message}`);
  else if (result) {
    holds.forEach((step, i) => {
      const found = Object.hasOwn(result.values, step.name) ? result.values[step.name]! : undefined;
      if (!found) return void problems.push(`There's no variable named \`${step.name}\`. If it was created inside \`{ }\`, it only exists there, so create it outside.`);
      actual.push(`${step.name} = ${found.text}`);
      const wanted = result.expected[i];
      if (!wanted || !("value" in found) || !("value" in wanted) || !isSame(found.value, wanted.value)) problems.push(`\`${step.name}\` is ${found.text}, but it should be ${wanted?.text ?? step.value}.`);
    });
    questions.forEach((step, i) => {
      const answer = result.answers[i];
      if (step.kind === "fails") {
        if (answer?.error === undefined) problems.push(`\`${step.call}\` should stop with an error, but it gives ${answer?.text}.`);
        else if (!answer.error.includes(step.text)) problems.push(`\`${step.call}\` stops with the error ${QUOTED(answer.error)}, but its message should contain ${QUOTED(step.text)}.`);
        return;
      }
      if (!answer?.yes) problems.push(answer?.error ? `We couldn't check \`${step.question}\`: ${answer.error}` : `This isn't true: \`${step.question}\`.`);
    });
    if (prints.length > 0) {
      const wanted = prints.map(({ text }) => text);
      actual.push(...result.output.map((line) => `prints ${QUOTED(line)}`));
      if (!isSame(result.output, wanted)) problems.push(result.output.length === 0 ? "It didn't print anything." : `It prints ${result.output.map(QUOTED).join(", then ")}, but it should print ${wanted.map(QUOTED).join(", then ")}.`);
    }
  }
  return {
    name, passed: problems.length === 0, actual,
    given: only(steps, "given").map(({ name, value }) => `${name} = ${value}`),
    expected: [...holds.map(({ name, value }) => `${name} = ${value}`), ...questions.map((step) => (step.kind === "true" ? step.question : `${step.call} fails with ${QUOTED(step.text)}`)), ...prints.map(({ text }) => `prints ${QUOTED(text)}`), ...needed.map((one) => `calls ${one}`), ...unwanted.map((one) => `leaves out ${one}`)],
    ...(problems.length > 0 && { detail: problems[0]! }),
  };
}
