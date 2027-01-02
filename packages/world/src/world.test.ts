import { Emitter } from "@lasse-engine/core";
import { Draw } from "@lasse-engine/wasm";
import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { AnimatedSprite, Area, Camera, Character, Node, Shape, Solid, Sprite } from "./nodes";
import { Script, type Scripts } from "./script";
import { Walk } from "./walk";
import { World } from "./world";

const box = (left: number, top: number, right: number, bottom: number) => [[left, top], [right, top], [right, bottom], [left, bottom]];
const solid = (name: string, outline: number[][], more = {}): NodeFile => ({ kind: "Solid", name, children: [{ kind: "Shape", outline }], ...more });
const someone = (x: number, y: number, more = {}): NodeFile => ({ kind: "Character", name: "someone", x, y, children: [{ kind: "Shape", circle: 5 }], ...more });
const area = (name: string, outline: number[][], more = {}): NodeFile => ({ kind: "Area", name, children: [{ kind: "Shape", outline }], ...more });
const room = solid("room", box(0, 0, 100, 100));
const table = solid("table", box(40, 40, 60, 60));
const near = (x: number, y: number) => ({ x: expect.closeTo(x, 3), y: expect.closeTo(y, 3) });

async function open(children: NodeFile[], more: Partial<ProjectFile> = {}, scripts: Scripts = {}, keys?: never) {
  const world = await World.open({
    project: { sheets: { dot: { image: "dot" }, strip: { image: "strip", columns: 4 } }, ...more, scenes: { ...more.scenes, start: { children } } },
    start: "start", scripts, keys,
  });
  return { world, root: world.root, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) world.update(1 / 60); } };
}
/** The names of the sprites in drawing order, found by their x. */
const drawn = (world: World) => {
  const { rows, count } = world.drawing;
  return Array.from({ length: count }, (_, i) => Array.from(rows.subarray(i * Draw.size, (i + 1) * Draw.size)));
};

describe("a character", () => {
  const go = async (x: number, y: number, dx: number, dy: number, solids = [room]) => {
    const { root } = await open([...solids, someone(x, y)]);
    const node = root.find("someone", Character);
    const moved = node.move(dx, dy);
    expect(moved).toEqual(near(node.x - x, node.y - y));
    return { x: node.x, y: node.y };
  };

  it("moves freely where there is nothing", async () => {
    expect(await go(20, 20, 10, -5)).toEqual(near(30, 15));
    expect(await go(20, 20, 0, 0)).toEqual({ x: 20, y: 20 });
  });

  it("stops at a wall, and slides along it", async () => {
    expect(await go(90, 20, 30, 0)).toEqual(near(95, 20));
    expect(await go(90, 20, 20, 20)).toEqual(near(95, 40));
  });

  it("stops in a corner, and gets out again", async () => {
    expect(await go(90, 90, 50, 50)).toEqual(near(95, 95));
    expect(await go(95, 95, -10, -10)).toEqual(near(85, 85));
  });

  it("never passes through a wall, however fast", async () => {
    expect(await go(50, 20, 0, 5000, [room, table])).toEqual(near(50, 35));
    expect(await go(50, 20, 5000, -5000)).toEqual(near(95, 5));
  });

  it("is stopped by a wall that was added just now", async () => {
    const { root } = await open([someone(20, 20)]);
    const wall = new Solid(root, "wall");
    wall.x = 50;
    new Shape(wall, "form").setOutline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 99 }, { x: 0, y: 99 }]);
    root.find("someone", Character).move(100, 0);
    expect(root.find("someone").x).toBeCloseTo(45, 3);
  });

  it("walks around a round solid", async () => {
    const pillar: NodeFile = { kind: "Solid", x: 50, y: 50, children: [{ kind: "Shape", circle: 10 }] };
    expect(await go(20, 50, 100, 0, [pillar])).toEqual(near(35, 50));
    const around = await go(20, 49, 60, 0, [pillar]);
    expect(Math.hypot(around.x - 50, around.y - 50)).toBeCloseTo(15, 3);
  });

  it("moves in the world's distances, also inside something enlarged", async () => {
    const { root } = await open([{ name: "big", scale: 2, x: 10, children: [solid("wall", box(40, 0, 50, 50)), someone(10, 10)] }]);
    const node = root.find("big/someone", Character);
    expect(node.move(10, 0)).toEqual(near(10, 0));
    expect(node.x).toBeCloseTo(15);
    expect(node.worldPosition).toEqual(near(40, 20));
    node.move(500, 0);
    // The wall starts at 90 in the world, and the feet are twice as large too.
    expect(node.worldPosition.x).toBeCloseTo(80, 3);
  });

  it("is stopped only by its own layers, and only by what is active", async () => {
    const { root } = await open(
      [solid("water", box(40, 0, 50, 100), { layer: "water" }), solid("gate", box(70, 0, 80, 100)), someone(20, 50)],
      { layers: ["walls", "people", "water"] });
    const node = root.find("someone", Character);
    node.move(100, 0);
    expect(node.x).toBeCloseTo(65, 3);
    root.find("gate", Solid).active = false;
    node.blockedBy = ["walls", "water"];
    node.move(-100, 0);
    expect(node.x).toBeCloseTo(55, 3);
    expect(() => (node.blockedBy = ["lava"])).toThrow('there is no layer "lava"');
  });
});

