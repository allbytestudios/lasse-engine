import { Emitter } from "@lasse-engine/core";
import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Area, Character, type Shape } from "./nodes";
import { Script, type Scripts } from "./script";
import { Walk } from "./walk";
import { World } from "./world";

const step = 1 / 60;
const layers = ["walls", "people", "ghosts", "attacks", "bodies"];
const box = (width: number, height: number): NodeFile => ({ kind: "Shape", box: [width, height] });
const circle = (radius: number): NodeFile => ({ kind: "Shape", circle: radius });
const capsule = (width: number, height: number): NodeFile => ({ kind: "Shape", capsule: [width, height] });
const area = (name: string, x: number, shape: NodeFile, more = {}): NodeFile => ({ kind: "Area", name, x, children: [shape], ...more });
const someone = (name: string, x: number, more: NodeFile[] = []): NodeFile => ({ kind: "Character", name, x, children: [circle(5), ...more] });
/** An area that is noticed, and one that notices it. */
const body = (name: string, x: number, shape: NodeFile, more = {}) => area(name, x, shape, { notices: [], layer: "bodies", ...more });
const attack = (name: string, x: number, shape: NodeFile, more = {}) => area(name, x, shape, { notices: ["bodies"], layer: "attacks", ...more });

async function open(children: NodeFile[], scripts: Scripts = {}, more: Partial<ProjectFile> = {}) {
  const world = await World.open({ project: { layers, sheets: {}, ...more, scenes: { ...more.scenes, start: { children } } }, start: "start", scripts });
  return { world, root: world.root, update: (times = 1) => { for (let i = 0; i < times; i++) world.update(step); } };
}

/** Writes down everything that an area says from now on. */
function listen(zone: Area, seen: string[] = []): string[] {
  zone.on("enter", ({ name }) => seen.push(`${zone.name}: enter ${name}`));
  zone.on("leave", ({ name }) => seen.push(`${zone.name}: leave ${name}`));
  zone.on("areaEnter", ({ name }) => seen.push(`${zone.name}: area enter ${name}`));
  zone.on("areaLeave", ({ name }) => seen.push(`${zone.name}: area leave ${name}`));
  return seen;
}

