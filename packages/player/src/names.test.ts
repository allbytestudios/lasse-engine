import { describe, expect, it } from "vitest";
import { Files } from "./files";
import { afterMoves, namesIn } from "./names";
import { around, lastOf, linkTo, resolve } from "./paths";

const move = (texts: Record<string, string>, moves: Record<string, string>) => afterMoves(texts, new Map(Object.entries(moves)));

it("knows the way from one file to another", () => {
  for (const [from, to, link] of [["a.ts", "b.ts", "./b.ts"], ["x/a.ts", "b.ts", "../b.ts"], ["a.ts", "x/y/b.ts", "./x/y/b.ts"], ["x/y/a.ts", "x/z/b.ts", "../z/b.ts"], ["x/a.ts", "x/b.ts", "./b.ts"]] as const) {
    expect(linkTo(from, to)).toBe(link);
    expect(resolve(from, link)).toBe(to);
  }
  expect([around("a.ts"), around("x/a.ts"), around("x/y/"), around("x/"), lastOf("x/y/"), lastOf("x/a.ts")]).toEqual(["", "x/", "x/", "", "y", "a.ts"]);
});

describe("files that move", () => {
  const code = {
    "fight.ts": 'import { damageOf } from "./rules";\nimport type { Creature } from \'./data\';\nexport * from "./rules.ts";\nimport { Script } from "@lasse-engine/world";\n// from "./rules"\nconst text = "./rules";',
    "rules.ts": 'import { names } from "./data/index";\nexport const damageOf = 1;', "data/index.ts": 'export { start } from "./start";', "data/start.ts": "export const start = 1;",
  };

  it("are found by imports, which are written the same way as before", () => {
    const { texts } = move(code, { "rules.ts": "battle/math/rules.ts" });
    expect(texts["fight.ts"]).toBe(code["fight.ts"].replace('from "./rules";\nimport type', 'from "./battle/math/rules";\nimport type').replace("./rules.ts", "./battle/math/rules.ts"));
    expect(texts["rules.ts"]).toContain('"../../data/index"');
    const other = move(code, { "data/index.ts": "creatures/index.ts" }).texts;
    expect([other["fight.ts"]!.includes("from './creatures'"), other["rules.ts"]!.includes('"./creatures/index"'), other["data/index.ts"]]).toEqual([true, true, 'export { start } from "../data/start";']);
    expect(move(code, { "data/index.ts": "data.ts", "data/start.ts": "data/start.ts" }).texts["fight.ts"]).toBe(code["fight.ts"]);
  });

  it("stay as they are when a whole folder moves", () => {
    const inside = Object.fromEntries(Object.entries(code).map(([path, text]) => [`one/${path}`, text]));
    expect(move(inside, Object.fromEntries(Object.keys(inside).map((path) => [path, path.replace("one/", "two/three/")]))).texts).toEqual(inside);
  });

  it("take the full way when a short one would lead somewhere else", () => {
    expect(move({ "a.ts": 'import "./b";', "b.ts": "", "c/index.ts": "" }, { "b.ts": "d/index.ts", "c/index.ts": "d.ts" }).texts["a.ts"]).toBe('import "./d/index";');
    expect(move({ "a.ts": 'import "./b";', "b/index.ts": "", "c.ts": "" }, { "b/index.ts": "d/index.ts", "c.ts": "d.ts" }).texts["a.ts"]).toBe('import "./d/index.ts";');
  });

  const game = {
    "game.json": '{\n  "start": "field",\n  "sheets": { "bear": {} },\n  "events": { "meet": { "room": "field", "steps": [{ "do": "add", "scene": "bear" }, { "do": "scene", "room": "cave" }] } }\n}',
    "field.scene": '{\n  "scripts": { "Door": { "to": "cave", "sound": "creak" } },\n  "children": [\n    { "scene": "bear", "x": 3 },\n    { "scene": "bear", "name": "other" },\n    { "kind": "Sprite", "name": "bear", "sheet": "bear" }\n  ]\n}',
    "bear.scene": "{}", "cave.scene": "{}",
    "door.ts": 'this.world.go("cave");\nconst made = this.world.add("bear");\nthis.node.find("bear");\nconst next = "cave";\nset.add("bear");\nconst all = { "bear": 1 };',
  };

  it("are found by scenes, scripts and settings, and nodes keep their names", () => {
    const { texts, doubts } = move(game, { "bear.scene": "animals/big-bear.scene" });
    expect(texts["field.scene"]).toBe(game["field.scene"].replace('"scene": "bear", "x"', '"scene": "animals/big-bear", "name": "bear", "x"').replace('"scene": "bear", "name": "other"', '"scene": "animals/big-bear", "name": "other"'));
    expect(texts["game.json"]).toBe(game["game.json"].replace('"scene": "bear"', '"scene": "animals/big-bear"'));
    expect(texts["door.ts"]).toBe(game["door.ts"].replace('world.add("bear")', 'world.add("animals/big-bear")'));
    // What these make has another name now, and the last one may mean the scene.
    expect(doubts).toEqual([{ path: "door.ts", line: 2, text: "bear" }, { path: "door.ts", line: 5, text: "bear" }, { path: "game.json", line: 4, text: "bear" }]);
  });

  it("say which places can't be decided", () => {
    const { texts, doubts } = move(game, { "cave.scene": "rooms/cave.scene", "field.scene": "rooms/field.scene" });
    expect(texts["game.json"]).toBe(game["game.json"].replace('"start": "field"', '"start": "rooms/field"').replace('"room": "field"', '"room": "rooms/field"').replace('"room": "cave"', '"room": "rooms/cave"'));
    expect(texts["door.ts"]).toContain('world.go("rooms/cave")');
    expect(doubts).toEqual([{ path: "door.ts", line: 4, text: "cave" }, { path: "rooms/field.scene", line: 2, text: "cave" }]);
  });

  it("have names that count from the folder of their game", () => {
    const inside = { ...Object.fromEntries(Object.entries(game).map(([path, text]) => [`one/${path}`, text])), "bear.scene": "{}" };
    expect(move(inside, Object.fromEntries(Object.keys(game).map((path) => [`one/${path}`, `two/${path}`]))).texts).toEqual(inside);
    const { texts } = move(inside, { "one/bear.scene": "one/a/bear.scene" });
    expect(texts["one/field.scene"]).toContain('{ "scene": "a/bear", "x": 3 }');
    expect(move(inside, { "one/bear.scene": "b.scene" }).doubts.map(({ path, line }) => `${path} ${line}`)).toContain("one/field.scene 4");
  });

  it("can be read with a mistake in them", () => {
    expect(move({ "a.ts": 'import { b } from "./b";\nconst = ;\nthis.world.go(', "b.ts": "" }, { "b.ts": "c/b.ts" }).texts["a.ts"]).toContain('"./c/b"');
    expect(namesIn("a.scene", '{ "children": [ { "scene": "b" }, ', ["a.scene", "b.scene"])).toEqual([{ line: 1, target: "b.scene", sure: true }]);
  });
});