describe("the tree", () => {
  it("moves, hides and removes everything in a node", async () => {
    const { world, root, run } = await open([{ name: "cart", x: 10, y: 20, scale: 2, children: [{ kind: "Sprite", name: "load", sheet: "dot", x: 3, y: 4 }] }]);
    expect(drawn(world)).toEqual([[0, 0, 16, 28, 2, 2, 0, 1, 0xffffff, 0]]);
    const cart = root.find("cart");
    cart.x = 0;
    root.find("cart/load", Sprite).flipped = true;
    run(1 / 60);
    expect(drawn(world)).toEqual([[0, 0, 6, 28, -2, 2, 0, 1, 0xffffff, 0]]);
    cart.visible = false;
    run(1 / 60);
    expect(drawn(world)).toEqual([]);
    const load = root.find("cart/load");
    cart.remove();
    expect([cart.removed, load.removed, root.children.length]).toEqual([true, true, 0]);
  });

  it("draws by how far down things stand, and keeps the order of the tree otherwise", async () => {
    const sprites = [[1, 50], [2, 10], [3, 50], [4, 30]].map(([x, y]): NodeFile => ({ kind: "Sprite", name: `s${x}`, sheet: "dot", x, y }));
    const order = (world: World) => drawn(world).map((row) => row[Draw.x]);
    const { world, root, run } = await open([{ kind: "Sprite", name: "floor", sheet: "dot", x: 0, y: 99 }, { name: "things", sorted: true, children: sprites }]);
    expect(order(world)).toEqual([0, 2, 4, 1, 3]);
    root.find("things/s2").y = 60;
    run(1 / 60);
    expect(order(world)).toEqual([0, 4, 1, 3, 2]);
    root.find("things").sorted = false;
    root.find("things").add(root.find("things/s4"), root.find("things/s1"));
    run(1 / 60);
    expect(order(world)).toEqual([0, 4, 1, 2, 3]);
  });

  it("refuses a node inside itself, and explains a name that isn't there", async () => {
    const { root } = await open([{ name: "a", children: [{ name: "b" }] }]);
    expect(() => root.find("a/b").add(root.find("a"))).toThrow(`"a" can't be inside itself`);
    expect(() => root.find("a/c")).toThrow(`"a" has no "c" in it. It has "b"`);
    expect(() => root.find("a", Area)).toThrow(`"a" is a Node, not a Area`);
  });

  it("keeps everything right while it grows and shrinks", async () => {
    const { root, run } = await open([room, someone(20, 20)]);
    const node = root.find("someone", Character);
    for (let round = 0; round < 5; round++) {
      const many = Array.from({ length: 300 }, (_, i) => {
        const made = new Solid(root, `pillar${i}`);
        made.x = 1000 + i;
        new Shape(made, "form").setOutline([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: i }]);
        return made;
      });
      run(1 / 60);
      expect(many.map(({ x }) => x)).toEqual(many.map((_, i) => 1000 + i));
      for (const made of many) made.remove();
    }
    node.move(500, 0);
    expect(node.x).toBeCloseTo(95, 3);
    // Rows of removed nodes are used again.
    expect(new Node(root, "last").id).toBeLessThan(700);
  });
});