describe("an area that notices areas", () => {
  const fight = async (more = {}) => {
    const opened = await open([attack("sword", 0, box(20, 20), more), body("slime", 100, box(20, 20))]);
    const sword = opened.root.find("sword", Area), slime = opened.root.find("slime", Area);
    return { ...opened, sword, slime, seen: listen(sword, listen(slime)) };
  };

  it("says once that one came in and went out, and the other one doesn't notice", async () => {
    const { sword, slime, seen, update } = await fight();
    update();
    expect(seen).toEqual([]);
    sword.x = 85;
    update(3);
    expect([[...sword.areas], [...slime.areas], sword.visitors.size]).toEqual([[slime], [], 0]);
    sword.x = 0;
    update(3);
    expect(seen).toEqual(["sword: area enter slime", "sword: area leave slime"]);
    expect(sword.areas.size).toBe(0);
  });

  it("doesn't count touching edges", async () => {
    const { sword, seen, update } = await fight();
    sword.x = 80;
    update();
    expect(seen).toEqual([]);
    sword.x = 80.01;
    update();
    expect(seen).toEqual(["sword: area enter slime"]);
  });

  it("says that one left which is removed, moves to another layer or can't be noticed any more", async () => {
    for (const end of [
      ({ slime }: Awaited<ReturnType<typeof fight>>) => slime.remove(),
      ({ slime }: Awaited<ReturnType<typeof fight>>) => (slime.layer = "ghosts"),
      ({ sword }: Awaited<ReturnType<typeof fight>>) => (sword.notices = ["people"]),
      ({ sword }: Awaited<ReturnType<typeof fight>>) => (sword.active = false),
    ]) {
      const opened = await fight();
      opened.sword.x = 100;
      opened.update();
      end(opened);
      opened.update(2);
      expect(opened.seen).toEqual(["sword: area enter slime", "sword: area leave slime"]);
      expect(opened.sword.areas.size).toBe(0);
    }
  });

  it("notices one that is switched off itself, because that one only stopped noticing", async () => {
    const { sword, slime, seen, update } = await fight();
    slime.active = false;
    sword.x = 100;
    update();
    expect(seen).toEqual(["sword: area enter slime"]);
  });

  it("notices several layers, and one that is in several, once", async () => {
    const { root, update } = await open([
      attack("sword", 0, box(20, 20), { notices: ["bodies", "ghosts", "people"] }),
      body("slime", 5, box(20, 20)), body("ghost", 5, box(20, 20), { layer: ["ghosts", "bodies"] }), body("stone", 5, box(20, 20), { layer: "attacks" }), someone("hero", 5),
    ]);
    const sword = root.find("sword", Area);
    expect([...sword.areas, ...sword.visitors].map(({ name }) => name).sort()).toEqual(["ghost", "hero", "slime"]);
    root.find("ghost", Area).layer = "ghosts";
    const seen = listen(sword);
    update();
    expect(seen).toEqual([]);
  });

  it("says one enter for an area with several shapes", async () => {
    const { root } = await open([attack("sword", 0, box(20, 20)), { kind: "Area", name: "slime", x: 200, notices: [], layer: "bodies", children: [box(20, 20), { ...circle(8), x: 5 }] }]);
    const { world } = root, seen = listen(root.find("sword", Area));
    root.find("slime").x = 0;
    world.update(step);
    expect(seen).toEqual(["sword: area enter slime"]);
  });

  it("never notices itself, who carries it, or another area of the same character, but does notice someone else's", async () => {
    const own = [attack("sword", 0, box(40, 40), { notices: ["people", "bodies", "attacks"] }), { name: "hand", children: [body("hurt", 0, box(10, 10))] }];
    const { root } = await open([someone("hero", 0, own), someone("slime", 10, [body("hurt", 0, box(10, 10))])]);
    const sword = root.find("hero/sword", Area);
    expect([[...sword.visitors], [...sword.areas]]).toEqual([[root.find("slime")], [root.find("slime/hurt")]]);
    expect([sword.owner, root.find("hero/hand/hurt", Area).owner]).toEqual([root.find("hero"), root.find("hero")]);
  });
});

describe("the order of what areas say", () => {
  it("tells who left before who came in, whatever the order of the areas", async () => {
    for (const [from, to] of [[0, 40], [40, 0]] as const) {
      const { root, update } = await open([area("left", 0, box(40, 40)), area("right", 40, box(40, 40)), someone("hero", from)]);
      const seen = listen(root.find("left", Area), listen(root.find("right", Area)));
      const [first, second] = from === 0 ? ["left", "right"] : ["right", "left"];
      root.find("hero").x = to;
      update();
      expect(seen).toEqual([`${first}: leave hero`, `${second}: enter hero`]);
    }
  });

  it("knows who is there in the same update in which a script moved them", async () => {
    class Jump extends Script { override update() { this.node.x = 100; } }
    const { root, update } = await open([area("zone", 100, box(20, 20)), { ...someone("hero", 0), scripts: { Jump: {} } }], { Jump });
    const seen = listen(root.find("zone", Area));
    update();
    expect(seen).toEqual(["zone: enter hero"]);
  });
});

