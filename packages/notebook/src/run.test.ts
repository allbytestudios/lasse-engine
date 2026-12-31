import { isSame } from "@lasse-engine/studio/src/tools";
import { describe, expect, it } from "vitest";
import { checkNotebook, readTest, runProgram, runTest, type CaseResult } from "./index";
import { nodeRunner } from "./node";

const runner = nodeRunner({ limit: 700 });
const casesOf = (test: string) => readTest(test, 1, (line, message) => expect.fail(`${line}: ${message}`));
const test = (source: string, body: string, options = {}) => runTest(runner, source, casesOf(body), options);
/** What went wrong in each case, or "" where it passed. */
const details = async (source: string, body: string, options = {}) => (await test(source, body, options)).cases.map(({ detail = "" }: CaseResult) => detail);

describe("running a program", () => {
  it("gives what it printed and what its variables hold, maps included", async () => {
    const { output, values, error } = await runProgram(runner, 'const a: number[] = [1, 2];\nconst m = new Map([["x", 1]]);\nfunction f() {}\nconsole.log("hi", a, m);');
    expect([output, error]).toEqual([['hi [1, 2] {"x": 1}'], undefined]);
    expect(values).toEqual({ a: { text: "[1, 2]", value: [1, 2] }, m: { text: '{"x": 1}', value: new Map([["x", 1]]) }, f: { text: "function f" } });
  });

  it("brings along what it needs from above, without printing it again", async () => {
    const above = ["let a = 1;\nconsole.log(a);", "a = 5;", "const unused = nothing;"];
    expect((await runProgram(runner, "console.log(a);", { above })).output).toEqual(["5"]);
    expect((await runProgram(runner, "const a = 9;\nconsole.log(a);", { above })).output).toEqual(["9"]);
    expect((await runProgram(runner, "console.log(unused);", { above })).error?.message).toContain("needs one of the programs above");
  });

  it("says where it stopped, and stops one that never ends", async () => {
    expect((await runProgram(runner, "let a = 1;\n\na.b.c = 2;", { above: ["let b = 1;"] })).error).toMatchObject({ line: 3 });
    expect((await runProgram(runner, "let a = b;\n\na.b.c = 2;", { above: ["let b = 1;\n\n"] })).error).toMatchObject({ line: 3 });
    expect((await runProgram(runner, "let a = ;")).error).toMatchObject({ line: 1 });
    expect((await runProgram(runner, "while (true) {}")).error?.message).toContain("took too long");
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 100);
    expect((await runProgram(runner, "while (true) {}", { signal: stop.signal })).error?.message).toBe("Stopped.");
  });
});

describe("testing a program", () => {
  it("tries other starting values, also those of a program above", async () => {
    const body = "one\n  expect b is 2\nmore\n  given a = 5\n  expect b is 6";
    expect(await details("const a = 1;\nconst b = a + 1;", body)).toEqual(["", ""]);
    expect(await details("const b = a + 1;", body, { above: ["const a = 1;"] })).toEqual(["", ""]);
    expect(await details("const a = 1;\nconst b = 2;", body)).toEqual(["", "`b` is 2, but it should be 6."]);
    expect((await details("const b = 2;", body))[1]).toContain("Keep the line that gives `a` its first value");
  });

  it("compares lists, objects and maps by what they hold", async () => {
    expect(await details('const m = new Map([["x", 1]]);\nconst o = { a: [1] };', 'map\n  expect m is new Map([["x", 1]])\nother\n  expect m is new Map([["x", 2]])\nobject\n  expect o is { a: [1] }\nnone\n  expect p is 1')).toEqual([
      "", '`m` is {"x": 1}, but it should be {"x": 2}.', "", "There's no variable named `p`. If it was created inside `{ }`, it only exists there, so create it outside.",
    ]);
  });

  it("asks questions about the variables, and compares what is printed", async () => {
    expect(await details('const rate = 50;\nconsole.log("a");\nconsole.log(rate);', 'yes\n  expect rate > 45 && rate < 55\nno\n  expect rate > 50\nbroken\n  expect rat > 1\nprints\n  prints "a"\n  prints "50"\nprints less\n  prints "a"')).toEqual([
      "", "This isn't true: `rate > 50`.", "We couldn't check `rat > 1`: rat is not defined", "", 'It prints "a", then "50", but it should print "a".',
    ]);
  });

  it("swaps functions, objects and classes, and keeps the line of an error", async () => {
    const swap = (code: string) => `other\n  swap thing\n${code.split("\n").map((line) => `    ${line}`).join("\n")}\n  expect a is 2`;
    expect(await details("function thing() {\n  return 1;\n}\nconst a = thing();", swap("function thing() {\n  return 2;\n}"))).toEqual([""]);
    expect(await details("const thing = { get: () => 1 };\nconst a = thing.get();", swap("const thing = {\n  value: 2,\n  get() { return this.value; },\n};"))).toEqual([""]);
    expect(await details("class thing {\n  a: number = 1;\n}\nconst a = new thing().a;", swap("class thing { a = 2; }"))).toEqual([""]);
    expect((await details("const a = 1;", swap("const thing = 1;")))[0]).toContain("Keep `thing`");
  });

  it("knows which functions a program calls, and doesn't give away the wrong one", async () => {
    const above = ["function a(n: number) { return n; }\nfunction b(n: number) { return null; }\nconst o = { c() {} };"];
    const body = "right calls\n  calls a, o.c\n  leaves out b\n  expect n is 1";
    const go = async (code: string) => (await details(code, body, { above }))[0];
    expect(await go("let n: number | null = 1;\nn = a(n);\n// n = b(n);\no.c();\nconsole.log(\"b(n)\");")).toBe("");
    expect(await go("let n: number | null = 1;\nn = a(n);\nn = b(n);\no.c();")).toBe("The program still has a call that shouldn't be there.");
    expect(await go("let n: number | null = 1;\n// n = a(n);\n/* o.c(); */")).toBe("The program should still call `a` and `o.c`.");
    expect(await details("a(1);", "only calls\n  calls a", { above })).toEqual([""]);
  });

  it("tries lines against the types", async () => {
    const body = 'types\n  allows age = 5;\n  refuses age = "5";';
    expect(await details("let age = 1;", body)).toEqual([""]);
    expect(await details("let age: any = 1;", body)).toEqual(['`age = "5";` should be a type error, but this code allows it.']);
    expect((await details('let age: number = "1";', body))[0]).toContain("There's one on line 1");
  });

  it("says why nothing could be tested", async () => {
    expect(await test("let a = ;", "one\n  expect a is 1")).toMatchObject({ passed: false, cases: [], problem: { line: 1 } });
  });
});