describe("an area", () => {
  const visits = async (more = {}) => {
    const opened = await open([area("zone", box(40, 0, 60, 100), more), someone(20, 50)], { layers: ["walls", "people", "ghosts"] });
    const zone = opened.root.find("zone", Area);
    const seen: string[] = [];
    zone.on("enter", ({ name }) => seen.push(`enter ${name}`));
    zone.on("leave", ({ name }) => seen.push(`leave ${name}`));
    return { ...opened, zone, seen, node: opened.root.find("someone", Character) };
  };

  it("notices once who comes in and who goes out", async () => {
    const { node, run, seen, zone } = await visits();
    node.x = 34;
    run(0.1);
    expect(seen).toEqual([]);
    node.x = 36;
    run(0.1);
    node.x = 50;
    run(0.1);
    expect(seen).toEqual(["enter someone"]);
    expect([...zone.visitors]).toEqual([node]);
    node.x = 90;
    run(0.1);
    expect(seen).toEqual(["enter someone", "leave someone"]);
  });

  it("sees someone leave who is removed, and everyone when it is switched off", async () => {
    const first = await visits();
    first.node.x = 50;
    first.run(0.1);
    first.node.remove();
    first.run(0.1);
    expect(first.seen).toEqual(["enter someone", "leave someone"]);
    const second = await visits();
    second.node.x = 50;
    second.run(0.1);
    second.zone.active = false;
    second.run(0.1);
    expect(second.seen).toEqual(["enter someone", "leave someone"]);
  });

  it("notices only its layers", async () => {
    const { node, run, seen } = await visits({ notices: ["ghosts"] });
    node.x = 50;
    run(0.1);
    expect(seen).toEqual([]);
    node.layer = "ghosts";
    run(0.1);
    expect(seen).toEqual(["enter someone"]);
  });
});

describe("an animation", () => {
  const play = async (animation: object) => {
    const opened = await open([{ kind: "AnimatedSprite", name: "body", animations: "set", play: "move" }], { animations: { set: { move: { sheet: "strip", ...animation } } } });
    const cells = (steps: number) => Array.from({ length: steps }, () => {
      opened.world.update(0.25);
      return drawn(opened.world)[0]![Draw.cell];
    });
    return { ...opened, cells, body: opened.root.find("body", AnimatedSprite) };
  };

  it("repeats, goes back and forth, or plays once and says so", async () => {
    expect((await play({ framesPerSecond: 4 })).cells(6)).toEqual([1, 2, 3, 0, 1, 2]);
    expect((await play({ framesPerSecond: 4, repeat: "back-and-forth" })).cells(7)).toEqual([1, 2, 3, 2, 1, 0, 1]);
    const { body, cells } = await play({ framesPerSecond: 4, repeat: "once" });
    const ended: string[] = [];
    body.on("end", (name) => ended.push(name));
    expect(cells(6)).toEqual([1, 2, 3, 3, 3, 3]);
    expect([ended, body.playing]).toEqual([["move"], false]);
    body.play("move");
    expect(cells(1)).toEqual([1]);
  });

  it("can give a frame its own time, and play faster or mirrored", async () => {
    expect((await play({ framesPerSecond: 4, frames: [{ cell: 3, seconds: 0.75 }, 1] })).cells(5)).toEqual([3, 3, 1, 3, 3]);
    const { body, cells, world } = await play({ framesPerSecond: 4, mirrored: true });
    body.speed = 2;
    expect(cells(3)).toEqual([2, 0, 2]);
    expect(drawn(world)[0]![Draw.scaleX]).toBe(-1);
  });

  it("knows which frame it shows, and goes to one", async () => {
    const { body, cells, world } = await play({ framesPerSecond: 4, repeat: "back-and-forth" });
    cells(4);
    expect([body.frame, drawn(world)[0]![Draw.cell]]).toEqual([4, 2]);
    body.playing = false;
    body.frame = 5;
    expect([body.frame, cells(2)]).toEqual([5, [1, 1]]);
    body.frame = 99;
    expect(body.frame).toBe(5);
    body.playing = true;
    expect(cells(2)).toEqual([0, 1]);
  });

  it("shows each frame at its time at 60 updates a second, for an hour", async () => {
    const { world, body } = await play({ framesPerSecond: 6 });
    for (let i = 1; i <= 60 * 3600; i++) {
      world.update(1 / 60);
      const cell = drawn(world)[0]![Draw.cell];
      if (cell !== Math.floor(i / 10) % 4) expect([i, cell]).toEqual([i, Math.floor(i / 10) % 4]);
    }
    expect(body.playing).toBe(true);
  });
});

