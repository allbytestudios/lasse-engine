import { lessons, projects, showDrafts, type PredictTask, type WriteTask } from "@lasse-engine/lessons";
import { explainTypeError } from "@lasse-engine/studio/src/tools";
import { describe, expect, it } from "vitest";
import libs from "@lasse-engine/studio/src/generated/type-libs";
import { judgeTypes, linesToTry } from "./judge";
import { neededPrograms } from "@lasse-engine/studio/src/tools";
import { createTypeChecker } from "@lasse-engine/studio/src/types/check";

showDrafts();
const check = createTypeChecker(libs);
const problems = (source: string, above?: string[]) => check({ source, ...(above && { above }) }).problems;
const judge = ({ types = [] }: Pick<WriteTask, "types">, source: string) => judgeTypes(types, check({ source, lines: linesToTry(types) }));
const passes = (task: Pick<WriteTask, "types">, source: string) => judge(task, source).every(({ passed }) => passed);

/** The same program with `any` for every type: in variables, in types with a name, and in functions. */
const withAny = (source: string) => source
  .replace(/^(function \w+)\((.*)\): .* \{$/gm, (_, start: string, inputs: string) => `${start}(${inputs.replace(/: [^,]+/g, ": any")}): any {`)
  .replace(/^type (\w+) = .*;$/gm, "type $1 = any;")
  .replace(/: [^=;\n]*?(\{[^}]*\})?(\[\])?(?=;| = )/g, ": any");

describe("judging types", () => {
  const task = { types: [{ name: "`age` can only be a number", allows: ["age = 5;"], refuses: ["age = \"5\";"] }] };
  const details = (source: string) => judge(task, source).map(({ passed, detail }) => detail ?? passed);

  it("accepts every right way, and nothing that only hides mistakes", () => {
    for (const source of ["let age: number = 1;", "let age = 1;", "type Age = number;\nlet age: Age;"]) expect(passes(task, source), source).toBe(true);
    expect(details("let age: any = 1;")).toEqual([true, "`age = \"5\";` should be a type error, but your code allows it."]);
    expect(details("let age;")).toEqual([true, "`age = \"5\";` should be a type error, but your code allows it."]);
    expect(details("let age: string = \"1\";")).toEqual([true, "`age = 5;` should be allowed, but it's a type error with your code."]);
    expect(passes(task, "let years = 1;")).toBe(false);
    expect(details("let age: number = \"1\";")[0]).toBe("There's one on line 1.");
  });
});

describe.each(Object.values(lessons).filter(({ typed }) => typed))("types in lesson $id", (lesson) => {
  const all = [...lesson.examples, ...lesson.use, ...lesson.test.flat(), ...lesson.more.examples, ...lesson.more.practice];
  const written = all.filter((task): task is WriteTask => task.kind === "write");
  const predicted = all.filter((task): task is PredictTask => task.kind === "predict");

  it("has explanations without type errors, or with the one they are about", () => {
    const codes = lesson.explain.flatMap((block) => (block.kind === "code" ? [block.repaired ?? block.code] : []));
    codes.forEach((code, i) => expect(problems(code, neededPrograms(code, codes.slice(0, i))), code).toEqual([]));
    for (const block of lesson.explain) {
      if (block.kind !== "code" || !block.repaired) continue;
      for (const problem of problems(block.code)) expect(explainTypeError(problem), problem.message).toBeDefined();
    }
  });

  it.each(predicted)("$id: has no type errors, before and after the change", ({ code, change }) => {
    expect([problems(code), change && problems(change.solution)]).toEqual([[], change && []]);
  });

  it.each(written)("$id: the solution's types pass", (task) => {
    expect(judge(task, task.solution).filter(({ passed }) => !passed)).toEqual([]);
    for (const { allows, refuses } of task.types ?? []) expect([allows.length > 0, refuses.length > 0]).toEqual([true, true]);
  });

  it.each(written.filter(({ types }) => types))("$id: the start doesn't pass, and `any` doesn't either", (task) => {
    const startsWrong = task.checks.length === 0 || !passes(task, task.code);
    expect(startsWrong).toBe(true);
    expect(passes(task, withAny(task.solution))).toBe(false);
  });
});

describe.each(Object.values(projects).filter(({ typed }) => typed))("types in milestone $id", ({ code, steps }) => {
  it("pass in every step, but not with `any`", () => {
    expect(problems(code)).toEqual([]);
    for (const step of steps) {
      expect(judge(step, step.solution).filter(({ passed }) => !passed), step.id).toEqual([]);
      if (step.types) expect(passes(step, withAny(step.solution)), step.id).toBe(false);
    }
  });
});
