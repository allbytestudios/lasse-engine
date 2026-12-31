import { Draw } from "@lasse-engine/wasm";
import { World, type NodeFile } from "@lasse-engine/world";
import { describe, expect, it } from "vitest";
import { addObject, addShape, shapesOf, thing, usesOfObject } from "./objects";
import { addSheet, emptyProject, type Project } from "./project";
import {
  addPicture, addThing, cameraOf, copyThing, drawingOrder, isRoom, matchingPlace, namesBesideThing, newRoom, picturesIn, picturesOfThing, removePicture, removeThing, renameThing, setCamera, setFront,
  setPicture, setThing, thingsIn,
} from "./rooms";
import { distanceToLine } from "./shapes";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
function project(): Project {
  let made = emptyProject();
  for (const name of ["floor", "table", "chest", "beams"]) made = addSheet(made, name, PNG, { feet: [0, 0] });
  for (const name of ["table", "chest"]) made = addObject(made, name, thing(name, { kind: "box", x: 0, y: -5, width: 20, height: 10 }));
  return addObject(made, "room", newRoom({ sheet: "floor", box: { left: -200, top: -300, right: 200, bottom: 0 } }));
}
const children = (of: Project) => of.files.scenes.room!.children!;
const names = (of: Project) => children(of).map(({ name }) => name);