describe("scripts and scenes", () => {
  class Counter extends Script<Node, { counted: number }> {
    start = 0;
    label = "";
    count = 0;
    override ready() { this.count = this.start; }
    override update() { this.emit("counted", ++this.count); }
  }
  const scenes = { chest: { name: "chest", x: 1, scripts: { Counter: { start: 5, label: "chest" } }, children: [{ kind: "Sprite", name: "lid", sheet: "dot" }] } };

  it("uses one scene several times, each with its own place and settings", async () => {
    const { root, run } = await open([{ scene: "chest" }, { scene: "chest", name: "other", x: 9, scripts: { Counter: { start: 7 } } }], { scenes }, { Counter });
    run(2 / 60);
    const [one, two] = ["chest", "other"].map((name) => root.find(name));
    expect([one!.x, one!.script(Counter).count, two!.x, two!.script(Counter).count, two!.script(Counter).label]).toEqual([1, 7, 9, 9, "chest"]);
    expect(root.find("other/lid", Sprite).kind).toBe("Sprite");
  });

  it("adds a scene while the game runs, and stops its scripts when it is removed", async () => {
    const { world, run } = await open([], { scenes }, { Counter });
    const made = world.add("chest");
    const counts: number[] = [];
    made.script(Counter).on("counted", (count) => counts.push(count));
    run(2 / 60);
    made.remove();
    run(2 / 60);
    expect(counts).toEqual([6, 7]);
  });

  it("lets a script remove its own node or a later one", async () => {
    class Remover extends Script { override update() { this.node.parent!.find("chest").remove(); this.node.remove(); } }
    const { root, run } = await open([{ name: "remover", scripts: { Remover: {} } }, { scene: "chest" }], { scenes }, { Counter, Remover });
    run(2 / 60);
    expect(root.children).toEqual([]);
  });
});

describe("mistakes in a file", () => {
  const wrong = (children: NodeFile[], more: Partial<ProjectFile> = {}, scripts: Scripts = {}) => expect(open(children, more, scripts)).rejects;
  class Speedy extends Script { speed = 1; }

  it("says where they are and what was expected", async () => {
    await wrong([{ kind: "Sprit" }]).toThrow('start › Sprit: there is no kind "Sprit". There is "Node", "Sprite"');
    await wrong([{ name: "a", X: 3 }]).toThrow('start › a: "X" is not something it has');
    await wrong([{ name: "a", x: "3" }]).toThrow('start › a, x: expected a number, not "3"');
    await wrong([{ kind: "Sprite", sheet: "dott" }]).toThrow('start › Sprite, sheet: there is no sheet "dott"');
    await wrong([{ kind: "Sprite", sheet: "strip", cell: 4 }]).toThrow('sheet "strip" has 4 cells, so there is no cell 4');
    await wrong([{ kind: "Character", name: "me" }]).toThrow("start › me: a Character needs a Shape with a circle");
    await wrong([{ kind: "Shape", circle: 1 }]).toThrow("a Shape has to be in a Solid, a Character or an Area");
    await wrong([{ kind: "Solid", children: [{ kind: "Shape", circle: 1, box: [1, 1] }] }]).toThrow("a Shape needs one of circle, capsule, outline or box");
    await wrong([{ name: "a" }, { name: "a" }]).toThrow('start: two of its children are called "a"');
    await wrong([{ name: "a", scripts: { Speedy: { sped: 2 } } }], {}, { Speedy }).toThrow('start › a, Speedy: "sped" is not something it has. It has speed');
    await wrong([{ name: "a", scripts: { Speedy: { speed: "2" } } }], {}, { Speedy }).toThrow('start › a, Speedy, speed: expected something like 1, not "2"');
    await wrong([], { animations: { set: { go: { sheet: "strip", frames: [4] } } } }).toThrow('animations set, go: sheet "strip" has 4 cells, counted from 0, so there is no cell 4');
  });

  it("finds a scene that is inside itself", async () => {
    await wrong([{ scene: "a" }], { scenes: { a: { children: [{ scene: "b" }] }, b: { children: [{ scene: "a" }] } } })
      .toThrow("this scene is inside itself: start in a in b in a");
  });

  it("leaves nothing behind when a scene can't be added", async () => {
    const { world, root } = await open([], { scenes: { bad: { children: [{ name: "ok" }, { kind: "Sprit" }] } } });
    expect(() => world.add("bad")).toThrow('there is no kind "Sprit"');
    expect(root.children).toEqual([]);
  });
});

