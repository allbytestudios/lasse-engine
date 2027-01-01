import { describe, expect, it } from "vitest";
import { BuildError, filesOf, folderOf, jsonMistake, makeBuild } from "./build";
import { Files } from "./files";
import { readFromFrame } from "./messages";

const mistake = (run: () => unknown) => {
  try { run(); } catch (error) { if (error instanceof BuildError) return error.mistake; throw error; }
  return undefined;
};
const fight = JSON.stringify({ scripts: { Fight: {} } });

describe("a build", () => {
  it("has the scenes, the scripts and the settings of one game", () => {
    const build = makeBuild(3, "battle/", { "battle/game.json": '{ "start": "fight" }', "battle/fight.scene": fight, "battle/people/fox.scene": "{}", "battle/rules.ts": "export const a: number = 1;" });
    expect(Object.keys(build.scenes)).toEqual(["fight", "people/fox"]);
    expect([build.number, build.game, build.scripts[0]!.path, build.scripts[0]!.code.includes("number")]).toEqual([3, { start: "fight" }, "battle/rules.ts", false]);
  });

  it("says where a mistake is", () => {
    const wrong = (more: object) => mistake(() => makeBuild(1, "", { "a.scene": "{}", ...more }));
    expect(wrong({ "rules.ts": "const a = 1;\nconst b = ;\n" })).toMatchObject({ path: "rules.ts", line: 2 });
    expect(wrong({ "b.scene": '{\n  "x": 1,\n  "y": 2,\n}' })).toMatchObject({ path: "b.scene", line: 4 });
    expect(wrong({ "b.scene": '{\n  "x": 1' })).toMatchObject({ path: "b.scene", line: 2 });
    expect(wrong({ "game.json": "[]" })).toMatchObject({ path: "game.json", line: 1 });
    expect(mistake(() => makeBuild(1, "", {}))).toMatchObject({ message: expect.stringContaining("no scene") });
    expect(jsonMistake('{ "x": 1 }')).toBeUndefined();
  });

  it("knows which game a file belongs to", () => {
    const paths = ["start.jnote", "a.scene", "battle/game.json", "battle/fight.scene", "battle/people/fox.ts", "other/b.scene"];
    expect(["battle/people/fox.ts", "other/b.scene", "a.scene"].map((path) => folderOf(path, paths))).toEqual(["battle/", "", ""]);
    expect(filesOf("battle/", paths)).toEqual(["battle/game.json", "battle/fight.scene", "battle/people/fox.ts"]);
    expect(filesOf("", paths)).toEqual(["a.scene", "other/b.scene"]);
  });
});

describe("the files of a project", () => {
  const original: Record<string, string> = { "rules.ts": "export const a = 1;\r\n", "fight.scene": fight };
  const open = async (kept = new Map<string, string>()) => ({
    kept, files: await Files.start({
      paths: Object.keys(original), load: async (path) => original[path]!,
      store: { load: async (path) => kept.get(path), save: (path, text) => void (text === undefined ? kept.delete(path) : kept.set(path, text)) },
    }),
  });

  it("keep only what is different, and know it at the next visit", async () => {
    const { files, kept } = await open(), heard: string[] = [];
    files.on("change", (path) => heard.push(path));
    expect(await files.open("rules.ts")).toBe("export const a = 1;\n");
    files.write("rules.ts", "export const a = 2;\n");
    files.write("rules.ts", "export const a = 2;\n");
    expect([[...kept], heard, files.isChanged("rules.ts")]).toEqual([[["rules.ts", "export const a = 2;\n"]], ["rules.ts"], true]);
    const later = (await open(kept)).files;
    expect(await later.open("rules.ts")).toBe("export const a = 2;\n");
    later.reset("rules.ts");
    expect([kept.size, later.isChanged("rules.ts")]).toEqual([0, false]);
  });

  it("make a new build only after a change", async () => {
    const { files } = await open(), first = await files.build("rules.ts");
    expect([first.number, await files.build("fight.scene") === first, files.changedSince(first)]).toEqual([1, true, []]);
    files.write("rules.ts", "export const a = ;");
    expect(files.changedSince(first)).toEqual(["rules.ts"]);
    await expect(files.build("rules.ts")).rejects.toThrow("rules.ts");
    files.write("rules.ts", "export const a = 3;");
    expect((await files.build("rules.ts")).number).toBe(2);
  });
});

it("accepts only well-formed messages from the frame", () => {
  expect(readFromFrame({ type: "running", settings: { a: 1, b: { c: 1 }, d: ["x"] }, extra: 1 })).toEqual({ type: "running", settings: { a: 1, d: ["x"] } });
  expect(readFromFrame({ type: "error", message: "Oops", path: "a.ts", line: "3", seconds: NaN })).toEqual({ type: "error", message: "Oops", path: "a.ts", seconds: 0 });
  expect(readFromFrame({ type: "active", active: 1 })).toEqual({ type: "active", active: false });
  const node = { id: 3, depth: 1, name: "fox", kind: "Node", visible: 1, scripts: ["Runner", 5], extra: 1 };
  expect(readFromFrame({ type: "nodes", nodes: [node, { ...node, id: -1 }, "x"], files: { Runner: "fight.ts", Other: 1 } })).toEqual({ type: "nodes", nodes: [{ id: 3, depth: 1, name: "fox", kind: "Node", visible: false, scripts: ["Runner"] }], files: { Runner: "fight.ts" } });
  expect(readFromFrame({ type: "node", id: 3, values: [{ name: "x", value: 5, open: true }, { name: "y", value: {} }] })).toEqual({ type: "node", id: 3, values: [{ name: "x", value: 5, open: true }] });
  for (const bad of [null, "ready", { type: "nodes" }, { type: "picked", id: "3" }, { type: "refused" }, [], { type: "log" }, { type: "report", name: 1 }, { type: "run" }, { type: "running" }]) expect(readFromFrame(bad)).toBeUndefined();
});
