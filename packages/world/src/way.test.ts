import type { Point } from "@lasse-engine/core";
import { describe, expect, it } from "vitest";
import type { NodeFile } from "./files";
import { Area, Character, Solid } from "./nodes";
import { World } from "./world";

type Corners = [number, number][];
const RADIUS = 5;
const wall = (name: string, shape: NodeFile, more = {}): NodeFile => ({ kind: "Solid", name, children: [{ kind: "Shape", ...shape }], ...more });
const room = (x: number, y: number) => wall("room", { outline: [[-x, -y], [x, -y], [x, y], [-x, y]] });

async function open(children: NodeFile[], x = 0, y = 0, hero: NodeFile = {}) {
  const world = await World.open({
    project: { layers: ["walls", "people", "water"], sheets: {}, scenes: { start: { children: [...children, { kind: "Character", name: "hero", x, y, children: [{ kind: "Shape", circle: RADIUS }], ...hero }] } } },
    start: "start",
  });
  return { world, hero: world.root.find("hero", Character) };
}

/** Follows a way with real steps. Returns how far the character ever was from where it should be. */
function follow(hero: Character, path: readonly Point[]): number {
  let off = 0;
  for (const goal of path) {
    for (let left = Infinity; left > 1e-9;) {
      const { x, y } = hero.worldPosition;
      left = Math.hypot(goal.x - x, goal.y - y);
      if (left <= 1e-9) break;
      const part = Math.min(1, 2 / left), to = { x: x + (goal.x - x) * part, y: y + (goal.y - y) * part };
      hero.move(to.x - x, to.y - y);
      const now = hero.worldPosition, miss = Math.hypot(now.x - to.x, now.y - to.y);
      off = Math.max(off, miss);
      if (miss > 0.01) return off;
    }
  }
  return off;
}
const lengthOf = (from: Point, path: readonly Point[]) => path.reduce(({ at, sum }, to) => ({ at: to, sum: sum + Math.hypot(to.x - at.x, to.y - at.y) }), { at: from, sum: 0 }).sum;
const pathOf = (hero: Character, to: Point, near = 0) => {
  const way = hero.findWay(to, near);
  if (!way.found) throw new Error(`no way: ${way.why}`);
  return way.path;
};

