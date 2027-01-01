import type { AnimationFile } from "@lasse-engine/world";
import { describe, expect, it } from "vitest";
import { countThatFits, guessFeet, guessGrid, isEmptyCell, shareFeet, type Pixels } from "./cut";
import { animationFor, guessSources, hasDirection } from "./directions";
import { readProject, writeProject } from "./file";
import { History } from "./history";
import {
  addDirections, addSheet, cutSheet, directions, emptyProject, freeName, framesOf, lengthOf, moveCues, moveFrame, playOrder, putAnimation, removeSheet, renameSet, renameSheet, setSeconds,
  renameAnimation, scenesWith, shareTiming, splitName, usesOfSheet, useSheet, type Project,
} from "./project";

/** A see-through picture with solid boxes in it: left, top, width, height. */
function picture(width: number, height: number, ...boxes: [number, number, number, number][]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [left, top, w, h] of boxes) for (let y = top; y < top + h; y++) for (let x = left; x < left + w; x++) data[(y * width + x) * 4 + 3] = 255;
  return { width, height, data };
}
const PNG = "data:image/png;base64,iVBORw0KGgo=";
const sheet = (columns: number, rows = 1) => addSheet(emptyProject(), "hero", PNG, { columns, rows });
const animated = (animation: Partial<AnimationFile>, project = sheet(4, 2)): Project => putAnimation(project, "hero", "walk", { sheet: "hero", ...animation });
const walk = ({ files }: Project) => files.animations!.hero!.walk!;

describe("the first guess for a picture", () => {
  it("counts frames with space between them", () => {
    const people = [0, 1, 2, 3, 4, 5].flatMap((i): [number, number, number, number][] => [[i * 40 + 12, 5, 16, 45], [i * 40 + 10, 61, 20, 50]]);
    expect(guessGrid(picture(240, 112, ...people))).toEqual({ columns: 6, rows: 2 });
  });

  it("counts a strip whose frames touch, from its shape", () => {
    expect(guessGrid(picture(264, 44, [0, 4, 264, 40]))).toEqual({ columns: 6, rows: 1 });
    expect(guessGrid(picture(44, 132, [0, 0, 40, 132]))).toEqual({ columns: 1, rows: 3 });
  });

  it("isn't misled by loose parts", () => {
    // A hat that floats above each of two people.
    expect(guessGrid(picture(80, 50, [10, 2, 20, 5], [10, 12, 20, 30], [50, 2, 20, 5], [50, 12, 20, 30]))).toEqual({ columns: 2, rows: 1 });
  });

  it("takes a floor, a table and an empty picture as one frame", () => {
    expect(guessGrid(picture(400, 200, [0, 0, 400, 200]))).toEqual({ columns: 1, rows: 1 });
    expect(guessGrid(picture(100, 70, [2, 0, 96, 42], [8, 30, 8, 38], [84, 30, 8, 38]))).toEqual({ columns: 1, rows: 1 });
    expect(guessGrid(picture(50, 50))).toEqual({ columns: 1, rows: 1 });
  });

  it("puts the feet at the lowest pixel of most frames", () => {
    const three = picture(120, 40, [10, 5, 20, 30], [50, 5, 20, 30], [90, 5, 20, 20]);
    expect(guessFeet(three, { columns: 3 })).toEqual([20, 35]);
    expect(guessFeet(picture(10, 10), {})).toEqual([5, 10]);
  });

  it("gives sheets with frames of the same size the same feet", () => {
    const cut = (height: number, y: number) => ({ frame: { width: 44, height }, feet: [22, y] as [number, number] });
    expect(shareFeet([cut(44, 41), cut(44, 43), cut(44, 44), cut(60, 50)]).map(({ feet }) => feet[1])).toEqual([43, 43, 43, 50]);
  });

  it("knows which frames are empty", () => {
    const two = picture(62, 20, [5, 5, 5, 5]);
    expect([0, 1].map((cell) => isEmptyCell(two, { columns: 2, gap: 2 }, cell))).toEqual([false, true]);
  });

  it("works out how many frames of a size fit", () => {
    expect([countThatFits(264, 44), countThatFits(100, 30), countThatFits(10, 30), countThatFits(68, 20, 2, 2)]).toEqual([6, 3, 1, 3]);
  });
});