describe("Walk", () => {
  const directions = ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"];
  const set = Object.fromEntries(["walk", "stand"].flatMap((kind) => directions.map((direction) => [`${kind}-${direction}`, { sheet: "strip" }])));
  const walk = async (held: string[], seconds: number, more = {}) => {
    const keys = Object.assign(new Emitter(), { isDown: (key: string) => held.includes(key) });
    const { root, run } = await open([room, someone(20, 20, {
      scripts: { Walk: { speed: 60, ...more } }, children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "set" }],
    })], { animations: { set } }, { Walk }, keys as never);
    run(seconds);
    const node = root.find("someone", Character);
    return { node, run, held, state: () => [node.script(Walk).facing, node.find("body", AnimatedSprite).animation] };
  };

  it("covers its speed in a second, also diagonally", async () => {
    expect((await walk(["right"], 1)).node.x).toBeCloseTo(80, 3);
    const { node } = await walk(["right", "down"], 1);
    expect(Math.hypot(node.x - 20, node.y - 20)).toBeCloseTo(60, 3);
  });

  it("faces the way it walks, and keeps facing that way when it stops", async () => {
    const { state, held, run } = await walk(["left"], 0.1);
    expect(state()).toEqual(["left", "walk-left"]);
    held.length = 0;
    run(1 / 60);
    expect(state()).toEqual(["left", "stand-left"]);
  });

  it("runs while the key for it is held, with faster legs, if the game wants that", async () => {
    const { node, held, run } = await walk(["right", "run"], 0.5, { run: 1.5 });
    const legs = () => node.find("body", AnimatedSprite).speed;
    expect([Math.round(node.x), legs()]).toEqual([65, 1.5]);
    held.shift();
    run(1 / 60);
    expect(legs()).toBe(1);
    expect((await walk(["right", "run"], 1)).node.x).toBeCloseTo(80, 3);
  });

  it("stands still when a wall stops it, but turns to it", async () => {
    expect((await walk(["up"], 1)).state()).toEqual(["up", "stand-up"]);
  });
});

/** A trigger as a game would write it: whoever comes in goes to another room, and whoever arrives stands below it. */
class Exit extends Script {
  to = "";
  at = "";
  distance = 0;
  override ready() { this.node.find("entry", Area).on("enter", (who) => this.world.go(this.to, { at: this.at, who })); }
  override arrive(who: Character) {
    who.worldPosition = { x: this.node.worldPosition.x, y: this.node.worldPosition.y + this.distance };
    who.script(Walk).facing = "down";
  }
}

