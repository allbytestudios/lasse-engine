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