describe("finding a way", () => {
  it("goes straight when nothing is in between", async () => {
    const { hero } = await open([room(100, 100)]);
    expect(hero.findWay({ x: 60, y: -33 })).toEqual({ found: true, path: [{ x: 60, y: -33 }] });
    expect(hero.findWay({ x: 0, y: 0 })).toEqual({ found: true, path: [] });
    expect(hero.worldPosition).toEqual({ x: 0, y: 0 });
  });

  it("goes around a box, hardly further than it has to, and isn't stopped on the way", async () => {
    const { hero } = await open([room(200, 200), wall("box", { box: [40, 80] })], -60, 0);
    const path = pathOf(hero, { x: 60, y: 0 });
    // Tight around both corners, with the feet's radius away from them.
    const shortest = 2 * (Math.sqrt(40 ** 2 + 40 ** 2 - RADIUS ** 2) + RADIUS * (Math.PI / 2 - Math.atan2(40, 40) - Math.acos(RADIUS / Math.hypot(40, 40)) + Math.PI / 2 - Math.PI / 4) ) + 40;
    expect(lengthOf(hero, path)).toBeGreaterThan(shortest * 0.97);
    expect(lengthOf(hero, path)).toBeLessThan(shortest * 1.08);
    expect(follow(hero, path)).toBeLessThan(0.001);
    expect(hero.worldPosition).toEqual({ x: expect.closeTo(60, 6), y: expect.closeTo(0, 6) });
  });

  it("walks along a wall that it touches", async () => {
    const { hero } = await open([room(100, 100), wall("post", { circle: 10 }, { x: 0, y: 95 })], -80, 95);
    const path = pathOf(hero, { x: 80, y: 95 });
    expect(follow(hero, path)).toBeLessThan(0.001);
  });

  it("goes through a gap that is wide enough, and not through one that is too narrow", async () => {
    const gap = (width: number) => [room(100, 100), wall("above", { outline: [[-5, -100], [5, -100], [5, -width / 2], [-5, -width / 2]] }), wall("below", { outline: [[-5, width / 2], [5, width / 2], [5, 100], [-5, 100]] })];
    const wide = await open(gap(2 * RADIUS + 0.5), -50, 0);
    expect(follow(wide.hero, pathOf(wide.hero, { x: 50, y: 30 }))).toBeLessThan(0.001);
    // From elsewhere the grid lies differently. Half a radius more than the feet is always enough.
    for (const y of [-31, -30.3, 17.9]) {
      const { hero } = await open(gap(2.5 * RADIUS + 0.01), -50, y);
      expect(follow(hero, pathOf(hero, { x: 50, y: 30 }))).toBeLessThan(0.001);
    }
    const narrow = await open(gap(2 * RADIUS - 0.1), -50, 0);
    const way = narrow.hero.findWay({ x: 50, y: 0 });
    expect(way).toMatchObject({ found: false, why: "closed" });
    if (!way.found) expect([way.nearest.x < 0, follow(narrow.hero, pathOf(narrow.hero, way.nearest)) < 0.001]).toEqual([true, true]);
  });

  it("keeps away from areas when it is asked to, and only then", async () => {
    const { world, hero } = await open([{ kind: "Area", name: "door", x: 50, children: [{ kind: "Shape", box: [20, 60] }] }]);
    const door = world.root.find("door", Area), to = { x: 100, y: 0 };
    let inside = false;
    door.on("enter", () => (inside = true));
    expect(hero.findWay(to)).toEqual({ found: true, path: [to] });
    const way = hero.findWay(to, 0, { avoid: [door] });
    if (!way.found) throw new Error(way.why);
    for (const corner of way.path) {
      const { x, y } = hero.worldPosition, far = Math.hypot(corner.x - x, corner.y - y);
      for (let gone = 0; gone < far; gone += 2) { hero.move(((corner.x - x) / far) * 2, ((corner.y - y) / far) * 2); world.update(1 / 60); }
    }
    expect([inside, Math.hypot(hero.x - 100, hero.y) < 5]).toEqual([false, true]);
    hero.x = hero.y = 0;
    expect(hero.findWay(to)).toEqual({ found: true, path: [to] });
  });

  it("isn't stopped by something far away, and doesn't say `closed` when it couldn't look everywhere", async () => {
    const far = wall("parked", { circle: 5 }, { x: 90_000, y: 90_000 }), post = wall("post", { box: [20, 100] }, { x: 50 });
    const open1 = await open([far, post]);
    expect(follow(open1.hero, pathOf(open1.hero, { x: 100, y: 0 }))).toBeLessThan(0.001);
    const closed = await open([far, room(100, 100)]), way = closed.hero.findWay({ x: 300, y: 0 });
    expect(way).toMatchObject({ found: false, why: "too large" });
  });

  it("says why there is no way", async () => {
    const { hero } = await open([room(100, 100), wall("post", { circle: 10 }, { x: 50, y: 0 }), wall("table", { circle: 3 }, { x: -50, y: 0 })]);
    const why = (to: Point) => { const way = hero.findWay(to); return way.found ? "found" : way.why; };
    expect(why({ x: 50, y: 0 })).toBe("occupied");
    expect(why({ x: 97, y: 0 })).toBe("occupied");
    expect(why({ x: 300, y: 0 })).toBe("closed");
    expect(why({ x: 1e6, y: 0 })).toBe("too large");
    hero.x = -48;
    expect(hero.findWay({ x: 0, y: 0 })).toEqual({ found: false, why: "stuck", nearest: { x: -48, y: 0 } });
    expect(() => hero.findWay({ x: NaN, y: 0 })).toThrow("can't look for a way");
    expect(() => hero.findWay({ x: 0, y: 0 }, -1)).toThrow("can't look for a way");
  });

  it("comes near something that is solid itself, and stops there", async () => {
    const { hero } = await open([room(100, 100), wall("chest", { box: [20, 10] }, { x: 50, y: 0 })], -50, 0);
    const path = pathOf(hero, { x: 50, y: 0 }, 20);
    expect(follow(hero, path)).toBeLessThan(0.001);
    const away = Math.hypot(hero.x - 50, hero.y);
    expect([away <= 20, away > 15]).toEqual([true, true]);
    expect(pathOf(hero, { x: 50, y: 0 }, 20)).toEqual([]);
  });

  it("only minds what stops this character, and what is switched on right now", async () => {
    const { hero, world } = await open([room(100, 100), wall("river", { outline: [[-5, -100], [5, -100], [5, 100], [-5, 100]] }, { layer: "water" }), wall("gate", { box: [4, 200] }, { x: 30, y: 0 })], -50, 0);
    const gate = world.root.find("gate", Solid), to = { x: 60, y: 0 };
    expect(hero.findWay(to).found).toBe(false);
    gate.active = false;
    world.update(1 / 60);
    expect(hero.findWay(to)).toEqual({ found: true, path: [to] });
    hero.blockedBy = ["walls", "water"];
    expect(hero.findWay(to).found).toBe(false);
    world.root.find("river").remove();
    expect(hero.findWay(to).found).toBe(true);
  });

  it("measures in the world, also for feet beside the middle of a character that is in something larger", async () => {
    const world = await World.open({ start: "start", project: { sheets: {}, scenes: { start: { children: [
      room(200, 200), wall("box", { box: [40, 80] }),
      { name: "large", x: 10, y: 20, scale: 2, children: [{ kind: "Character", name: "hero", x: -45, y: -10, children: [{ kind: "Shape", circle: 3, x: 2, y: 4 }] }] },
    ] } } } });
    const hero = world.root.find("large/hero", Character);
    expect(follow(hero, pathOf(hero, { x: 70, y: -5 }))).toBeLessThan(0.001);
    expect(hero.worldPosition).toEqual({ x: expect.closeTo(70, 6), y: expect.closeTo(-5, 6) });
  });
});

