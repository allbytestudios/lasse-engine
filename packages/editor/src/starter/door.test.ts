import { Emitter } from "@lasse-engine/core";
import { Character, Walk, World, type NodeFile } from "@lasse-engine/world";
import { describe, expect, it } from "vitest";
import { Door } from "./door";

const box = (left: number, top: number, right: number, bottom: number) => [[left, top], [right, top], [right, bottom], [left, bottom]];
const solid = (name: string, outline: number[][]): NodeFile => ({ kind: "Solid", name, children: [{ kind: "Shape", outline }] });
const area = (name: string, outline: number[][]): NodeFile => ({ kind: "Area", name, children: [{ kind: "Shape", outline }] });

describe("the door to start from", () => {
  const animations = { person: Object.fromEntries(["down", "up", "left", "right"].flatMap((way) => ["walk", "stand"].map((what) => [`${what}-${way}`, { sheet: "dot" }]))) };
  const player: NodeFile = { kind: "Character", scripts: { Walk: { speed: 100 } }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 5 }] };
  const door: NodeFile = { scripts: { Door: {} }, children: [{ kind: "Sprite", name: "picture", sheet: "dot" }, area("near", box(-20, 0, 20, 40)), area("entry", box(-10, 0, 10, 10))] };
  const leads = (to: string, at: string, x: number, more = {}): NodeFile => ({ scene: "door", name: "door", x, scripts: { Door: { to, at, distance: 30, ...more } } });
  /** Two rooms with a door in the wall at the top, so that the way back is the way he already walks. The player is only placed in the first. */
  async function twoRooms(more: Record<string, NodeFile> = {}) {
    const held = new Set<string>(), pressed = new Emitter<{ press: string }>();
    const keys = { isDown: (action: string) => held.has(action), on: pressed.on.bind(pressed) };
    const things = (...children: NodeFile[]): NodeFile => ({ name: "things", sorted: true, children });
    const world = await World.open({
      project: { sheets: { dot: { image: "dot" } }, animations, scenes: {
        player, door,
        house: { children: [{ kind: "Camera" }, solid("walls", box(-100, 0, 100, 100)), things(leads("yard", "things/door", 0), { scene: "player", name: "hero", x: 0, y: 40 })] },
        yard: { children: [{ kind: "Camera", follow: true, smooth: 5 }, solid("walls", box(-500, 0, 500, 600)), things(leads("house", "things/door", 50))] },
        ...more,
      } },
      start: "house", scripts: { Walk, Door }, keys: keys as never, screen: { width: 200, height: 100 },
    });
    return { world, held, pressed, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) world.update(1 / 60); } };
  }

  it("doesn't let him walk straight back while he holds the same key, but does after that", async () => {
    const { world, held, run } = await twoRooms();
    held.add("up");
    run(3);
    expect([world.room, world.player!.y]).toEqual(["yard", expect.closeTo(5, 1)]);
    // He let go, but he still stands in it. He has to step out first.
    held.clear();
    run(0.1);
    held.add("up");
    run(1);
    expect(world.room).toBe("yard");
    held.clear();
    held.add("down");
    run(0.3);
    held.clear();
    held.add("up");
    run(1);
    held.clear();
    run(0.5);
    expect(world.room).toBe("house");
    // The house has its own hero. There are never two.
    expect(world.root.find("things").children.filter((node) => node instanceof Character)).toHaveLength(1);
  });

  it("shows the picture of a door only while someone is near, if it has such an area", async () => {
    const { world, held, run } = await twoRooms();
    const picture = world.root.find("things/door/picture");
    run(0.1);
    expect(picture.visible).toBe(true);
    held.add("down");
    run(0.5);
    expect(picture.visible).toBe(false);
  });
});