describe("who was there from the start", () => {
  it("is told apart from who walked in", async () => {
    const { root, update } = await open([area("zone", 0, box(40, 40)), someone("early", 0), someone("late", 100)]);
    const zone = root.find("zone", Area), early = root.find("early", Character), late = root.find("late", Character);
    expect([zone.visitors.has(early), zone.walkedIn(early), zone.walkedIn(late)]).toEqual([true, false, false]);
    late.x = 0;
    update();
    expect([zone.walkedIn(early), zone.walkedIn(late)]).toEqual([false, true]);
    early.x = 100;
    update();
    expect(zone.walkedIn(early)).toBe(false);
    early.x = 0;
    update();
    expect(zone.walkedIn(early)).toBe(true);
  });

  it("holds for someone who is made in an area, for an area that is made around someone, and for one that is switched on", async () => {
    const { world, root, update } = await open([area("zone", 0, box(40, 40)), area("late", 0, box(40, 40), { active: false }), someone("hero", 0)], {},
      { scenes: { slime: someone("slime", 0), trap: { kind: "Area", children: [box(40, 40)] } } });
    const slime = world.add("slime") as Character, trap = world.add("trap") as Area, hero = root.find("hero", Character);
    const zone = root.find("zone", Area), late = root.find("late", Area);
    update();
    late.active = true;
    update();
    expect([zone, trap, late].map((one) => [one.visitors.size, one.walkedIn(slime), one.walkedIn(hero)])).toEqual([[2, false, false], [2, false, false], [2, false, false]]);
  });
});

describe("an area while its listeners change things", () => {
  it("forgets nobody when a listener switches it off and on again", async () => {
    const { root, update } = await open([area("zone", 0, box(40, 40)), someone("first", 100), someone("second", 100)]);
    const zone = root.find("zone", Area), seen = listen(zone);
    zone.once("enter", () => (zone.active = false));
    root.find("first").x = root.find("second").x = 0;
    update();
    expect(seen).toEqual(["zone: enter first"]);
    zone.active = true;
    update(2);
    expect([...zone.visitors].map(({ name }) => name).sort()).toEqual(["first", "second"]);
    expect(seen).toEqual(["zone: enter first", "zone: enter second"]);
  });

  it("says one leave for each enter, whatever the listeners do", async () => {
    // Everything moves, disappears, comes back and is switched at random, and each pair has to go in and out by turns.
    let seed = 7;
    const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const { world, root, update } = await open([area("a", 0, box(60, 60), { notices: ["people", "bodies"] }), area("b", 40, circle(30), { notices: ["people", "bodies"] })], {},
      { scenes: { person: someone("person", 0), thing: { kind: "Area", notices: [], layer: "bodies", children: [capsule(30, 10)] },
        "new a": area("a", 0, box(60, 60), { notices: ["people", "bodies"] }), "new b": area("b", 40, circle(30), { notices: ["people", "bodies"] }) } });
    const inside = new Map<string, number>(), wrong: string[] = [], zones = ["a", "b"].map((name) => root.find(name, Area));
    const count = (zone: Area, who: { id: number; world: World }, by: number) => {
      const key = `${zone.name} ${numbers.get(who)}`, now = (inside.get(key) ?? 0) + by;
      if (now !== 0 && now !== 1) wrong.push(`${key}: ${now}`);
      inside.set(key, now);
      if (quiet) return;
      if (chance() < 0.1) zone.active = !zone.active;
      if (chance() < 0.1) things.splice(Math.floor(chance() * things.length), 1)[0]?.remove();
    };
    const numbers = new Map<object, number>(), things: (Character | Area)[] = [];
    let quiet = false, found = 0;
    for (const zone of zones) {
      zone.on("enter", (who) => count(zone, who, 1));
      zone.on("leave", (who) => count(zone, who, -1));
      zone.on("areaEnter", (who) => count(zone, who, 1));
      zone.on("areaLeave", (who) => count(zone, who, -1));
    }
    for (let i = 0; i < 5000; i++) {
      if (things.length < 8) {
        const made = world.add(chance() < 0.5 ? "person" : "thing") as Character | Area;
        numbers.set(made, numbers.size);
        things.push(made);
      }
      for (const thing of things) if (chance() < 0.3) thing.x = chance() * 200 - 80;
      for (const zone of zones) if (chance() < 0.1) zone.active = !zone.active;
      update();
      if (i % 10) continue;
      // One update in which nobody interferes. After it, the areas have to know exactly who is there, compared with areas made just now.
      quiet = true;
      update();
      for (const zone of zones) {
        const fresh = world.add(`new ${zone.name}`) as Area;
        update();
        if (zone.active) {
          const who = (one: Area) => [...one.visitors, ...one.areas].map((thing) => numbers.get(thing)).sort();
          expect(who(zone)).toEqual(who(fresh));
          found += fresh.visitors.size + fresh.areas.size;
        }
        fresh.remove();
      }
      quiet = false;
    }
    expect(wrong).toEqual([]);
    expect(found).toBeGreaterThan(500);
  });

  it("says that everyone left when the room changes, wherever the area is in the tree", async () => {
    for (const order of [0, 1]) {
      const children = [area("mud", 0, box(40, 40)), someone("hero", 0)];
      const { world, root, update } = await open(order ? children.reverse() : children, {}, { scenes: { other: { children: [] } } });
      const seen = listen(root.find("mud", Area));
      world.go("other");
      update(60);
      expect([world.room, seen]).toEqual(["other", ["mud: leave hero"]]);
    }
  });

  it("can be removed by the listener that hears someone leave because of it", async () => {
    const { root, update } = await open([area("mud", 0, box(40, 40)), someone("hero", 0), someone("slime", 0)]);
    const mud = root.find("mud", Area), seen = listen(mud);
    mud.on("leave", () => mud.remove());
    mud.remove();
    update(2);
    expect([seen.sort(), mud.removed, root.children.length]).toEqual([["mud: leave hero", "mud: leave slime"], true, 2]);
  });

  it("says that everyone left when the area itself is removed", async () => {
    const { root, update } = await open([area("mud", 0, box(40, 40), { notices: ["people", "bodies"] }), someone("hero", 0), body("cart", 0, box(10, 10))]);
    const mud = root.find("mud", Area), seen = listen(mud);
    mud.remove();
    update();
    expect(seen.sort()).toEqual(["mud: area leave cart", "mud: leave hero"]);
    expect([mud.visitors.size, mud.areas.size]).toEqual([0, 0]);
  });
});