interface Line { a: Point; b: Point; around: number }
/** Whether something round has room at a place. */
const hasRoom = (lines: readonly Line[], x: number, y: number, radius: number) => lines.every(({ a, b, around }) => {
  const dx = b.x - a.x, dy = b.y - a.y, along = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - along * dx, y - a.y - along * dy) >= around + radius;
});

/** Another, much simpler search to compare with: tries every place on a finer grid with nothing but distances. Returns the length of the way, or undefined. */
function simpleSearch(lines: readonly Line[], from: Point, to: Point, radius: number, half: number): number | undefined {
  const step = RADIUS / 4, size = Math.ceil((half * 2) / step);
  // 0 when it isn't known yet, 1 for a place with room, 2 for one without.
  const known = new Uint8Array(size * size);
  const isOpen = (i: number) => (known[i] ||= hasRoom(lines, -half + (i % size) * step, -half + Math.floor(i / size) * step, radius) ? 1 : 2) === 1;
  const cellAt = ({ x, y }: Point) => Math.round((y + half) / step) * size + Math.round((x + half) / step);
  const goal = cellAt(to), lengths = new Uint32Array(size * size).fill(2 ** 32 - 1);
  lengths[cellAt(from)] = 0;
  if (!isOpen(goal) || !isOpen(cellAt(from))) return undefined;
  // Waves of equal length: 1 for a straight step and 1.4 for a slanted one, in tenths.
  const waves: number[][] = [[cellAt(from)]];
  for (let tenth = 0; tenth < waves.length; tenth++) for (const cell of waves[tenth] ?? []) {
    if (lengths[cell] !== tenth) continue;
    if (cell === goal) return (tenth / 10) * step;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const column = (cell % size) + dx, next = cell + dy * size + dx, length = tenth + (dx && dy ? 14 : 10);
      if (column < 0 || column >= size || next < 0 || next >= size * size || length >= lengths[next]! || !isOpen(next)) continue;
      lengths[next] = length;
      (waves[length] ??= []).push(next);
    }
  }
  return undefined;
}

