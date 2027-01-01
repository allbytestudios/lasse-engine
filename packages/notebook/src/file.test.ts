import { describe, expect, it } from "vitest";
import { fileTestsOf, outlineOf, programsOf, readNotebook, writeNotebook, withoutBooks, type Notebook } from "./index";

// Dummy notebooks: they only exist for these tests.
const top = (more = "") => `---\njnote: 1\nid: dummy\ntitle: A dummy\n${more}---\n`;
const every = `${top("goal: Try every part.\nlicense: MIT\ntypes: yes\nreleased: no\n")}
## One

Text with **bold** and a list:
- a
- b

| A | B |
|---|---|
| 1 | 2 |

\`\`\`ts
const a = 1;

console.log(a);
\`\`\`

::: Why?
Because.

\`\`\`ts
const b = a + 1;
\`\`\`
:::


### Two {#two}

\`\`\`ts
let c = 0;
\`\`\`

\`\`\`test
it is 5
  given a = [1, 2]
  expect c is 5
  expect c > 4 && c < 6
it prints two lines
  prints "a \\"b\\""
  prints "c"
the types are right
  allows c = 6;
  refuses c = "6";
it calls the right ones
  calls f, o.p
  leaves out g
another version works too
  swap f
    function f() {

      return 1;
    }
  expect c is 1
\`\`\`

::: Solution
\`\`\`ts solution
let c = 5;
\`\`\`
:::

## More {optional}

### Three

\`\`\`ts
let d;
\`\`\`

\`\`\`test
it is 1
  expect d is 1
\`\`\`

## Four {#four}

\`\`\`ts
\`\`\`
`;
const read = (source: string): Notebook => {
  const { notebook, mistakes } = readNotebook(source);
  expect(mistakes).toEqual([]);
  return notebook!;
};
/** The mistakes in what follows the lines at the top, as "line: message". The first line after them is line 6. */
const mistakes = (body: string) => readNotebook(top() + body).mistakes.map(({ line, message }) => `${line}: ${message}`);

describe("reading a notebook", () => {
  it("knows what the top says, and what it says when nothing is there", () => {
    expect(read(every).about).toEqual({ id: "dummy", title: "A dummy", goal: "Try every part.", license: "MIT", types: true, released: false, bits: true, shares: "title" });
    expect(read(top()).about).toEqual({ id: "dummy", title: "A dummy", types: false, released: true, bits: true, shares: "title" });
  });

  it("finds every part in order, with its line", () => {
    const { parts } = read(every);
    expect(parts.map(({ kind }) => kind)).toEqual(["title", "text", "text", "program", "fold", "title", "program", "test", "fold", "title", "title", "program", "test", "title", "program"]);
    const lines = every.split("\n");
    for (const part of parts) {
      const first = lines[part.line - 1]!;
      expect({ title: "#", text: "", program: "```ts", test: "```test", fold: "::: " }[part.kind]).toBe(part.kind === "title" ? first[0] : part.kind === "text" ? "" : first.slice(0, { program: 5, test: 7, fold: 4 }[part.kind]));
    }
    expect(parts[5]).toMatchObject({ text: "Two", name: "two", level: 3, optional: false });
    expect(parts[3]).toMatchObject({ code: "const a = 1;\n\nconsole.log(a);" });
  });

  it("reads what a later book explains, and writes it as it was", () => {
    const source = `${top()}A [strange \`word\`]{later 205} and [one more]{later}.\n\n::: A topic {later 205}\nText\n- with [a word]{later 1.2}\n:::\n\n::: Other {later}\nText\n:::\n`;
    const notebook = read(source);
    expect(notebook.parts.slice(1)).toMatchObject([{ title: "A topic", later: "205" }, { title: "Other", later: "" }]);
    expect(writeNotebook(notebook)).toBe(source);
    expect(withoutBooks(notebook, { 205: "Two" })).toEqual([{ line: 10, message: "There is no book `1.2` in the list." }]);
    expect(withoutBooks(notebook, {}).map(({ line }) => line)).toEqual([6, 8, 10]);
  });

  it("reads every line of a test", () => {
    const test = read(every).parts.find((part) => part.kind === "test")!;
    expect(test.kind === "test" && test.cases.map(({ name, steps }) => [name, steps.map(({ line: _, ...step }) => step)])).toEqual([
      ["it is 5", [{ kind: "given", name: "a", value: "[1, 2]" }, { kind: "is", name: "c", value: "5" }, { kind: "true", question: "c > 4 && c < 6" }]],
      ["it prints two lines", [{ kind: "prints", text: 'a "b"' }, { kind: "prints", text: "c" }]],
      ["the types are right", [{ kind: "allows", code: "c = 6;" }, { kind: "refuses", code: 'c = "6";' }]],
      ["it calls the right ones", [{ kind: "calls", names: ["f", "o.p"] }, { kind: "leaves", names: ["g"] }]],
      ["another version works too", [{ kind: "swap", name: "f", code: "function f() {\n\n  return 1;\n}" }, { kind: "is", name: "c", value: "1" }]],
    ]);
    const lines = every.split("\n");
    if (test.kind === "test") for (const { name, line, steps } of test.cases) {
      expect(lines[line - 1]).toBe(name);
      for (const step of steps) expect(lines[step.line - 1]).toMatch(/^ {2}\w/);
    }
  });

  it("writes it again exactly as it was", () => {
    expect(writeNotebook(read(every))).toBe(every);
    const fences = `${top()}\n\`\`\`\`ts\nconst text = \`\n\`\`\`\n\`;\n\`\`\`\`\n`;
    expect(writeNotebook(read(fences))).toBe(fences);
    expect(writeNotebook(read(every.replaceAll("\n", "\r\n")))).toBe(every);
  });

  it("keeps HTML as the text that it is", () => {
    expect(read(`${top()}\n<b onclick="x()">hi</b>\n`).parts).toMatchObject([{ kind: "text", markdown: '<b onclick="x()">hi</b>' }]);
  });
});