describe("a room", () => {
  it("starts as large as its floor, with walls and a camera that shows it", () => {
    const room = project();
    expect([isRoom(room.files.scenes.room!), isRoom(room.files.scenes.table!)]).toEqual([true, false]);
    expect(cameraOf(room, "room")).toEqual({ x: 0, y: 0, zoom: 2, follow: false });
    expect(picturesIn(room, "room")).toEqual([{ x: 0, y: 150, scale: 1, sheet: "floor", cell: 0, mirrored: false, front: false }]);
    expect(shapesOf(room, "room").map(({ form }) => form)).toEqual([{ kind: "outline", corners: [[-200, -150], [200, -150], [200, 150], [-200, 150]] }]);
    expect(isRoom(newRoom())).toBe(true);
    // A large one is shown at its own size, and the camera goes along.
    const large = addObject(room, "yard", newRoom({ sheet: "floor", box: { left: 0, top: 0, right: 1200, bottom: 900 } }));
    expect(cameraOf(large, "yard")).toEqual({ x: 0, y: 0, zoom: 1, follow: true, limits: { left: -600, top: -450, right: 600, bottom: 450 } });
    const still = setCamera(large, "yard", { follow: false, limits: "none" });
    expect(children({ ...still, files: { ...still.files, scenes: { room: still.files.scenes.yard! } } })[0]).toEqual({ kind: "Camera", name: "camera", zoom: 1 });
  });

  it("has things that are placed, moved, named, copied and removed", () => {
    let room = addThing(addThing(addThing(project(), "room", "table", 10, 50), "room", "chest", 0, 20), "room", "table", 5, 5);
    expect(thingsIn(room, "room").map(({ name, path, x, y }) => [name, path, x, y])).toEqual([["table", "things/table", 10, 50], ["chest", "things/chest", 0, 20], ["table-2", "things/table-2", 5, 5]]);
    room = setThing(room, "room", 1, { x: 7.123, scale: 2 });
    expect(thingsIn(room, "room")[1]).toMatchObject({ x: 7.12, y: 20, scale: 2 });
    expect(namesBesideThing(room, "room", 1)).toEqual(["table", "table-2"]);
    room = copyThing(renameThing(room, "room", 1, "box"), "room", 1, 8);
    expect(thingsIn(room, "room").map(({ name, x, scale }) => [name, x, scale])).toEqual([["table", 10, 1], ["box", 7.12, 2], ["chest", 15.12, 2], ["table-2", 5, 1]]);
    expect(thingsIn(removeThing(room, "room", 1), "room").map(({ name }) => name)).toEqual(["table", "chest", "table-2"]);
    expect(usesOfObject(room, "chest")).toEqual(["room"]);
    expect(picturesOfThing(room, thingsIn(room, "room")[1]!)).toEqual([{ x: 7.12, y: 20, scale: 2, sheet: "chest", cell: 0, mirrored: false }]);
  });

  it("has pictures behind the things and in front of them", () => {
    let room = addPicture(addThing(project(), "room", "table", 0, 0), "room", "beams", 1, 2);
    expect(names(room)).toEqual(["camera", "floor", "beams", "walls", "things"]);
    room = setFront(room, "room", 1, true);
    expect(names(room)).toEqual(["camera", "floor", "walls", "things", "beams"]);
    expect(picturesIn(room, "room").map(({ sheet, front }) => [sheet, front])).toEqual([["floor", false], ["beams", true]]);
    expect(names(addShape(room, "room", "area", { kind: "circle", x: 0, y: 0, radius: 5 }))).toEqual(["camera", "floor", "walls", "things", "beams", "near"]);
    expect(names(setFront(room, "room", 1, false))).toEqual(["camera", "floor", "beams", "walls", "things"]);
    room = setPicture(room, "room", 1, { x: 9, scale: 0.5 });
    expect(picturesIn(room, "room")[1]).toMatchObject({ x: 9, y: 2, scale: 0.5 });
    expect(names(removePicture(room, "room", 1))).toEqual(["camera", "floor", "walls", "things"]);
    // Also in a room without a floor.
    const bare = addPicture(addObject(project(), "room", newRoom()), "room", "beams", 0, 0);
    expect(names(bare)).toEqual(["camera", "beams", "walls", "things"]);
  });

  it("is drawn in the same order as in the engine", async () => {
    let room = project();
    for (const [object, y] of [["table", 50], ["chest", 20], ["chest", 50], ["table", -5]] as const) room = addThing(room, "room", object, 0, y);
    room = setFront(addPicture(room, "room", "beams", 0, 0), "room", 1, true);
    const things = thingsIn(room, "room"), pictures = picturesIn(room, "room");
    const ours = drawingOrder(room, "room").map(({ kind, index }) => (kind === "thing" ? `${things[index]!.object} ${things[index]!.y}` : `${pictures[index]!.sheet} ${pictures[index]!.y}`));
    const world = await World.open({ project: room.files, start: "room" });
    const { rows, count } = world.drawing;
    const engine = Array.from({ length: count }, (_, i) => `${world.sheets[rows[i * Draw.size + Draw.sheet]!]} ${rows[i * Draw.size + Draw.y]}`);
    expect(ours).toEqual(engine);
    expect(ours).toEqual(["floor 150", "table -5", "chest 20", "table 50", "chest 50", "beams 0"]);
  });

  it("shows pictures among the things, turned, see-through and in backdrops as the engine does", async () => {
    const room = project(), root = room.files.scenes.room!;
    Object.assign(root.children!.find((child) => child.kind === "Camera")!, { x: 40, y: 10 });
    root.children!.unshift({ kind: "Backdrop", name: "sky", x: 3, pace: [0.5, 1], children: [{ kind: "Sprite", sheet: "beams", x: 7 }] });
    root.children!.find(({ name }) => name === "things")!.children = [
      { kind: "Sprite", name: "front", sheet: "beams", y: 60, turn: 90, scale: 2, alpha: 0.5, children: [{ kind: "Sprite", name: "shadow", sheet: "chest", x: 5, alpha: 0.5, stretch: [1, 3], tint: "#808080" }] },
      { scene: "table", x: 1, y: 60 }, { scene: "chest", x: 2, y: 20, turn: 45 }, { kind: "Sprite", name: "back", sheet: "beams", y: 5 },
    ];
    const things = thingsIn(room, "room"), pictures = picturesIn(room, "room"), round = (value: number) => Math.round(value * 100) / 100 + 0;
    const ours = drawingOrder(room, "room").flatMap(({ kind, index }) => (kind === "thing" ? picturesOfThing(room, things[index]!) : [pictures[index]!]))
      .map(({ sheet, x, y, scale, turn = 0, alpha = 1, stretch = [1, 1] }) => [sheet, x, y, scale * stretch[1], turn, alpha].map((value) => (typeof value === "number" ? round(value) : value)));
    const world = await World.open({ project: room.files, start: "room" }), { rows, count } = world.drawing;
    const engine = Array.from({ length: count }, (_, i) => {
      const at = (column: Draw) => rows[i * Draw.size + column]!;
      return [world.sheets[at(Draw.sheet)], ...[Draw.x, Draw.y, Draw.scaleY, Draw.turn, Draw.alpha].map((column) => round(at(column)))];
    });
    expect(ours).toEqual(engine);
    expect(ours[0]).toEqual(["beams", 30, 0, 1, 0, 1]);
    // Moving it keeps what the panel doesn't know.
    const moved = setPicture(room, "room", pictures.findIndex(({ stretch }) => stretch), { x: 0, y: 80 });
    expect(picturesIn(moved, "room").find(({ stretch }) => stretch)).toMatchObject({ x: expect.closeTo(0), y: expect.closeTo(80), turn: 90, tint: "#808080" });
  });

  it("puts a picture that is as large as the floor exactly on it", () => {
    const room = project();
    room.files.sheets.floor!.feet = [200, 300];
    room.files.sheets.beams!.feet = [200, 260];
    const sizeOf = (sheet: string) => (sheet === "table" ? { width: 48, height: 32 } : { width: 400, height: 300 });
    const floor = picturesIn(room, "room")[0]!, place = matchingPlace(room, "room", { x: 0, y: 0, scale: 1, sheet: "beams" }, sizeOf)!;
    // Their top left corners are at the same place.
    expect([place[0] - 200, place[1] - 260]).toEqual([floor.x - 200, floor.y - 300]);
    expect(matchingPlace(room, "room", { x: 0, y: 0, scale: 1, sheet: "table" }, sizeOf)).toBeUndefined();
    expect(matchingPlace(room, "room", { x: 0, y: 0, scale: 2, sheet: "beams" }, sizeOf)).toBeUndefined();
  });

  it("can also be one that someone wrote by hand", () => {
    const hand: NodeFile = { children: [{ kind: "Camera" }, { name: "corner", x: 100, scale: 2, children: [{ scene: "chest", x: 5 }] }] };
    const room = setThing(addObject(project(), "room", hand), "room", 0, { x: 120 });
    expect(thingsIn(room, "room")).toEqual([{ x: 120, y: 0, scale: 2, object: "chest", name: "chest", path: "corner/chest" }]);
    expect(children(room)[1]!.children).toEqual([{ scene: "chest", x: 10 }]);
    expect(cameraOf(setCamera(room, "room", { zoom: 3, x: 5 }), "room")).toEqual({ x: 5, y: 0, zoom: 3, follow: false });
    expect(names(addThing(room, "room", "table", 0, 0))).toEqual([undefined, "corner", "things"]);
  });

  it("knows how far a click is from a wall", () => {
    const wall = { kind: "outline", corners: [[0, 0], [10, 0], [10, 10], [0, 10]] } as const;
    expect([distanceToLine(wall, [5, 5]), distanceToLine(wall, [13, 14]), distanceToLine({ kind: "circle", x: 0, y: 0, radius: 5 }, [0, 7])]).toEqual([5, 5, 2]);
  });
});