describe("a project", () => {
  it("keeps the same frames when a sheet is cut into more columns", () => {
    const project = animated({ frames: [0, 5, { cell: 7, seconds: 1 }] });
    expect(walk(cutSheet(project, "hero", { columns: 6 })).frames).toEqual([0, 7, { cell: 9, seconds: 1 }]);
    expect(walk(cutSheet(project, "hero", { columns: 2 })).frames).toEqual([0, 3]);
    expect(walk(cutSheet(animated({ frames: [3, 3] }), "hero", { columns: 1 })).frames).toEqual([0]);
    expect(walk(cutSheet(project, "hero", { feet: [1, 2] })).frames).toEqual([0, 5, { cell: 7, seconds: 1 }]);
    // The project before the change stays as it was.
    expect(project.files.sheets.hero!.columns).toBe(4);
  });

  it("renames things everywhere, also in scenes", () => {
    const project = animated({});
    project.files.scenes.room = { children: [{ kind: "Sprite", sheet: "hero", cell: 5 }, { children: [{ kind: "AnimatedSprite", animations: "hero" }] }] };
    const renamed = renameSet(renameSheet(project, "hero", "person"), "hero", "people");
    expect(Object.keys(renamed.files.sheets)).toEqual(["person"]);
    expect(renamed.files.animations!.people!.walk!.sheet).toBe("person");
    expect(renamed.files.scenes.room).toEqual({ children: [{ kind: "Sprite", sheet: "person", cell: 5 }, { children: [{ kind: "AnimatedSprite", animations: "people" }] }] });
    expect(usesOfSheet(renamed, "person")).toEqual(["people, walk", "the scene room"]);
    expect(cutSheet(renamed, "person", { columns: 5 }).files.scenes.room!.children![0]!.cell).toBe(6);
  });

  it("does the same in the states of a node", () => {
    const project = animated({});
    project.files.scenes.room = { children: [{ kind: "Sprite", sheet: "other", states: [{ when: { met: true }, sheet: "hero", cell: 5 }] }, { kind: "AnimatedSprite", animations: "hero", play: "still", states: [{ play: "walk" }] }] };
    expect([usesOfSheet(project, "hero").includes("the scene room"), scenesWith(project, "hero", "walk")]).toEqual([true, ["room"]]);
    const [lamp, cat] = cutSheet(renameSheet(renameAnimation(project, "hero", "walk", "run"), "hero", "person"), "person", { columns: 5 }).files.scenes.room!.children!;
    expect([lamp!.states, cat!.states]).toEqual([[{ when: { met: true }, sheet: "person", cell: 6 }], [{ play: "run" }]]);
  });

  it("removes a picture with the last sheet that shows it", () => {
    const project = sheet(4);
    project.files.sheets.again = { image: "hero" };
    const once = removeSheet(project, "hero");
    expect(Object.keys(once.pictures)).toEqual(["hero"]);
    expect(removeSheet(once, "again").pictures).toEqual({});
  });

  it("finds free names", () => {
    expect([freeName("a", {}), freeName("a", { a: 1, "a-2": 1 })]).toEqual(["a", "a-3"]);
  });

  it("measures time, with frames that have their own", () => {
    expect(framesOf(animated({}), walk(animated({})))).toHaveLength(8);
    expect(lengthOf(sheet(4), { sheet: "hero", framesPerSecond: 4 })).toBeCloseTo(1);
    expect(lengthOf(sheet(4), { sheet: "hero", framesPerSecond: 4, repeat: "back-and-forth", frames: [0, { cell: 1, seconds: 1 }, 2] })).toBeCloseTo(2.5);
    expect([playOrder(4, "back-and-forth"), playOrder(2, "back-and-forth"), playOrder(1, "back-and-forth")]).toEqual([[0, 1, 2, 3, 2, 1], [0, 1], [0]]);
  });

  it("changes frames", () => {
    expect(setSeconds([3, 4], 1, 0.5)).toEqual([3, { cell: 4, seconds: 0.5 }]);
    expect(setSeconds([3, { cell: 4, seconds: 0.5 }], 1, undefined)).toEqual([3, 4]);
    expect(moveFrame([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    const other = addSheet(animated({ frames: [0, 7] }), "small", PNG, { columns: 2 });
    expect(walk(useSheet(other, "hero", "walk", "small"))).toEqual({ sheet: "small", frames: [0] });
  });

  it("keeps cues with their frames, and offsets", () => {
    const cues = [{ frame: 0, name: "a" }, { frame: 1, name: "b" }, { at: 0.1, name: "c" }];
    expect(moveCues({ sheet: "hero", cues }, (frame) => (frame === 0 ? undefined : frame - 1))).toEqual({ cues: [{ frame: 0, name: "b" }, { at: 0.1, name: "c" }] });
    expect(moveCues({ sheet: "hero" }, () => 0)).toEqual({});
    const other = addSheet(animated({ frames: [7, 0], cues }), "small", PNG, { columns: 2 });
    expect(walk(useSheet(other, "hero", "walk", "small"))).toEqual({ sheet: "small", frames: [0], cues: [{ frame: 0, name: "b" }, { at: 0.1, name: "c" }] });
    expect(setSeconds([{ cell: 4, offset: [1, 2] }], 0, 0.5)).toEqual([{ cell: 4, seconds: 0.5, offset: [1, 2] }]);
    expect(setSeconds([{ cell: 4, seconds: 0.5, offset: [1, 2] }], 0, undefined)).toEqual([{ cell: 4, offset: [1, 2] }]);
  });

  it("gives all directions the same timing", () => {
    expect([splitName("walk-downLeft"), splitName("run-fast")]).toEqual([{ base: "walk", direction: "downLeft" }, { base: "run-fast" }]);
    const row = (frames: AnimationFile["frames"], more = {}): AnimationFile => ({ sheet: "hero", frames, ...more });
    const all = addDirections(sheet(4, 2), "hero", "walk", {
      down: row([0, { cell: 1, seconds: 0.4 }], { framesPerSecond: 7 }), left: row([4, 5], { mirrored: true }), up: row([1, 2, 3]),
    });
    const { "walk-left": left, "walk-up": up } = shareTiming(all, "hero", "walk-down").files.animations!.hero!;
    expect(left).toEqual({ sheet: "hero", mirrored: true, framesPerSecond: 7, repeat: "loop", frames: [4, { cell: 5, seconds: 0.4 }] });
    expect(up!.frames).toEqual([1, 2, 3]);
  });
});

describe("eight directions", () => {
  const names = (project: Project, sheet: string) => {
    const { base, sources } = guessSources(project, sheet);
    const made = directions.map((direction) => [direction, animationFor(sources, direction, (from, row) => [row * 10 + from.length])] as const);
    return { base, made: Object.fromEntries(made.map(([direction, animation]) => [direction, animation && `${animation.sheet} ${animation.frames![0]}${animation.mirrored ? " mirrored" : ""}`])) };
  };

  it("come from rows: down, up and right", () => {
    expect(names(sheet(4, 3), "hero")).toEqual({ base: "walk", made: {
      down: "hero 4", up: "hero 14", right: "hero 24", downRight: "hero 24", upRight: "hero 24", left: "hero 24 mirrored", downLeft: "hero 24 mirrored", upLeft: "hero 24 mirrored",
    } });
  });

  it("come from the names of sheets, and are mirrored either way", () => {
    let project = emptyProject();
    for (const name of ["Down", "DownRight", "Right", "Up", "UpLeft", "IdleDown", "idle_up"]) project = addSheet(project, name, PNG, { columns: 6 });
    expect(names(project, "Right")).toEqual({ base: "walk", made: {
      down: "Down 4", downRight: "DownRight 9", right: "Right 5", upRight: "UpLeft 6 mirrored", up: "Up 2", downLeft: "DownRight 9 mirrored", left: "Right 5 mirrored", upLeft: "UpLeft 6",
    } });
    expect(names(project, "IdleDown")).toMatchObject({ base: "idle", made: { down: "IdleDown 8", up: "idle_up 7", left: undefined } });
  });

  it("are only read from whole words", () => {
    expect(["hero-down-right", "HeroDownright2", "UP", "cupboard", "Bright", "Group"].map(hasDirection)).toEqual([true, true, true, false, false, false]);
  });

  it("stay away when two of them only point at each other", () => {
    expect(animationFor({ left: { like: "right", mirrored: true }, right: { like: "left", mirrored: true } }, "left", () => [0])).toBeUndefined();
  });
});

describe("a project as a file", () => {
  it("comes back the same", async () => {
    const project = animated({ frames: [0, { cell: 1, seconds: 0.2 }] });
    expect(await readProject(writeProject(project))).toEqual(project);
  });

  it("says what is wrong", async () => {
    const wrong = (change: (file: any) => void) => {
      const file = JSON.parse(writeProject(animated({ frames: [0] })));
      change(file);
      return expect(readProject(JSON.stringify(file))).rejects;
    };
    await expect(readProject("hello")).rejects.toThrow("isn't JSON");
    await expect(readProject("null")).rejects.toThrow("isn't a project");
    await wrong((file) => (file.version = 2)).toThrow("version 2");
    await wrong((file) => (file.pictures.hero = "https://example.com/a.png")).toThrow("picture hero: expected a PNG");
    await wrong((file) => (file.pictures = {})).toThrow('sheet hero: its picture "hero" isn\'t in the file');
    await wrong((file) => (file.animations.hero.walk.frames = [8])).toThrow("animations hero, walk");
    await wrong((file) => (file.sheets.hero.columns = 0)).toThrow("sheet hero, columns");
    await wrong((file) => delete file.sheets).toThrow("sheets: expected { }");
  });
});

describe("undo", () => {
  it("goes back and forward, and forgets what was undone after a new edit", () => {
    const history = new History(1);
    history.edit(() => 2);
    history.edit(() => 3);
    history.undo();
    expect([history.now, history.canRedo]).toEqual([2, true]);
    history.redo();
    history.undo();
    history.edit(() => 9);
    expect([history.now, history.canRedo]).toEqual([9, false]);
    history.undo();
    history.undo();
    history.undo();
    expect([history.now, history.canUndo]).toEqual([1, false]);
  });

  it("takes a group as one step, and starts each edit in it from before the group", () => {
    const history = new History("a");
    history.edit((text) => `${text}b`, "typing");
    history.edit((text) => `${text}c`, "typing");
    expect(history.now).toBe("ac");
    history.endGroup();
    history.edit((text) => `${text}d`, "typing");
    expect(history.now).toBe("acd");
    history.undo();
    expect(history.now).toBe("ac");
    history.undo();
    expect(history.now).toBe("a");
  });
});
