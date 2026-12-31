import { World, type NodeFile } from "@lasse-engine/world";
import { describe, expect, it } from "vitest";
import { readProject, writeProject } from "./file";
import {
  addObject, addShape, filledPart, guessBase, guessFeetCircle, guessReach, namesBeside, person, picturesOf, removeShape, renameArea, renameObject, setForm, setPurpose, setSize, setWalkingSpeed,
  shapesOf, thing, usesOfObject, visiblePart,
} from "./objects";
import { addSheet, emptyProject, putAnimation, renameAnimation, scenesWith, type Project } from "./project";
import { boundsOf, convert, crossesItself, distanceToLine, dragHandle, handlesOf, isInside, moveForm, removeCorner, type Form } from "./shapes";

const box: Form = { kind: "box", x: 0, y: -10, width: 100, height: 20 };
const circle: Form = { kind: "circle", x: 5, y: 5, radius: 10 };
const capsule: Form = { kind: "capsule", x: 0, y: 0, width: 60, height: 20 };
const triangle: Form = { kind: "outline", corners: [[0, 0], [10, 0], [0, 10]] };
const handle = (form: Form, index: number, adds?: boolean) => handlesOf(form).find((one) => one.index === index && one.adds === adds)!;

describe("a shape", () => {
  it("knows what is inside", () => {
    expect([[0, -10], [49, -1], [51, -10], [0, 1]].map(([x, y]) => isInside(box, [x!, y!]))).toEqual([true, true, false, false]);
    expect([[5, 14], [13, 13]].map(([x, y]) => isInside(circle, [x!, y!]))).toEqual([true, false]);
    expect([[2, 2], [8, 8], [-1, 2]].map(([x, y]) => isInside(triangle, [x!, y!]))).toEqual([true, false, false]);
  });

  it("is resized by its handles, and never turns inside out", () => {
    expect(dragHandle(box, handle(box, 4), [60, 5])).toEqual({ kind: "box", x: 5, y: -7.5, width: 110, height: 25 });
    expect(dragHandle(box, handle(box, 3), [60, 99])).toMatchObject({ width: 110, height: 20, y: -10 });
    expect(boundsOf(dragHandle(box, handle(box, 0), [999, 999]))).toEqual({ left: 49, top: -1, right: 50, bottom: 0 });
    expect(dragHandle(circle, handle(circle, 0), [5, 25])).toEqual({ ...circle, radius: 20 });
    expect(dragHandle(circle, handle(circle, 0), [5, 5])).toEqual({ ...circle, radius: 1 });
  });

  it("gets a corner where someone drags a line, and loses one", () => {
    expect(dragHandle(triangle, handle(triangle, 1), [20, 0])).toEqual({ kind: "outline", corners: [[0, 0], [20, 0], [0, 10]] });
    const four = dragHandle(triangle, handle(triangle, 2, true), [-5, 5]);
    expect(four).toEqual({ kind: "outline", corners: [[0, 0], [10, 0], [0, 10], [-5, 5]] });
    expect(removeCorner(four, 3)).toEqual(triangle);
    expect(removeCorner(triangle, 0)).toBe(triangle);
  });

  it("can be a capsule, lying or standing", () => {
    const standing: Form = { ...capsule, width: 20, height: 60 };
    expect([[29, 0], [29, 9], [15, 9], [0, 11]].map(([x, y]) => isInside(capsule, [x!, y!]))).toEqual([true, false, true, false]);
    expect([[0, 29], [9, 29], [9, 15], [11, 0]].map(([x, y]) => isInside(standing, [x!, y!]))).toEqual([true, false, true, false]);
    expect([distanceToLine(capsule, [0, 13]), distanceToLine(capsule, [35, 0]), distanceToLine(standing, [0, 28])]).toEqual([3, 5, 2]);
    expect(dragHandle(capsule, handle(capsule, 3), [50, 99])).toEqual({ ...capsule, x: 10, width: 80 });
    for (const form of [capsule, standing, { ...capsule, width: 20 }]) {
      const outline = convert(form, "outline");
      expect([boundsOf(outline), crossesItself(outline)]).toEqual([boundsOf(form), false]);
      expect(new Set((outline as Form & { kind: "outline" }).corners.map(String)).size).toBe((outline as Form & { kind: "outline" }).corners.length);
    }
    expect(convert(box, "capsule")).toEqual({ ...box, kind: "capsule" });
    expect(convert(capsule, "box")).toEqual({ ...capsule, kind: "box" });
    expect(convert(capsule, "circle")).toEqual({ kind: "circle", x: 0, y: 0, radius: 10 });
  });

  it("stays one form in the file when a capsule is moved or becomes something else, so the engine still opens it", async () => {
    const file: NodeFile = { children: [{ kind: "Area", name: "reach", x: 10, scale: 2, children: [{ kind: "Shape", capsule: [30, 10] }] }] };
    const project = addObject(emptyProject(), "table", file);
    expect(shapesOf(project, "table")[0]!.form).toEqual({ ...capsule, x: 10 });
    for (const form of [moveForm({ ...capsule, x: 10 }, 4, 6), circle, box, triangle, capsule]) {
      const changed = setForm(project, "table", 0, form);
      expect(shapesOf(changed, "table")[0]!.form).toEqual(form);
      const world = await World.open({ project: changed.files, start: "table" });
      expect(world.root.find("reach").children).toHaveLength(1);
    }
  });

  it("keeps its place in another form", () => {
    expect(convert(box, "outline")).toEqual({ kind: "outline", corners: [[-50, -20], [50, -20], [50, 0], [-50, 0]] });
    expect(convert(convert(box, "outline"), "box")).toEqual(box);
    expect(convert(box, "circle")).toEqual({ kind: "circle", x: 0, y: -10, radius: 10 });
    expect(boundsOf(convert(circle, "outline"))).toEqual(boundsOf(circle));
    expect(moveForm(triangle, 1, 2)).toEqual({ kind: "outline", corners: [[1, 2], [11, 2], [1, 12]] });
  });

  it("says when its lines cross", () => {
    expect([triangle, convert(box, "outline"), { kind: "outline", corners: [[0, 0], [10, 10], [10, 0], [0, 10]] } as Form].map(crossesItself)).toEqual([false, false, true]);
  });
});

