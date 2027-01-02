import { nextStep } from "@lasse-engine/studio/src/tools";
import { describe, expect, it } from "vitest";
import { readRecording } from "./debug";
import { debugProgram } from "./index";
import { nodeRunner } from "./node";

const runner = nodeRunner({ limit: 2000 });
const PROGRAM = `const prices: number[] = [3, 4];
function double(price: number) {
  const twice = price * 2;
  return twice;
}

let total = 0;
for (const price of prices) {
  total += double(price);
  console.log(total);
}`;

describe("debugging a program", () => {
  it("stops at the first line without breakpoints, and goes on line by line", async () => {
    const { result, lines } = await debugProgram(runner, PROGRAM, []);
    const { steps, start } = result.recording!;
    expect([...lines].sort((a, b) => a - b)).toEqual([1, 3, 4, 7, 8, 9, 10]);
    expect([start, steps[0]!.line, steps[0]!.name]).toEqual([0, 1, "the program"]);
    const visited = [1];
    for (let at: number | undefined = 0; (at = nextStep(steps, at!, "over", new Set())) !== undefined;) visited.push(steps[at]!.line);
    expect(visited).toEqual([1, 7, 8, 9, 10, 9, 10]);
    expect(result.output).toEqual(["6", "14"]);
  });

  it("stops at a breakpoint, with the variables, the callers and what was printed by then", async () => {
    const { steps, start } = (await debugProgram(runner, PROGRAM, [4])).result.recording!;
    const step = steps[start]!;
    expect([step.line, step.name, step.printed]).toEqual([4, "double", 0]);
    expect(step.variables.map(([name, { text }]) => `${name} ${text}`)).toEqual(["price 3", "twice 6"]);
    expect(step.callers.map((at) => [steps[at]!.line, steps[at]!.name])).toEqual([[9, "the program"]]);
    const again = steps[nextStep(steps, start, "continue", new Set(["program:4"]))!]!;
    expect([again.variables[0]![1].text, again.printed]).toEqual(["4", 1]);
  });

  it("stops again each time a loop comes back to its only line, but once for two statements on a line", async () => {
    const stops = async (source: string, line: number) => {
      const { steps, start } = (await debugProgram(runner, source, [line])).result.recording!;
      let count = 1;
      for (let at: number | undefined = start; (at = nextStep(steps, at!, "continue", new Set([`program:${line}`]))) !== undefined;) count++;
      return count;
    };
    expect(await stops("for (const one of [1, 2, 3]) {\n  console.log(one);\n}", 2)).toBe(3);
    expect(await stops("let a = 1; a++; a++;", 1)).toBe(1);
  });

  it("moves a breakpoint on a line without a statement to the next one that has one", async () => {
    const { recording } = (await debugProgram(runner, PROGRAM, [6])).result;
    expect(recording!.steps[recording!.start]!.line).toBe(7);
  });

  it("stops where an error came from, in a function or outside of all", async () => {
    for (const [source, line] of [["const a = 1;\nmissing();", 2], ["function f() {\n  missing();\n}\n\nf();", 2]] as const) {
      const { result } = await debugProgram(runner, source, [99]);
      const { recording, error } = result;
      expect(error).toMatchObject({ line, message: "missing is not defined" });
      expect(recording!.error).toBe("missing is not defined");
    }
    const { recording } = (await debugProgram(runner, "const a = 1;\nfunction f() {\n  missing();\n}\nif (a > 1) {\n  f();\n}\nf();", [6])).result;
    expect(recording!.steps[recording!.start]!.line).toBe(3);
  });

  it("goes to the line an error came from, also without breakpoints, after calls and after many steps", async () => {
    const debug = async (source: string, breakpoints: number[] = []) => (await debugProgram(runner, source, breakpoints)).result.recording!;
    const shown = ({ steps, start, failed }: Awaited<ReturnType<typeof debug>>) => [steps[start]!.line, start === failed];
    const made = await debug('const names: string[] = ["Ana"];\nconst second = names[1];\nconsole.log(second.toUpperCase());');
    expect([shown(made), made.steps[made.start]!.variables.map(([name]) => name), made.start]).toEqual([[3, true], ["names", "second"], 2]);
    // The function was fine, and the line that called it wasn't.
    const called = await debug("function none(list: number[]) {\n  list.push(1);\n  return undefined;\n}\nconst list: number[] = [];\nnone(list)!.x;");
    expect([shown(called), called.steps[called.start]!.variables[0]![1].text, called.steps[called.start - 1]!.name]).toEqual([[6, true], "[1]", "none"]);
    expect(shown(await debug("let n = 0;\nwhile (n < 9000) {\n  n++;\n}\nmissing();"))).toEqual([5, true]);
    const stopped = await debug("const a = 1;\nmissing();", [1]);
    expect([shown(stopped), stopped.failed]).toEqual([[1, false], 1]);
    // Many steps without an error: it begins at the first one.
    const long = await debug("let n = 0;\nwhile (n < 9000) {\n  n++;\n}");
    expect([shown(long), long.truncated]).toEqual([[1, false], true]);
  });

  it("shows `this` in methods, with private fields, and nowhere else", async () => {
    const source = `class Base { size = 1; }
class Machine extends Base {
  #coins = 2;
  private inserted = 0;
  constructor() {
    super();
    this.inserted = 50;
  }
  buy(price: number) {
    [1].forEach((n) => { this.inserted -= price; });
    return this.inserted;
  }
  static make() {
    return new Machine();
  }
}
function plain() {
  return 1;
}
const box = { n: 3, more() { return this.n; } };
Machine.make().buy(20);
plain();
box.more();`;
    const { steps } = (await debugProgram(runner, source, [])).result.recording!;
    const self = (line: number, name?: string) => steps.filter((step) => step.line === line && (!name || step.name === name)).map(({ variables }) => variables.find(([key]) => key === "this")?.[1].text);
    expect(self(6)).toEqual([undefined]);
    expect(self(7)).toEqual(["{#coins: 2, size: 1, inserted: 0}"]);
    expect(self(10)).toEqual(["{#coins: 2, size: 1, inserted: 50}", "{#coins: 2, size: 1, inserted: 50}"]);
    expect(self(11)[0]).toBe("{#coins: 2, size: 1, inserted: 30}");
    expect([...self(14), ...self(18)]).toEqual([undefined, undefined, undefined, undefined]);
    expect(self(20, "more")).toEqual(["{n: 3, more: function more}", "{n: 3, more: function more}"]);
  });

  it("uses programs above without going through them, and stops an endless loop", async () => {
    const { recording } = (await debugProgram(runner, "const b = plus(1);\nconsole.log(b);", [], { above: ["const plus = (n: number) => n + 1;"] })).result;
    expect(recording!.steps.map(({ line }) => line)).toEqual([1, 2]);
    expect((await debugProgram(runner, "while (true) {}", [])).result.error?.message).toContain("endless loop");
    expect((await debugProgram(runner, "let a = ;", [])).result).toMatchObject({ error: { line: 1 } });
  });

  it("believes nothing about a recording that doesn't fit", () => {
    const step = { file: "x", line: 1, name: "f", variables: [], callers: [] };
    expect(readRecording({ steps: [step], start: 0 })).toMatchObject({ steps: [{ file: "program" }], truncated: false });
    for (const wrong of [undefined, 3, { steps: [], start: 0 }, { steps: [step], start: 1 }, { steps: [{ ...step, callers: [7] }], start: 0 }, { steps: [{ ...step, line: "1" }], start: 0 }]) expect(readRecording(wrong)).toBeUndefined();
  });
});