describe("rooms", () => {
  const animations = { person: Object.fromEntries(["down", "up", "left", "right"].flatMap((way) => ["walk", "stand"].map((what) => [`${what}-${way}`, { sheet: "dot" }]))) };
  const player: NodeFile = { kind: "Character", scripts: { Walk: { speed: 100 } }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 5 }] };
  const door: NodeFile = { scripts: { Exit: {} }, children: [{ kind: "Sprite", name: "picture", sheet: "dot" }, area("near", box(-20, 0, 20, 40)), area("entry", box(-10, 0, 10, 10))] };
  const leads = (to: string, at: string, x: number): NodeFile => ({ scene: "door", name: "door", x, scripts: { Exit: { to, at, distance: 30 } } });
  /** Two rooms with a door in the wall at the top, so that the way back is the way he already walks. The player is only placed in the first. */
  async function twoRooms(more: Record<string, NodeFile> = {}) {
    const held = new Set<string>(), pressed = new Emitter<{ press: string }>();
    const keys = { isDown: (action: string) => held.has(action), on: pressed.on.bind(pressed) };
    const things = (...children: NodeFile[]): NodeFile => ({ name: "things", sorted: true, children });
    const world = await World.open({
      project: { sheets: { dot: { image: "dot" } }, animations, scenes: {
        player, door,
        house: { children: [{ kind: "Camera" }, solid("walls", box(-100, 0, 100, 100)), things(leads("yard", "things/door", 0), { scene: "player", name: "hero", x: 0, y: 40 })] },
        yard: { children: [{ kind: "Camera", follow: true, smooth: 5, limits: [-500, 0, 500, 600] }, solid("walls", box(-500, 0, 500, 600)), things(leads("house", "things/door", 50))] },
        ...more,
      } },
      start: "house", scripts: { Walk, Exit }, keys: keys as never, screen: { width: 200, height: 100 },
    });
    return { world, held, pressed, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) world.update(1 / 60); } };
  }

  it("brings the player through a door, to the front of the other one", async () => {
    const { world, held, run } = await twoRooms();
    const visited: string[] = [];
    world.on("room", (name) => visited.push(name));
    const before = world.root.find("things/hero");
    held.add("up");
    run(0.4);
    expect(world.fade).toBeGreaterThan(0);
    held.clear();
    run(1);
    expect([visited, world.room, world.fade]).toEqual([["yard"], "yard", 0]);
    const hero = world.root.find("things/hero", Character);
    expect([hero === world.player, before.removed, hero.worldPosition, hero.script(Walk).facing]).toEqual([true, true, near(50, 30), "down"]);
    // Nothing of the first room is left: walking there would need its walls.
    held.add("down");
    run(3);
    expect(hero.y).toBeCloseTo(330, 0);
  });

  it("stands still while the screen goes dark, for keys too", async () => {
    const { world, held, pressed, run } = await twoRooms();
    let presses = 0;
    world.keys.on("press", () => presses++);
    pressed.emit("press", "use");
    run(1 / 60);
    const { y } = world.player!;
    world.go("yard");
    held.add("down");
    pressed.emit("press", "use");
    run(0.2);
    expect([world.player!.y, presses, world.room]).toEqual([y, 1, "house"]);
    world.go("house"); // too late, he is already leaving
    run(0.1);
    expect(world.room).toBe("yard");
  });

  it("remembers what a script keeps, with a name of its own", async () => {
    const { world, run } = await twoRooms();
    const key = world.root.find("things/door").script(Exit).key;
    expect(key).toBe("house/things/door");
    world.memory.set(key, "open");
    world.go("yard");
    run(1);
    expect([world.memory.get(key), world.root.find("things/door").script(Exit).key]).toEqual(["open", "yard/things/door"]);
  });

  it("stays in the old room when the new one has a mistake", async () => {
    const { world, run } = await twoRooms({ broken: { children: [{ name: "fine" }, { kind: "Sprite" }] } });
    run(0.1);
    const { count } = world.drawing;
    expect(() => world.go("cellar")).toThrow('there is no scene "cellar"');
    world.go("broken");
    expect(() => run(1)).toThrow("a Sprite needs a sheet");
    run(1);
    expect([world.room, world.fade, world.drawing.count]).toEqual(["house", 0, count]);
    world.go("yard", { at: "things/gate", who: world.player! });
    expect(() => run(1)).toThrow('It has "door"');
    expect(world.room).toBe("house");
  });

  it("changes rooms a thousand times without growing", async () => {
    const { world, run } = await twoRooms();
    const go = () => {
      world.go(world.room === "house" ? "yard" : "house", { at: "things/door", who: world.player! });
      run(0.3);
    };
    for (let i = 0; i < 4; i++) go();
    const ids = () => new Set([...(function* all(node: Node): Iterable<number> { yield node.id; for (const child of node.children) yield* all(child); })(world.root)]);
    const highest = Math.max(...ids());
    for (let i = 0; i < 1000; i++) go();
    expect(world.room).toBe("house");
    expect(Math.max(...ids())).toBeLessThanOrEqual(highest + 20);
  });

  it("has a camera that follows calmly and stops at the edges", async () => {
    const { world, held, run } = await twoRooms();
    expect(world.camera!.center).toEqual({ x: 0, y: 0 }); // this one stays where it is
    world.go("yard", { at: "things/door", who: world.player! });
    run(0.3);
    // It is there at once, and shows nothing above the wall: half of the screen is 50 high.
    expect(world.camera!.center).toEqual(near(50, 50));
    held.add("right");
    run(1);
    const behind = world.player!.x - world.camera!.center.x;
    expect(behind).toBeGreaterThan(10);
    expect(behind).toBeLessThan(22); // 100 in a second, divided by 5
    run(6);
    expect(world.camera!.center).toEqual(near(400, 50));
    held.clear();
    run(3);
    expect(world.camera!.center).toEqual(near(400, 50));
  });

  it("keeps a room that is smaller than the screen in the middle", async () => {
    const { root } = await open([{ kind: "Camera", name: "camera", zoom: 2, x: 30 }]);
    const camera = root.find("camera", Camera);
    camera.limits = { left: 0, top: 0, right: 60, bottom: 400 };
    camera.look(0, undefined, { width: 200, height: 100 });
    expect(camera.center).toEqual({ x: 30, y: 25 });
    await expect(open([{ kind: "Camera", limits: [0, 0, -5, 5] }])).rejects.toThrow("expected [left, top, right, bottom]");
  });
});