const project = (scene: NodeFile): Project =>
  addObject(addSheet(emptyProject(), "table", "data:image/png;base64,iVBORw0KGgo=", { feet: [50, 65] }), "table", scene);
const scene = (of: Project) => of.files.scenes.table!;

describe("an object", () => {
  it("is a scene that the engine can use", async () => {
    const table = addShape(project(thing("table", box)), "table", "area", circle);
    expect(scene(table)).toEqual({ children: [
      { kind: "Sprite", name: "picture", sheet: "table" },
      { kind: "Solid", name: "solid", children: [{ kind: "Shape", y: -10, box: [100, 20] }] },
      { kind: "Area", name: "near", children: [{ kind: "Shape", x: 5, y: 5, circle: 10 }] },
    ] });
    expect(shapesOf(table, "table")).toEqual([{ purpose: "solid", name: "solid", form: box }, { purpose: "area", name: "near", form: circle }]);
    await World.open({ project: table.files, start: "table" });
    expect(await readProject(writeProject(table))).toEqual(table);
  });

  it("changes shapes where they are, also inside something that is moved and larger", () => {
    const odd = project({ x: 999, children: [{ kind: "Solid", x: 10, y: 20, scale: 2, children: [{ kind: "Shape", x: 1, scale: 0.5, box: [8, 4] }] }] });
    expect(shapesOf(odd, "table")[0]!.form).toEqual({ kind: "box", x: 12, y: 20, width: 8, height: 4 });
    const moved = setForm(odd, "table", 0, { kind: "box", x: 14, y: 20, width: 8, height: 4 });
    expect(scene(moved).children![0]!.children).toEqual([{ kind: "Shape", x: 2, box: [4, 2] }]);
    expect(setForm(odd, "table", 0, triangle).files.scenes.table!.children![0]!.children).toEqual([{ kind: "Shape", outline: [[-5, -10], [0, -10], [-5, -5]] }]);
  });

  it("turns a solid into an area and back, without leaving empty ones behind", () => {
    const table = project(thing("table", box));
    const area = setPurpose(table, "table", 0, "area");
    expect(shapesOf(area, "table")).toEqual([{ purpose: "area", name: "near", form: box }]);
    expect(scene(area).children!.map(({ kind }) => kind)).toEqual(["Sprite", "Area"]);
    expect(scene(setPurpose(area, "table", 0, "solid"))).toEqual(scene(table));
    expect(scene(removeShape(table, "table", 0)).children).toHaveLength(1);
    // An area with a script was made by someone, so it stays.
    const scripted = project({ children: [{ kind: "Area", scripts: { Talk: {} }, children: [{ kind: "Shape", circle: 5 }] }] });
    expect(scene(removeShape(scripted, "table", 0)).children).toHaveLength(1);
  });

  it("puts solids together, and gives each area its own name", () => {
    let table = project(thing("table", box));
    for (const purpose of ["solid", "area", "area"] as const) table = addShape(table, "table", purpose, circle);
    expect(shapesOf(table, "table").map(({ name }) => name)).toEqual(["solid", "solid", "near", "near-2"]);
    expect(namesBeside(table, "table", 2)).toEqual(["picture", "solid", "near-2"]);
    expect(shapesOf(renameArea(table, "table", 2, "reach"), "table")[2]!.name).toBe("reach");
  });

  it("keeps its name in the scenes that have it", () => {
    const room = addObject(project(thing("table", box)), "room", { children: [{ scene: "table", x: 4 }, { scene: "table", name: "second" }] });
    expect(usesOfObject(room, "table")).toEqual(["room"]);
    const renamed = renameObject(room, "table", "desk");
    expect(renamed.files.scenes.room!.children).toEqual([{ scene: "desk", x: 4, name: "table" }, { scene: "desk", name: "second" }]);
  });

  it("can be a person with feet", () => {
    let hero = addSheet(emptyProject(), "hero", "", { columns: 4 });
    hero = putAnimation(putAnimation(hero, "hero", "walk-up", { sheet: "hero", frames: [2] }), "hero", "walk-down", { sheet: "hero", frames: [{ cell: 1, seconds: 1 }], mirrored: true });
    hero = addObject(hero, "hero", person("hero", circle, 90));
    expect(shapesOf(hero, "hero")).toEqual([{ purpose: "feet", name: "Character", form: circle }]);
    expect(picturesOf(hero, "hero")).toEqual([{ x: 0, y: 0, scale: 1, sheet: "hero", cell: 1, mirrored: true }]);
    expect(setWalkingSpeed(hero, "hero", 50).files.scenes.hero!.scripts).toEqual({ Walk: { speed: 50 } });
    expect([scenesWith(hero, "hero"), scenesWith(hero, "hero", "walk-up")]).toEqual([["hero"], []]);
    const fire = addObject(hero, "fire", { kind: "AnimatedSprite", animations: "hero", play: "walk-up" });
    expect(renameAnimation(fire, "hero", "walk-up", "burn").files.scenes.fire!.play).toBe("burn");
  });

  it("grows with its shapes, and back", () => {
    const table = addShape(project(thing("table", box)), "table", "area", circle);
    const large = setSize(table, "table", 2.5);
    expect(picturesOf(large, "table")[0]!.scale).toBe(2.5);
    expect(shapesOf(large, "table").map(({ form }) => form)).toEqual([{ kind: "box", x: 0, y: -25, width: 250, height: 50 }, { kind: "circle", x: 12.5, y: 12.5, radius: 25 }]);
    expect(setSize(large, "table", 1)).toEqual(table);
    // Things that stand at a place inside it keep their place in the whole.
    const odd = project({ children: [{ kind: "Sprite", sheet: "table", x: 4, scale: 2 }, { kind: "Solid", x: 10, children: [{ kind: "Shape", circle: 3 }] }] });
    expect(scene(setSize(odd, "table", 4)).children).toEqual([{ kind: "Sprite", sheet: "table", x: 8, scale: 4 }, { kind: "Solid", x: 20, children: [{ kind: "Shape", circle: 6 }] }]);
  });

  it("starts with shapes that fit the picture", () => {
    const data = new Uint8ClampedArray(20 * 20 * 4);
    for (let y = 2; y < 17; y++) for (let x = 4; x < 16; x++) data[(y * 20 + x) * 4 + 3] = 255;
    const part = filledPart({ width: 20, height: 20, data }, { image: "", feet: [10, 17] }, 0);
    expect(part).toEqual({ left: -6, top: -15, right: 6, bottom: 0 });
    const one = { x: 1, y: 0, scale: 2, sheet: "", cell: 0, mirrored: true, cut: { image: "", feet: [8, 17] as [number, number] }, pixels: { width: 20, height: 20, data } };
    expect(visiblePart([one])).toEqual({ left: -15, top: -30, right: 9, bottom: 0 });
    expect(guessBase(part)).toEqual({ kind: "box", x: 0, y: -2.5, width: 12, height: 5 });
    expect(guessFeetCircle(part)).toEqual({ kind: "circle", x: 0, y: -3, radius: 3 });
    expect(boundsOf(guessReach([{ purpose: "solid", name: "", form: box }], part))).toEqual({ left: -70, top: -40, right: 70, bottom: 20 });
  });

  it("is checked when a file is opened", async () => {
    const wrong = (scene: unknown) => expect(readProject(writeProject(project(scene as NodeFile)))).rejects;
    await wrong({ children: [{ kind: "Solid", children: [{ kind: "Shape" }] }] }).toThrow("a Shape needs one of circle, capsule, outline or box");
    await wrong({ children: 5 }).toThrow("expected a list");
    await wrong([]).toThrow("expected { }");
    await readProject(writeProject(project({ scripts: { Unknown: { speed: 1 } } })));
  });
});