describe("finding a way in random rooms", () => {
  it.each([1, 2, 3])("finds one whenever there is one, never a wrong one, and never a long one (%i)", async (part) => {
    let seed = part * 7919;
    const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647, between = (low: number, high: number) => low + chance() * (high - low);
    const count = { found: 0, closed: 0, occupied: 0 }, half = 100;
    for (let round = 0; round < 50; round++) {
      const lines: Line[] = [], children: NodeFile[] = [];
      const add = (corners: Corners) => corners.forEach(([x, y], i) => { const [bx, by] = corners[(i + 1) % corners.length]!; lines.push({ a: { x, y }, b: { x: bx, y: by }, around: 0 }); });
      const edge: Corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
      add(edge);
      children.push(wall("room", { outline: edge }));
      for (let i = 0; i < 14; i++) {
        const x = between(-90, 90), y = between(-90, 90);
        if (i % 3 === 0) {
          const radius = between(3, 20);
          lines.push({ a: { x, y }, b: { x, y }, around: radius });
          children.push(wall(`wall ${i}`, { circle: radius }, { x, y }));
        } else if (i % 3 === 1) {
          const width = between(30, 90), height = between(4, 12), reach = width / 2 - height / 2;
          lines.push({ a: { x: x - reach, y }, b: { x: x + reach, y }, around: height / 2 });
          children.push(wall(`wall ${i}`, { capsule: [width, height] }, { x, y }));
        } else {
          const corners = Array.from({ length: 4 }, (_, corner): [number, number] => {
            const angle = ((corner + chance() * 0.8) / 4) * Math.PI * 2, away = between(8, 45);
            return [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
          });
          add(corners);
          children.push(wall(`wall ${i}`, { outline: corners }));
        }
      }
      const free = () => {
        for (;;) {
          const x = between(-94, 94), y = between(-94, 94);
          if (hasRoom(lines, x, y, RADIUS + 0.01)) return { x, y };
        }
      };
      const from = free(), to = round % 10 === 0 ? { x: between(-99, 99), y: between(-99, 99) } : free();
      const { hero } = await open(children, from.x, from.y);
      const way = hero.findWay(to), context = `part ${part}, round ${round}`;
      if (way.found) {
        count.found++;
        expect(follow(hero, way.path), context).toBeLessThan(0.001);
        expect(Math.hypot(hero.x - to.x, hero.y - to.y), context).toBeLessThan(1e-6);
        // With feet that are a little smaller the simple search has to find a way too, and not a much shorter one.
        const simple = simpleSearch(lines, from, to, RADIUS * 0.7, half);
        expect(simple, context).toBeDefined();
        const roomy = simpleSearch(lines, from, to, RADIUS * 1.3, half);
        if (roomy !== undefined) expect(lengthOf(from, way.path), context).toBeLessThan(roomy * 1.02 + RADIUS);
      } else {
        count[way.why as "closed" | "occupied"]++;
        // With feet that are a little larger, the simple search must not find one either.
        expect(simpleSearch(lines, from, to, RADIUS * 1.3, half), context).toBeUndefined();
        expect(follow(hero, pathOf(hero, way.nearest)), context).toBeLessThan(0.001);
      }
    }
    expect([count.found > 10, count.closed > 0]).toEqual([true, true]);
  });
});
