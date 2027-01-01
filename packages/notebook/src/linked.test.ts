import { describe, expect, it } from "vitest";
import { nodeRunner } from "./node";
import { checkNotebook, readTest, runTest } from "./index";

const runner = nodeRunner({ limit: 700 });
const casesOf = (body: string) => readTest(body, 1, (line, message) => expect.fail(`${line}: ${message}`));
/** Tests one of these files. */
const test = (files: Record<string, string>, path: string, body: string, options = {}) => runTest(runner, files[path]!, casesOf(body), { file: { path, open: (one) => files[one] }, ...options });

const game = {
  "rules.ts": 'import { armorOf, type Creature } from "./data/creatures";\nimport * as chance from "./chance.ts";\n\nexport function damageOf(strength: number, to: Creature): number {\n  return Math.max(1, strength - armorOf(to)) + chance.bonus;\n}\nconst inside = 3;\nexport { inside as shown };',
  "data/creatures.ts": 'import { lowest } from "./index";\nexport interface Creature { armor: number }\nexport const armorOf = ({ armor }: Creature): number => {\n  if (armor < lowest) throw new Error("too little");\n  return armor;\n};',
  "data/index.ts": "export const lowest = 0;",
  "chance.ts": "export let bonus = 0;",
};

describe("a test for a file that imports others", () => {
  it("runs it with them, as they are now", async () => {
    expect(await test(game, "rules.ts", "armor counts\n  expect damageOf(7, { armor: 2 }) === 5\n  expect inside === 3")).toMatchObject({ passed: true });
    expect(await test({ ...game, "chance.ts": "export let bonus = 2;" }, "rules.ts", "armor counts\n  expect damageOf(7, { armor: 2 }) === 5")).toMatchObject({ passed: false });
    expect(await test(game, "data/creatures.ts", "armor\n  expect armorOf({ armor: 2 }) === 2")).toMatchObject({ passed: true });
  });

  it("names the file and the line of a mistake in another one", async () => {
    expect((await test(game, "rules.ts", "a\n  expect damageOf(7, { armor: 2 }) === 5\nb\n  expect damageOf(7, { armor: -2 }) === 5")).cases[1]!.detail).toContain("too little");
    const stops = { "a.ts": 'import { b } from "./b";\nexport const a = b;', "b.ts": "export const b = 1;\n\nthrow new Error(\"no\");" };
    expect((await test(stops, "a.ts", "a\n  expect a === 1")).cases[0]!.detail).toBe("b.ts, line 3: no");
    expect((await test({ ...stops, "b.ts": "export const b = 1;\nconst = 2;" }, "a.ts", "a\n  expect a === 1")).problem).toMatchObject({ path: "b.ts", line: 2 });
    expect((await test({ "a.ts": "const a = 1;\nexport function f() { throw new Error('x'); }\nf();" }, "a.ts", "a\n  expect a === 1")).cases[0]!.detail).toBe("x");
  });

  it("says which file is missing, and that packages can't be used", async () => {
    expect((await test({ "a.ts": '\nimport { b } from "./b";\nb();' }, "a.ts", "a\n  expect true")).problem).toEqual({ message: 'There is no file "./b".', line: 2 });
    expect((await test({ "a.ts": 'import { b } from "./b";\nb();', "b.ts": 'import { Script } from "@lasse-engine/world";\nexport const b = Script;' }, "a.ts", "a\n  expect true")).problem).toMatchObject({ path: "b.ts", line: 1, message: expect.stringContaining('imports "@lasse-engine/world"') });
    // Only its types are used, so nothing has to be there.
    expect(await test({ "a.ts": 'import type { Node } from "@lasse-engine/world";\nexport const a = (node: Node) => 1;' }, "a.ts", "a\n  expect a(undefined) === 1")).toMatchObject({ passed: true });
  });

  it("allows two files that need each other, and has each of them once", async () => {
    const files = { "a.ts": 'import { odd } from "./b";\nexport class Mark {}\nexport function even(n: number): boolean { return n === 0 || odd(n - 1); }', "b.ts": 'import { even, Mark } from "./a";\nexport function odd(n: number): boolean { return n !== 0 && even(n - 1); }\nexport const isMark = (one: unknown) => one instanceof Mark;' };
    expect(await test(files, "a.ts", "both\n  expect even(10)\n  expect !even(7)")).toMatchObject({ passed: true });
  });

  it("checks types across them", async () => {
    expect(await test(game, "rules.ts", "armor counts\n  expect damageOf(7, { armor: 2 }) === 5", { types: true })).toMatchObject({ passed: true });
    const wrong = { ...game, "rules.ts": game["rules.ts"].replace("armorOf(to)", 'armorOf("bear")') };
    expect((await test(wrong, "rules.ts", "a\n  expect true", { types: true })).cases[0]!.detail).toMatch(/line 5/);
    // The other file changed, and the checker notices.
    expect(await test({ ...wrong, "data/creatures.ts": "export type Creature = string;\nexport const armorOf = (who: string) => who.length;" }, "rules.ts", "a\n  expect true", { types: true })).toMatchObject({ passed: true });
  });
});