describe("checking a notebook", () => {
  const notebook = (first: string, solution: string, test = "it is 2\n  expect a is 2", top = "") =>
    `---\njnote: 1\nid: dummy\ntitle: A dummy\n${top}---\n## A {#a}\n\`\`\`ts\n${first}\n\`\`\`\n\`\`\`test\n${test}\n\`\`\`\n${solution && `::: Solution\n\`\`\`ts solution\n${solution}\n\`\`\`\n:::\n`}`;
  const mistakes = async (...of: Parameters<typeof notebook>) => (await checkNotebook(notebook(...of), runner)).mistakes.map(({ line, message }) => `${line}: ${message}`);

  it("wants a solution that passes, and first code that doesn't", async () => {
    expect(await mistakes("let a = 1;", "let a = 2;")).toEqual([]);
    expect(await mistakes("let a = 2;", "let a = 2;")).toEqual(["7: This program already passes its test, before anyone has changed it."]);
    expect(await mistakes("let a = 1;", "let a = 3;")).toEqual(['15: This solution doesn\'t pass. "it is 2": `a` is 3, but it should be 2.']);
  });

  it("lets a program without a solution pass by itself, such as one that balances numbers", async () => {
    expect(await mistakes("let a = 2;", "")).toEqual([]);
    expect((await mistakes("let a = 1;", ""))[0]).toContain("7: This program doesn't pass its test, and there is no solution");
  });

  it("finds type errors only when the notebook asks for types", async () => {
    const wrong = 'let a = 2;\nlet b: number = "x";';
    expect(await mistakes("let a = 1;", wrong)).toEqual([]);
    expect((await mistakes("let a = 1;", wrong, undefined, "types: yes\n"))[0]).toContain("There's one on line 2");
  });

  it("refuses a single & or | only when the notebook asks for it, and always explains the words of other languages", async () => {
    const bits = "let a = (6 & 3);";
    expect(await mistakes("let a = 1;", bits)).toEqual([]);
    expect((await mistakes("let a = 1;", bits, undefined, "bits: no\n"))[0]).toContain("A single `&` does something else");
    expect((await mistakes("let a = 1;", "let a = 1 | 2;\nlet b: 1 | 2 = 1;", undefined, "bits: no\n"))[0]).toContain("Line 1");
    expect((await mistakes("let a = 1;", "let a = 2;\nif (a > 1 and a < 3) {}"))[0]).toContain("The word `and` comes from other languages");
  });

  it("wants closed programs that run, with nothing hidden in them", async () => {
    const closed = async (code: string) => (await checkNotebook(`---\njnote: 1\nid: a\ntitle: A\n---\n\`\`\`ts closed\n${code}\n\`\`\`\n`, runner)).mistakes.map(({ line, message }) => `${line}: ${message}`);
    expect(await closed("type A = 1;\n// B\nfunction b(): A { return 1; }")).toEqual([]);
    expect((await closed("function b() {}\nlet c = 1;"))[0]).toContain("8: A closed program only has functions and types");
    expect((await closed("function b() {\n  let = ;\n}"))[0]).toContain("8: This closed program has a syntax error");
  });

  it("finds code in a test that isn't one value", async () => {
    for (const value of ["1); alert(1", "1 // x", "", "let b"]) if (value) expect(await mistakes("let a = 1;", "let a = 2;", `one\n  expect a is ${value}`)).toEqual([`12: This isn't a value: \`${value}\`.`]);
    expect(await mistakes("let a = 1;", "let a = 2;", "one\n  swap a\n    let b = 2;\n  expect a is 2")).toEqual(["12: The other version has to make `a`, and nothing else."]);
    expect(await mistakes("let a = 1;", 'let a = "http://b.c";', 'one\n  expect a is "http://b.c"')).toEqual([]);
  });
});

it("maps and sets are the same when they hold the same", () => {
  expect(isSame(new Map([["a", [1]]]), new Map([["a", [1]]]))).toBe(true);
  expect(isSame(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
  expect(isSame(new Map(), {})).toBe(false);
  expect([isSame(new Set([1, 2]), new Set([2, 1])), isSame(new Set([1]), new Set([2]))]).toEqual([true, false]);
  expect(isSame(new Date(1), new Date(2))).toBe(false);
});