describe("the time of the game", () => {
  class Waits extends Script {
    calls: string[] = [];
    override ready() {
      this.after(0.5, () => this.calls.push("once"));
      this.every(0.2, () => this.calls.push("again"));
    }
  }
  const waiting: NodeFile = { kind: "Node", name: "waiting", scripts: { Waits: {} } };

  it("calls a script after a while, and stops with its node", async () => {
    const { world, root, run } = await open([waiting], {}, { Waits });
    const node = root.find("waiting"), { calls } = node.script(Waits);
    run(0.5);
    expect([calls, world.steps, world.time]).toEqual([["again", "again", "once"], 30, expect.closeTo(0.5, 9)]);
    node.remove();
    run(1);
    expect(calls).toHaveLength(3);
  });

  it("stands still while the room changes, and its timers go with the room", async () => {
    const { world, root, run } = await open([waiting], { scenes: { other: {} } }, { Waits });
    const { calls } = root.find("waiting").script(Waits);
    run(0.1);
    world.go("other");
    run(0.2);
    expect([world.room, calls, world.time]).toEqual(["start", [], expect.closeTo(0.1, 9)]);
    run(2);
    expect([world.room, calls]).toEqual(["other", []]);
  });

  it("gives a key that is pressed to the next step", async () => {
    const keys = new Emitter<{ press: string }>(), heard: number[] = [];
    const { world, run } = await open([], {}, {}, Object.assign(keys, { isDown: () => false }) as never);
    world.keys.on("press", () => heard.push(world.steps));
    run(0.05);
    keys.emit("press", "use");
    expect(heard).toEqual([]);
    run(0.05);
    expect(heard).toEqual([4]);
  });

  it("gives the same game for the same seed", async () => {
    class Wanders extends Script { override update() { this.node.x += this.world.random.between(-1, 1); } }
    const end = async (seed?: string) => {
      const world = await World.open({ project: { sheets: {}, scenes: { start: { children: [{ kind: "Node", name: "a", scripts: { Wanders: {} } }] } } }, start: "start", scripts: { Wanders }, ...(seed !== undefined && { seed }) });
      for (let i = 0; i < 100; i++) world.update(1 / 60);
      return [world.root.find("a").x, world.random.seed] as const;
    };
    const [once, again, other, any] = await Promise.all([end("a"), end("a"), end("b"), end()]);
    expect(once).toEqual(again);
    expect(other[0]).not.toBe(once[0]);
    expect((await end(String(any[1])))[0]).toBe(any[0]); // a game without a seed can be repeated too
  });
});