describe("a capsule", () => {
  it("stops a character along its side and around its ends", async () => {
    for (const [size, far] of [[[60, 20], [35, 15]], [[20, 60], [15, 35]], [[20, 20], [15, 15]]] as const) {
      const { root } = await open([{ kind: "Solid", children: [capsule(size[0], size[1])] }, someone("hero", 0)]);
      const hero = root.find("hero", Character);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        [hero.x, hero.y] = [x * 100, y * 100];
        hero.move(-x * 90, -y * 90);
        expect([Math.abs(hero.x), Math.abs(hero.y)]).toEqual([expect.closeTo(x ? far[0] : 0, 3), expect.closeTo(y ? far[1] : 0, 3)]);
      }
    }
  });

  it("has round corners, unlike a box", async () => {
    const zone = async (shape: NodeFile) => (await open([area("zone", 0, shape)])).root.find("zone", Area);
    const corner = { x: 29, y: 9 };
    expect([(await zone(capsule(60, 20))).contains(corner), (await zone(box(60, 20))).contains(corner), (await zone(capsule(60, 20))).contains({ x: 29, y: 0 })]).toEqual([false, true, true]);
  });

  it("overlaps every other form exactly where they meet, in both directions, also when enlarged", async () => {
    // A capsule 60 wide and 20 high next to each form: the distance between their middles at which they touch.
    const forms: [string, NodeFile, number][] = [
      ["circle", circle(10), 40], ["box", box(20, 20), 40], ["capsule", capsule(60, 20), 60], ["standing capsule", capsule(20, 60), 40],
    ];
    for (const [name, form, reach] of forms) for (const scale of [1, 2.5]) for (const turned of [false, true]) {
      const [first, second] = turned ? [form, capsule(60, 20)] : [capsule(60, 20), form];
      const { root, update } = await open([{ name: "large", scale, children: [attack("one", 0, first), body("two", 500, second)] }]);
      const one = root.find("large/one", Area), two = root.find("large/two", Area);
      for (const side of [1, -1]) for (const [away, touching] of [[reach - 0.01, 1], [reach + 0.01, 0]] as const) {
        two.x = side * away;
        update();
        expect([name, scale, turned, side, away, one.areas.size]).toEqual([name, scale, turned, side, away, touching]);
      }
      two.x = 0;
      update();
      expect(one.areas.size).toBe(1);
    }
  });

  it("is noticed when it lies completely inside a large area, and the other way round", async () => {
    const { root } = await open([attack("large", 0, box(200, 200)), body("small", 20, capsule(20, 10)), attack("inner", 60, capsule(12, 6)), body("around", 60, box(100, 100))]);
    expect(root.find("large", Area).areas.size).toBe(2);
    expect([...root.find("inner", Area).areas].map(({ name }) => name)).toEqual(["around"]);
  });

  it("explains a size that can't be", async () => {
    await expect(open([area("zone", 0, capsule(0, 10))])).rejects.toThrow("needs a width and a height above 0");
    await expect(open([area("zone", 0, { kind: "Shape", capsule: [10, 10], circle: 5 })])).rejects.toThrow("a Shape needs one of circle, capsule, outline or box");
  });

  it("can become another form, and back", async () => {
    const { root, update } = await open([area("zone", 0, capsule(60, 20)), someone("hero", 30)]);
    const zone = root.find("zone", Area), shape = zone.children[0] as Shape;
    expect(zone.visitors.size).toBe(1);
    shape.setCircle(10);
    update();
    expect([zone.visitors.size, shape.round]).toEqual([0, true]);
    shape.setCapsule(60, 20);
    update();
    expect([zone.visitors.size, shape.round]).toEqual([1, false]);
    shape.setOutline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }]);
    update();
    expect(zone.visitors.size).toBe(0);
  });
});

