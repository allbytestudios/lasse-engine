// Checks a whole notebook without a page: its form, and whether its solutions pass while the first code doesn't.
import { compile } from "@lasse-engine/studio/src/tools";
import { outlineOf } from "./closed";
import { readNotebook, type Mistake, type Notebook } from "./file";
import { linksOf } from "./later";
import { placeIn } from "./places";
import { fileTestsOf, programsOf } from "./programs";
import { NO_TYPE_ERRORS, runTest, type Runner, type TestResult } from "./run";
import { isExpression, makesOnly } from "./script";
import type { Case } from "./test-cell";

export interface CheckedNotebook {
  notebook?: Notebook;
  mistakes: Mistake[];
  /** What couldn't be checked, because the notebook alone doesn't have it. */
  unchecked: Mistake[];
}

/** Gives a file of the project by the path that a test has for it. */
type Open = (path: string) => string | undefined | Promise<string | undefined>;

export interface CheckOptions {
  /** The files as the project starts with them. Without it, tests for files aren't checked. */
  file?: Open;
  /** The files as they are when everything is done. What isn't there is the same as at the start. */
  finished?: Open;
}

export async function checkNotebook(source: string, runner: Runner, { file: start, finished }: CheckOptions = {}): Promise<CheckedNotebook> {
  const { notebook, mistakes } = readNotebook(source);
  if (!notebook) return { mistakes, unchecked: [] };
  const wrong = (line: number, message: string) => void mistakes.push({ line, message });
  const files = fileTestsOf(notebook);
  for (const { test } of files) checkCode(test.cases, wrong);
  const programs = programsOf(notebook);
  for (const { program: { closed, code, line } } of programs) {
    if (!closed) continue;
    const result = compile(code);
    if ("error" in result) wrong(line + (result.line ?? 0), `This closed program has a syntax error: ${result.error}`);
    else for (const other of outlineOf(code).other) wrong(line + other, "A closed program only has functions and types, because nobody would see that this line is there.");
  }
  for (const { tests } of programs) for (const { cases } of tests) checkCode(cases, wrong);
  // With mistakes in the tests themselves, running them says nothing.
  if (mistakes.length === 0) await Promise.all(programs.filter(({ tests }) => tests.length > 0).map(async ({ program, above, tests, solutions }) => {
    const { types, bits } = notebook.about;
    const seen = above.map(({ code }) => code);
    const cases = tests.flatMap((test) => test.cases);
    const [first, ...others] = await Promise.all([program, ...solutions].map(({ code }) => runTest(runner, code, cases, { above: seen, types, bits })));
    others.forEach((result, i) => {
      if (!result.passed) wrong(solutions[i]!.line, `This solution doesn't pass. ${why(result)}`);
    });
    if (solutions.length > 0 && first!.passed) wrong(program.line, "This program already passes its test, before anyone has changed it.");
    if (solutions.length === 0 && !first!.passed) wrong(program.line, `This program doesn't pass its test, and there is no solution that shows how it can. ${why(first!)}`);
  }));
  const unchecked: Mistake[] = [], { types, bits } = notebook.about;
  if (mistakes.length === 0 || !start) await Promise.all(files.map(async ({ file, test }) => {
    const tryWith = async (open: Open) => {
      const text = await open(file);
      return text === undefined ? undefined : runTest(runner, text, test.cases, { types, bits, file: { path: file, open } });
    };
    if (!start) return void unchecked.push({ line: test.line, message: `This test is for \`${file}\`, a file of the project.` });
    const first = await tryWith(start), last = finished && await tryWith(async (path) => (await finished(path)) ?? start(path));
    if (!first) return wrong(test.line, `This test is for \`${file}\`, and the project has no such file.`);
    if (last && !last.passed) wrong(test.line, `The finished \`${file}\` doesn't pass this test. ${why(last)}`);
    if (last && first.passed) wrong(test.line, `\`${file}\` already passes this test, before anyone has changed it.`);
    if (last?.passed && first.cases.length > 1 && first.cases.every(({ name, passed }) => passed === (name !== NO_TYPE_ERRORS))) {
      unchecked.push({ line: test.line, message: `Only a type error keeps \`${file}\` from passing this test at the start, and not one of the test's own cases. ${why(first)}` });
    }
    if (!last && !first.passed) unchecked.push({ line: test.line, message: `\`${file}\` doesn't pass this test yet, and there are no finished files that show how it can. ${why(first)}` });
  }));
  const titlesIn = (one: Notebook) => one.parts.flatMap((part) => (part.kind === "title" && part.name !== undefined ? [part.name] : []));
  for (const { line, file = "", name } of linksOf(notebook)) {
    if (file === "") {
      if (!titlesIn(notebook).includes(name!)) wrong(line, `This link leads to \`#${name}\`, and no title has that name.`);
      continue;
    }
    if (!start) continue;
    const text = await start(file), isNotebook = file.endsWith(".jnote");
    // A lesson that isn't written yet is shown as plain text, and not as a link.
    if (text === undefined) (isNotebook ? unchecked : mistakes).push({ line, message: `This link leads to \`${file}\`, and the project has no such file.` });
    else if (name !== undefined && isNotebook) {
      const other = readNotebook(text).notebook;
      if (other && !titlesIn(other).includes(name)) wrong(line, `This link leads to \`${file}#${name}\`, and no title there has that name.`);
    } else if (name !== undefined) {
      const { error } = placeIn(text, name);
      if (error !== undefined) wrong(line, `This link leads to \`${file}#${name}\`, but ${error}.`);
    }
  }
  const inOrder = (all: Mistake[]) => all.sort((a, b) => a.line - b.line);
  return { notebook, mistakes: inOrder(mistakes), unchecked: inOrder(unchecked) };
}

function why({ problem, cases }: TestResult): string {
  if (problem) return `${problem.path === undefined ? "" : `${problem.path}: `}${problem.line ? `Line ${problem.line}: ` : ""}${problem.message}`;
  const { name, detail } = cases.find(({ passed }) => !passed)!;
  return `"${name}": ${detail}`;
}

/** The code inside the cases has to be what it should be, or it could change what is around it. */
function checkCode(cases: Case[], wrong: (line: number, message: string) => void): void {
  for (const step of cases.flatMap(({ steps }) => steps)) {
    if (step.kind === "given" && !isExpression(step.value)) wrong(step.line, `This isn't a value: \`${step.value}\`.`);
    if (step.kind === "is" && !isExpression(step.value)) wrong(step.line, `This isn't a value: \`${step.value}\`.`);
    if (step.kind === "true" && !isExpression(step.question)) wrong(step.line, `This isn't a question that code can answer: \`${step.question}\`.`);
    if (step.kind === "fails" && !isExpression(step.call)) wrong(step.line, `This isn't a call: \`${step.call}\`.`);
    if (step.kind === "swap" && !makesOnly(step.code, step.name)) {
      const result = compile(step.code);
      wrong(step.line, "error" in result ? `The other version of \`${step.name}\` has a syntax error: ${result.error}` : `The other version has to make \`${step.name}\`, and nothing else.`);
    }
  }
}
