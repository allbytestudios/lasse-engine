import { Walk, World } from "@lasse-engine/world";
import { describe, expect, it } from "vitest";
import { arrivalAt, connect, door, doorsIn, exit, isDoor, redirect, roomsWithDoorTo, setWay, wayOf } from "./doors";
import { addObject, renameObject, shapesOf } from "./objects";
import { addSheet, emptyProject, putAnimation, directions, type Project } from "./project";
import { addThing, newRoom, renameThing, thingsIn } from "./rooms";
import { Door } from "./starter/door";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
/** Two rooms, each with a door that leads nowhere yet. The yard has a second one, for the shed. */
function project(): Project {
  let made = addSheet(emptyProject(), "gate", PNG, { feet: [20, 56] });
  made = addObject(made, "gate", door("gate", { left: -20, top: -56, right: 20, bottom: 0 }));
  made = addObject(made, "exit", exit());
  for (const room of ["house", "yard", "shed"]) made = addObject(made, room, newRoom());
  made = addThing(made, "house", "gate", 10, -150);
  made = addThing(made, "yard", "gate", 0, 0);
  return addThing(made, "yard", "exit", 100, 0);
}

describe("a door", () => {
  it("starts with an entry that sticks out of the wall, and leads nowhere", () => {
    const made = project();
    expect([isDoor(made, "gate"), isDoor(made, "house"), isDoor(made, "nothing")]).toEqual([true, false, false]);
    expect(shapesOf(made, "gate")).toEqual([{ purpose: "area", name: "entry", form: { kind: "box", x: 0, y: 0, width: 32, height: 14 } }]);
    expect(wayOf(made, "house", 0)).toEqual({ to: "", at: "", facing: "down", distance: 34 });
    expect(doorsIn(made, "yard").map(({ path }) => path)).toEqual(["things/gate", "things/exit"]);
  });

  it("leads to a free door in the other room, which then leads back", () => {
    let made = connect(project(), "house", 0, "yard");
    expect([wayOf(made, "house", 0), wayOf(made, "yard", 0)]).toMatchObject([{ to: "yard", at: "things/gate" }, { to: "house", at: "things/gate" }]);
    expect(wayOf(made, "yard", 1)!.to).toBe("");
    // The other door of the yard goes to a room without doors, and the first pair stays as it is.
    made = connect(made, "yard", 1, "shed");
    expect(wayOf(made, "yard", 1)).toMatchObject({ to: "shed", at: "" });
    expect(connect(made, "house", 0, "yard")).toEqual(made);
    expect(wayOf(connect(made, "house", 0, ""), "house", 0)).toMatchObject({ to: "", at: "" });
    expect([roomsWithDoorTo(made, "yard"), roomsWithDoorTo(made, "shed")]).toEqual([["house"], ["yard"]]);
  });

  it("still leads there after rooms and doors get other names", () => {
    let made = connect(project(), "house", 0, "yard");
    made = redirect(renameObject(made, "yard", "garden"), "yard", "garden", (path) => path);
    made = renameThing(made, "garden", 0, "front");
    made = redirect(made, "garden", "garden", (path) => (path === "things/gate" ? "things/front" : path));
    expect(wayOf(made, "house", 0)).toMatchObject({ to: "garden", at: "things/front" });
    expect(wayOf(made, "garden", 0)).toMatchObject({ to: "house", at: "things/gate" });
  });

  it("lets someone out where the editor shows it", async () => {
    let made = connect(project(), "house", 0, "yard");
    made = setWay(made, "yard", 0, { facing: "downLeft", distance: 50 });
    made = putAnimation({ ...made, files: { ...made.files, animations: { hero: {} } } }, "hero", "x", { sheet: "gate" });
    for (const direction of directions) for (const what of ["walk", "stand"]) made = putAnimation(made, "hero", `${what}-${direction}`, { sheet: "gate" });
    made = addObject(made, "hero", { kind: "Character", scripts: { Walk: {} }, children: [{ kind: "AnimatedSprite", name: "body", animations: "hero" }, { kind: "Shape", circle: 5 }] });
    made = addThing(made, "house", "hero", 10, -145);
    const world = await World.open({ project: made.files, start: "house", scripts: { Walk, Door } });
    const run = (updates: number) => { for (let i = 0; i < updates; i++) world.update(1 / 60); };
    run(60);
    expect(world.room).toBe("house"); // he started in the door, and has to step out first
    world.player!.y = -100;
    run(2);
    world.player!.y = -145;
    run(60);
    expect(world.room).toBe("yard");
    const shown = arrivalAt(thingsIn(made, "yard")[0]!, wayOf(made, "yard", 0)!);
    expect(world.player!.worldPosition).toEqual({ x: expect.closeTo(shown.x, 6), y: expect.closeTo(shown.y, 6) });
    expect(world.player!.script(Walk).facing).toBe("downLeft");
  });
});