describe("the files of a project", () => {
  const original: Record<string, string> = { "rules.ts": "export const a = 1;", "fight.ts": 'import { a } from "./rules";', "animals/bear.scene": "{}", "field.scene": '{ "children": [{ "scene": "animals/bear" }] }', "lessons/one.jnote": "" };
  const start = async (kept = new Map<string, string>(), texts = original, given: string[] = []) => {
    const files = await Files.start({ paths: Object.keys(texts), given, load: async (path) => texts[path]!, store: { load: async (name) => kept.get(name), save: (name, text) => void (text === undefined ? kept.delete(name) : kept.set(name, text)) } });
    const heard: string[] = [];
    files.on("arranged", (moves) => heard.push(`arranged ${[...moves].map(([from, to]) => `${from}>${to}`).join()}`));
    files.on("change", (path) => heard.push(`change ${path}`));
    files.on("lock", (path) => heard.push(`lock ${path}`));
    return { files, kept, heard };
  };

  it("can be made, moved and deleted, and are the same at the next visit", async () => {
    const { files, kept, heard } = await start();
    files.make("battle/math.ts", 'import "../rules";');
    expect(await files.move("rules.ts", "battle/rules.ts")).toEqual({ changed: ["fight.ts", "battle/math.ts"], doubts: [] });
    files.remove("field.scene");
    files.makeFolder("later/");
    expect(heard).toEqual(["arranged ", "arranged rules.ts>battle/rules.ts", "change fight.ts", "change battle/math.ts", "arranged field.scene>undefined", "arranged "]);
    const same = async (one: Files) => [[...one.paths].sort(), one.folders, await one.open("fight.ts"), await one.open("battle/math.ts"), await one.open("battle/rules.ts")];
    const now = await same(files);
    expect(now).toEqual([["animals/bear.scene", "battle/math.ts", "battle/rules.ts", "fight.ts", "lessons/one.jnote"], ["animals/", "battle/", "later/", "lessons/"], 'import { a } from "./battle/rules";', 'import "./rules";', "export const a = 1;"]);
    expect(await same((await start(kept)).files)).toEqual(now);
  });

  it("go back one by one to a version that still works, and all together to the first one", async () => {
    const { files, kept } = await start();
    await files.move("rules.ts", "battle/rules.ts");
    for (const one of [files, (await start(kept)).files]) {
      await one.open("fight.ts");
      expect(one.isChanged("fight.ts")).toBe(false);
      one.write("fight.ts", "// mine");
      expect(one.isChanged("fight.ts")).toBe(true);
      one.reset("fight.ts");
      expect(one.textOf("fight.ts")).toBe('import { a } from "./battle/rules";');
    }
    files.make("new.ts", "1");
    files.remove("field.scene");
    files.write("battle/rules.ts", "export const a = 2;");
    expect(await files.differences()).toEqual({ changed: ["battle/rules.ts"], moved: ["battle/rules.ts"], made: ["new.ts"], deleted: ["field.scene"], folders: [] });
    await files.startAgain();
    expect(Object.fromEntries(await Promise.all(files.paths.map(async (path) => [path, await files.open(path)])))).toEqual(original);
    expect([...kept.keys()]).toEqual(["//list"]);
    files.make("new.ts");
    expect(files.all.at(-1)!.key).toBe("//2");
  });

  it("can be ready-made, which locks them until someone unlocks them", async () => {
    const given = ["fight.ts", "animals/bear.scene"], { files, kept, heard } = await start(undefined, original, given);
    await files.open("fight.ts");
    expect(() => files.write("fight.ts", "// mine")).toThrow("fight.ts is ready-made. Unlock it first.");
    expect(() => files.remove("animals/")).toThrow("animals/ has ready-made files in it. Unlock them first.");
    await expect(files.move("fight.ts", "other.ts")).rejects.toThrow("ready-made");
    expect([files.isLocked("rules.ts"), files.isLocked("animals/"), files.isLocked("lessons/"), files.isGiven("rules.ts")]).toEqual([false, true, false, false]);

    // What it names is still repaired, and that doesn't make it someone's own, also at the next visit.
    await files.move("rules.ts", "math.ts");
    expect(files.textOf("fight.ts")).toBe('import { a } from "./math";');
    expect((await start(kept, original, given)).files.isLocked("fight.ts")).toBe(true);

    files.unlock("fight.ts");
    files.write("fight.ts", "// mine");
    const again = (await start(kept, original, given)).files;
    expect([again.isLocked("fight.ts"), again.isGiven("fight.ts"), await again.open("fight.ts")]).toEqual([false, true, "// mine"]);
    heard.length = 0;
    files.reset("fight.ts");
    expect([files.textOf("fight.ts"), files.isLocked("fight.ts"), heard]).toEqual(['import { a } from "./math";', true, ["change fight.ts", "lock fight.ts"]]);
    files.unlock("fight.ts");
    await files.startAgain();
    expect([files.isLocked("fight.ts"), heard.at(-1)]).toEqual([true, "lock fight.ts"]);
  });

  it("stay open for someone who changed them before they were ready-made", async () => {
    const { files, kept } = await start();
    await files.open("fight.ts");
    files.write("fight.ts", "// mine");
    const later = (await start(kept, original, ["fight.ts", "rules.ts"])).files;
    expect([later.isLocked("fight.ts"), later.isLocked("rules.ts"), await later.open("fight.ts")]).toEqual([false, true, "// mine"]);
    await expect(start(undefined, original, ["nowhere.ts"])).rejects.toThrow("nowhere.ts can't be ready-made");
  });

  it("are found by what a lesson calls them, wherever they are", async () => {
    const { files, kept } = await start();
    await files.move("rules.ts", "a/rules.ts");
    await files.move("a/", "b/");
    await files.move("lessons/one.jnote", "one.jnote");
    for (const one of [files, (await start(kept)).files]) {
      expect(["rules.ts", "a/rules.ts", "../rules.ts", "b/rules.ts", "nope.ts"].map((path) => one.find(path, "one.jnote", { first: true }))).toEqual(["b/rules.ts", "b/rules.ts", "b/rules.ts", "b/rules.ts", undefined]);
    }
    files.make("rules.ts");
    expect([files.find("rules.ts", "one.jnote"), files.find("rules.ts", "one.jnote", { first: true })]).toEqual(["rules.ts", "b/rules.ts"]);
    files.remove("b/rules.ts");
    expect(files.find("rules.ts", "", { first: true })).toBe("rules.ts");
  });

  it("have names that work everywhere", async () => {
    const { files } = await start(), problem = (path: string, moving?: string) => files.problemWith(path, moving) ?? "";
    expect([problem("a.ts"), problem("x/y/a.ts"), problem("x/"), problem("Rules.ts", "rules.ts"), problem("animals/", "animals/")]).toEqual(["", "", "", "", ""]);
    expect(problem("Rules.ts")).toContain("already a file");
    expect(problem("Animals/")).toContain("already a folder");
    expect(problem("Animals/fox.scene")).toContain("other capital letters");
    for (const bad of ["a b.ts", "../a.ts", ".ts", "x//a.ts", "é.ts"]) expect(problem(bad), bad).not.toBe("");
    expect([problem("rules"), problem("")]).toEqual([expect.stringContaining("ending"), expect.stringContaining("name")]);
    expect(problem("animals/x/", "animals/")).toContain("inside itself");
    await expect(files.move("rules.ts", "fight.ts")).rejects.toThrow("already");
    expect(await files.open("rules.ts")).toBe("export const a = 1;");
  });

  it("keep a folder that has become empty, and say who uses a file", async () => {
    const { files } = await start();
    expect(await files.usesOf("animals/")).toEqual([{ path: "field.scene", line: 1, target: "animals/bear.scene", sure: true }]);
    files.remove("animals/bear.scene");
    expect(files.folders).toEqual(["animals/", "lessons/"]);
    files.remove("animals/");
    expect(files.folders).toEqual(["lessons/"]);
  });

  it("don't lose what someone made when the project gets a file with the same name", async () => {
    const { files, kept } = await start();
    files.make("extra.ts", "mine");
    const later = (await start(kept, { ...original, "extra.ts": "theirs" })).files;
    expect([await later.open("extra.ts"), await later.open("extra-2.ts")]).toEqual(["theirs", "mine"]);
    expect((await start(new Map([["//list", "{ broken"]]))).files.paths).toEqual(Object.keys(original));
  });
});