describe("a character's feet", () => {
  it("have to be a circle, and a file with another form is refused", async () => {
    for (const feet of [capsule(10, 14), box(10, 10)]) {
      await expect(open([{ kind: "Character", name: "hero", children: [feet] }])).rejects.toThrow("a Character needs a Shape with a circle, for its feet");
    }
  });
});

describe("Walk while it is locked", () => {
  it("stands still and keeps looking the same way, and goes on when it is unlocked", async () => {
    const ways = ["up", "right", "down", "left"].flatMap((way) => [`walk-${way}`, `stand-${way}`]);
    const animations = { person: Object.fromEntries(ways.map((name) => [name, { sheet: "dot" }])) };
    const held = new Set(["right"]), keys = Object.assign(new Emitter(), { isDown: (key: string) => held.has(key) });
    const hero: NodeFile = { kind: "Character", name: "hero", scripts: { Walk: { speed: 60 } }, children: [circle(5), { kind: "AnimatedSprite", name: "body", animations: "person" }] };
    const world = await World.open({ project: { sheets: { dot: { image: "dot" } }, animations, scenes: { start: { children: [hero] } } }, start: "start", scripts: { Walk }, keys: keys as never });
    const node = world.root.find("hero", Character), walk = node.script(Walk);
    const update = (times: number) => { for (let i = 0; i < times; i++) world.update(step); };
    update(30);
    walk.locked = true;
    held.clear();
    held.add("left");
    update(30);
    expect([node.x, walk.facing, (node.find("body") as never as { animation: string }).animation]).toEqual([expect.closeTo(30, 3), "right", "stand-right"]);
    walk.locked = false;
    update(30);
    expect([node.x, walk.facing]).toEqual([expect.closeTo(0, 3), "left"]);
  });
});