describe("files that are only imported for their types", () => {
  const files = {
    "reading.ts": 'import type { Creature } from "./data";\nimport { Size } from "./size";\nexport const nameOf = (one: Creature): string => one.name;\nexport const sizeOf = (one: Creature): Size => one.size;',
    "data/index.ts": 'import type { Size } from "../size";\nimport { start } from "./start";\nexport type { Other } from "./other";\nexport interface Creature { name: string; size: Size }\nstart();\nthrow new Error("this file must not run");',
    "data/start.ts": "export const start = () => {};", "data/other.ts": "export type Other = 1;",
    "size.ts": "export type Size = 1 | 2;",
  };
  const body = 'name\n  expect nameOf({ name: "Owl", size: 1 }) === "Owl"';

  it("are there for the type checker, and don't run", async () => {
    expect(await test(files, "reading.ts", body, { types: true })).toMatchObject({ passed: true, cases: [{ name: "name" }] });
    const wrong = { ...files, "size.ts": "export type Size = string;", "reading.ts": `${files["reading.ts"]}\nexport const big = (one: Creature) => one.size * 2;` };
    expect((await test(wrong, "reading.ts", body, { types: true })).cases.map(({ passed }) => passed)).toEqual([false, true]);
  });

  it("are missed in plain words", async () => {
    const { "size.ts": _, ...others } = files;
    expect((await test(others, "reading.ts", body, { types: true })).cases[0]!.detail).toBe("There's one on line 2: Cannot find module './size' or its corresponding type declarations.");
  });
});

describe("a call that has to fail", () => {
  const source = 'export function ageOf(text: string): number {\n  const age = Number(text);\n  if (Number.isNaN(age)) throw new Error(`"${text}" is not an age`);\n  return age;\n}';
  const detail = async (line: string) => (await test({ "a.ts": source }, "a.ts", `a\n  expect ageOf("3") === 3\n  ${line}\n  expect ageOf("4") === 4`)).cases[0]!.detail;

  it("passes when the message has the text", async () => {
    expect(await detail('fails ageOf("x with y") with "x with y"')).toBeUndefined();
    expect(await detail('fails ageOf("x") with "\\"x\\" is"')).toBeUndefined();
  });

  it("says what happened otherwise", async () => {
    expect(await detail('fails ageOf("7") with "7"')).toBe('`ageOf("7")` should stop with an error, but it gives 7.');
    expect(await detail('fails ageOf("x") with "years"')).toBe('`ageOf("x")` stops with the error "\\"x\\" is not an age", but its message should contain "years".');
    expect(await detail('fails agesOf("x") with "x"')).toContain("agesOf is not defined");
  });

  it("needs the text", () => {
    for (const line of ['fails ageOf("x")', 'fails ageOf("x") with ""', "fails ageOf(1) with x"]) {
      const wrong: string[] = [];
      readTest(`a\n  expect true\n  ${line}`, 1, (at, message) => wrong.push(`${at} ${message}`));
      expect(wrong, line).toEqual([expect.stringContaining("3 Write the call")]);
    }
  });
});

it("says when only a type error keeps the first files from passing", async () => {
  const notebook = '---\njnote: 1\nid: a\ntitle: A\ntypes: yes\n---\n\n## One {#one}\n\n```test a.ts\none\n  expect one === 1\n```\n';
  const { mistakes, unchecked } = await checkNotebook(notebook, runner, { file: () => 'export const one: string = 1;', finished: () => "export const one = 1;" });
  expect([mistakes, unchecked.map(({ message }) => message)]).toEqual([[], [expect.stringContaining("Only a type error keeps `a.ts`")]]);
});

it("checks a notebook's tests against the project, at its start and when it is finished", async () => {
  const notebook = '---\njnote: 1\nid: a\ntitle: A\n---\n\n## One {#one}\n\n```test rules.ts\ntwice\n  expect twice(2) === 4\n```\n';
  const start: Record<string, string> = { "rules.ts": 'import { two } from "./two";\nexport const twice = (n: number) => n;\ntwo;', "two.ts": "export const two = 2;" };
  const done: Record<string, string> = { "rules.ts": 'import { two } from "./two";\nexport const twice = (n: number) => n * two;' };
  const check = async (options = {}) => {
    const { mistakes, unchecked } = await checkNotebook(notebook, runner, options);
    return [mistakes, unchecked].map((all) => all.map(({ line, message }) => `${line} ${message}`));
  };
  const file = (path: string) => start[path], finished = (path: string) => done[path];
  expect(await check({ file, finished })).toEqual([[], []]);
  expect(await check()).toEqual([[], [expect.stringContaining("This test is for `rules.ts`")]]);
  expect(await check({ file })).toEqual([[], [expect.stringContaining("doesn't pass this test yet")]]);
  expect(await check({ file, finished: file })).toEqual([[expect.stringContaining("The finished `rules.ts` doesn't pass")], []]);
  expect(await check({ file: (path: string) => done[path] ?? start[path], finished })).toEqual([[expect.stringContaining("already passes")], []]);
  expect(await check({ file: () => undefined })).toEqual([[expect.stringContaining("no such file")], []]);
});