describe("a closed program", () => {
  const closed = (after: string) => `${top()}## A {#a}\n\`\`\`ts closed\nfunction f() {}\n\`\`\`\n${after}`;

  it("is above the others, is written as it was, and has no test", () => {
    const source = closed("```ts\nf();\n```\n```test\nit calls\n  calls f\n```\n");
    expect(writeNotebook(read(source))).toBe(source);
    expect(programsOf(read(source)).map(({ program, above, tests }) => [program.closed, above.length, tests.length])).toEqual([[true, 0, 0], [undefined, 1, 1]]);
    expect(readNotebook(closed("```test\nx\n  calls f\n```\n")).mistakes[0]!.message).toContain("A closed one can't have a test");
  });

  it("shows how to use its functions, and says what nobody would see", () => {
    const code = "// For the author.\n\n// Adds one.\n// Always.\nfunction f(a: number): number {\n  return a + 1; // secret\n}\n\ninterface A { b: number }\nfunction g() {}\nconst hidden = 1;\n";
    expect(outlineOf(code)).toEqual({ text: "// Adds one.\n// Always.\nfunction f(a: number): number { /* … */ }\n\ninterface A { b: number }\n\nfunction g() { /* … */ }", other: [11] });
  });
});

describe("programs in a notebook", () => {
  const names = (source: string) => programsOf(read(source)).map(({ program, title, optional, above, tests, solutions }) =>
    [program.code.split("\n")[0], title?.text, optional, above.length, tests.length, solutions.length]);

  it("see those above them under the same title, or in the whole file", () => {
    expect(names(every)).toEqual([
      ["const a = 1;", "One", false, 0, 0, 0], ["const b = a + 1;", "One", false, 1, 0, 0], ["let c = 0;", "Two", false, 0, 1, 1],
      ["let d;", "Three", true, 0, 1, 0], ["", "Four", false, 0, 0, 0],
    ]);
    expect(names(every.replace("types: yes", "shares: file")).map((one) => one[3])).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("a test for a file of the project", () => {
  const source = `${top()}\n## A {#a}\n\n\`\`\`test rules/score.ts\nit is 1\n  expect a is 1\n\`\`\`\n\n::: \`Map<string, number>\`\n\`\`\`ts solution\nlet a = 1;\n\`\`\`\n:::\n`;

  it("needs no program above it, and has its own solution", () => {
    const notebook = read(source);
    expect(fileTestsOf(notebook)).toMatchObject([{ tested: { file: "rules/score.ts" }, title: { name: "a" }, optional: false, solutions: [{ code: "let a = 1;" }] }]);
    expect(programsOf(notebook)).toEqual([]);
    expect(notebook.parts.at(-1)).toMatchObject({ title: "`Map<string, number>`" });
    expect(writeNotebook(notebook)).toBe(source);
  });

  it("can't reach outside the project", () => {
    for (const file of ["../game.ts", "/game.ts", "a/../../game.ts", "https://a.b/c.ts", "game.js"]) {
      expect(mistakes(`## A {#a}\n\`\`\`test ${file}\nit is 1\n  expect a is 1\n\`\`\`\n`)).toEqual(["7: After `test` comes a file of the project, such as `test rules/score.ts`, or what the test finds in the project, such as `test find addTax, addShipping`."]);
    }
  });
});

describe("mistakes in a notebook", () => {
  const program = "```ts\nlet a = 1;\n```\n", test = "```test\nit is 1\n  expect a is 1\n```\n";

  it("are found at the top", () => {
    const of = (source: string) => readNotebook(source);
    expect(of("## Hello").notebook).toBeUndefined();
    expect(of("---\nid: a\ntitle: A\n---\n")).toEqual({ mistakes: [{ line: 2, message: "The top needs the version of the format: `jnote: 1`." }] });
    const newer = of("---\nid: a\njnote: 2\ntitle: A\n---\n");
    expect([newer.notebook, newer.mistakes.map(({ line }) => line)]).toEqual([undefined, [3]]);
    expect(newer.mistakes[0]!.message).toContain("Use a newer one");
    expect(of("---\njnote: 1\nid: a\ncolor: red\ntypes: maybe\nid: b\n---\n").mistakes.map(({ line, message }) => `${line}: ${message}`)).toEqual([
      "2: The top needs `title`.", "4: There's no setting `color`. These exist: jnote, id, title, goal, license, types, released, bits, shares.",
      "5: `types` can be yes or no, not `maybe`.", "6: `id` is there twice.",
    ]);
  });

  it("are found in titles, blocks and folds", () => {
    expect(mistakes("## A {#a} {blue}\n## B {#a}\n# C\n")).toEqual([
      "6: In `{ }`, a title can have a name such as `#total`, and `optional`. This isn't one of them: `blue`.",
      "7: The name `#a` is already used on line 6.",
      "8: Titles start with `##`, `###` or `####`. The title of the whole notebook is at the top.",
    ]);
    expect(mistakes("```js\n1\n```\n\n```ts\n1\n")).toEqual(["6: Blocks are marked `ts`, `ts closed`, `ts solution` or `test`, and this one has `js`.", "10: This block has no end. Close it with a line of its own: ```"]);
    expect(mistakes("::: A\ntext\n::: B\n:::\n:::\n")).toEqual(["8: The fold from line 6 is still open. A fold can't have another one inside.", "10: This ends a fold, but none is open."]);
    expect(mistakes("::: A\ntext\n## B\n")).toEqual(["8: The fold from line 6 is still open. A fold can't have titles inside."]);
    expect(mistakes("::: A {latr 205}\ntext\n:::\n")).toEqual(["6: In `{ }`, a fold can have `later`, or `later` and the number of a book, such as `{later 205}`. This is something else: `{latr 205}`."]);
    expect(mistakes("::: {later}\ntext\n:::\n")).toEqual(["6: This needs a title in front of `{ }`."]);
    expect(mistakes("::: A {later}\n```ts\n1;\n```\n:::\n")).toEqual(["7: What is about a later book only has text, and no programs or tests."]);
    expect(mistakes("fine: `[a]{b}`\n- [a word]{later two books}\n")).toEqual(["7: After `[ ]`, `{ }` can have `later`, or `later` and the number of a book, such as `{later 205}`. This is something else: `{later two books}`."]);
    expect(mistakes("text\n::: A\n")).toEqual(["7: This fold has no end. Close it with a line of its own: :::"]);
  });

  it("are found where a test or a solution has nothing it belongs to", () => {
    expect(mistakes(`## A {#a}\n${test}`)).toEqual(["7: This test has no program above it, under the same title. A closed one can't have a test."]);
    expect(mistakes(`## A\n${program}${test}`)).toEqual(["10: This test counts, so the title above it needs a name that never changes, such as `{#total}`."]);
    expect(mistakes(`## A {optional}\n### B\n${program}${test}`)).toEqual([]);
    expect(mistakes(`## A {optional}\n## B\n${program}${test}`)).toHaveLength(1);
    expect(mistakes(`## A {#a}\n${program}\`\`\`ts solution\nlet a = 1;\n\`\`\`\n`)).toEqual([
      "10: Put a solution in a fold, so that nobody sees it by accident.", "10: This solution has no test above it, under the same title.",
    ]);
  });

  it("are found inside a test", () => {
    const inTest = (body: string) => mistakes(`## A {#a}\n${program}\`\`\`test\n${body}\n\`\`\`\n`);
    expect(inTest("")).toEqual(["10: This test is empty."]);
    expect(inTest("  expect a is 1")).toEqual(["10: This test is empty.", "11: A case starts with its name, on a line that isn't indented."]);
    expect(inTest("one\n  given a = 1")).toEqual(['11: The case "one" doesn\'t check anything. Add a line with `expect`, `fails`, `prints`, `allows`, `refuses`, `calls` or `leaves out`.']);
    expect(inTest("one\n  prints blue\n  given a\n  wants a\n    expect a is 1\n  swap f\n  expect a is 1")).toEqual([
      '12: The line that it prints goes in double quotes: `prints "blue"`.', "13: A starting value looks like this: `given total = 5`.",
      "14: A line in a case starts with given, expect, fails, prints, allows, refuses, calls, leaves out or swap, not with `wants`.",
      "15: Lines in a case are indented by two spaces. Only the code after `swap` is indented further.",
      "16: Write the other version of `f` below this line, indented by four spaces.",
    ]);
  });
});
