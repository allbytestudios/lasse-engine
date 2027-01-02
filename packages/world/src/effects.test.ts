import { expect, it } from "vitest";
import { Draw } from "@lasse-engine/wasm";
import { Play, readRecording, Sprite, World, type EffectFile, type NodeFile, type ProjectFile } from ".";

const project = (effects?: Record<string, EffectFile>, ...children: NodeFile[]): ProjectFile => ({ sheets: { plant: { image: "plant" } }, ...(effects && { effects }), scenes: { start: { children } } });
const plant = (name: string, effects?: string[]): NodeFile => ({ kind: "Sprite", name, sheet: "plant", ...(effects && { effects }) }), breeze: EffectFile = { kind: "sway", strength: 0.1 };

it("gives pictures their effects, and a script can change them", async () => {
  const { world } = await Play.start({ project: project({ breeze, storm: { kind: "sway", strength: [0.1, 0.5], clock: "always" } }, plant("a", ["breeze"]), plant("b"), plant("c", ["breeze"])), start: "start" }), b = world.root.find("b", Sprite);
  const sets = () => { const { rows, count } = world.drawing; return Array.from({ length: count }, (_, i) => world.effectSets[rows[i * Draw.size + Draw.effect]!]); };
  expect(sets()).toEqual([["breeze"], [], ["breeze"]]);
  b.effects = ["storm", "breeze"];
  world.update(1 / 60);
  expect([sets()[1], b.effects, world.effects.breeze]).toEqual([["storm", "breeze"], ["storm", "breeze"], { kind: "sway", strength: [0.1, 0.1], interval: 3.5, speed: 0.4, push: 0, travel: 0, always: false }]);
  expect(() => (b.effects = ["rain"])).toThrow('there is no effect "rain". There is "breeze", "storm"');
});

it("says what is wrong with an effect", async () => {
  const wrong = (file: object, ...nodes: NodeFile[]) => expect(Play.start({ project: project({ breeze: file as EffectFile }, ...nodes), start: "start" })).rejects;
  await wrong({ kind: "swing" }).toThrow('effect breeze: there is no kind "swing"');
  await wrong({ kind: "sway", force: 1 }).toThrow('"force"');
  await wrong({ kind: "sway", strength: [0.5, 0.1] }).toThrow("the least and the most");
  await wrong({ kind: "sway", interval: 0 }).toThrow("from 0.05 to 600");
  await wrong(breeze, plant("a", ["rain"])).toThrow('"rain"');
});

it("reads gusts and pictures that drift", async () => {
  const start = (effects: Record<string, unknown>, ...names: string[]) => Play.start({ project: project(effects as Record<string, EffectFile>, plant("a", names)), start: "start" });
  const { world } = await start({ wind: { kind: "gusts", color: "#ff8000", only: "#00ff00" }, clouds: { kind: "drift", darkImage: "clouds", speed: [10, 0], clock: "always" } }, "wind", "clouds");
  expect(world.effects.wind).toEqual({ kind: "gusts", light: 0.25, dark: 0.2, width: 80, every: 500, speed: 120, angle: 0, rough: 0.5, patchy: 0.5, color: [1, 128 / 255, 0], only: [0, 1, 0], always: false });
  expect(world.effects.clouds).toEqual({ kind: "drift", darkImage: "clouds", light: 0.2, dark: 0.2, speed: [10, 0], always: true });
  await expect(start({ wind: { kind: "gusts", width: 100, every: 150 } })).rejects.toThrow("at least twice the width, which is 200, not 150");
  const grass = await start({ wind: { kind: "gusts", light: 0, blades: { strength: 2 } } }, "wind");
  expect(grass.world.effects.wind).toMatchObject({ light: 0, blades: { strength: 2, size: [3, 12], threshold: 0.75, soft: 0.1, grain: 0, speed: 0 } });
  await expect(start({ wind: { kind: "gusts", blades: { threshold: 2 } } })).rejects.toThrow("effect wind, blades, threshold: it has to be from 0 to 1, not 2");
  await expect(start({ wind: { kind: "gusts", blades: { size: [3, 0] } } })).rejects.toThrow("two numbers above 0");
  await expect(start({ wind: { kind: "gusts", only: "green" } })).rejects.toThrow('like "#ff8080", not "green"');
  await expect(start({ clouds: { kind: "drift", speed: [1, 0] } })).rejects.toThrow("a lightImage or a darkImage");
  await expect(start({ clouds: { kind: "drift", darkImage: "clouds", speed: [1] } })).rejects.toThrow("expected two numbers, not 1");
  await expect(start({ one: { kind: "gusts" }, two: { kind: "gusts" } }, "one", "two")).rejects.toThrow('only one effect of the kind "gusts", not "one" and "two"');
});

it("has an amount of some effects for each picture", async () => {
  const play = await Play.start({ project: project({ breeze, hit: { kind: "fill" }, young: { kind: "recolor", pale: 0.5 } }, plant("a", ["breeze", "hit", "young"]), plant("b", ["breeze", "hit", "young"])), start: "start" }), { world } = play;
  const [a, b] = ["a", "b"].map((name) => world.root.find(name, Sprite)) as [Sprite, Sprite];
  const worn = (row: number) => world.wornIn(world.drawing.rows[row * Draw.size + Draw.effect]!), amounts = (row: number) => worn(row).map(({ effect, amount }) => `${effect.kind} ${amount}`).join(", ");
  expect([amounts(0), worn(0) === worn(1)]).toEqual(["sway 1, fill 0, recolor 1", true]);
  a.effect("hit").amount = 1;
  play.wait(0.05);
  const before = worn(0);
  expect([amounts(0), amounts(1), worn(0) === before, world.wornBy(a)]).toEqual(["sway 1, fill 1, recolor 1", "sway 1, fill 0, recolor 1", true, "breeze, hit 1, young 1"]);
  world.tweens.add(a, a.effect("hit"), { amount: 0 }, 1, { curve: "even" });
  play.wait(0.5);
  expect(a.effect("hit").amount).toBeCloseTo(0.5, 1);
  expect(worn(0)).not.toBe(before);
  // Those that stay keep their amount, and the others stop changing.
  a.effect("young").amount = 0.25;
  a.effects = ["young"];
  play.wait(0.05);
  expect([amounts(0), amounts(1)]).toEqual(["recolor 0.25", "sway 1, fill 0, recolor 1"]);
  const late = a.effect("young");
  a.remove();
  late.amount = 1;
  b.effect("hit").amount = 0.5;
  play.wait(0.05);
  expect(amounts(0)).toBe("sway 1, fill 0.5, recolor 1");
  expect(() => (b.effect("hit").amount = 2)).toThrow("from 0 to 1, not 2");
  expect(() => b.effect("breeze")).toThrow('of the kind "sway", which has no amount');
  b.effects = ["breeze"];
  expect(() => b.effect("hit")).toThrow('"b" doesn\'t have the effect "hit". It has "breeze"');
  expect(() => b.effect("rain")).toThrow('there is no effect "rain"');
});

it("changes an amount in an event", async () => {
  const files = project({ hit: { kind: "fill" } }, { name: "beetle", children: [plant("shadow"), plant("body", ["hit"])] }, plant("b"));
  const play = await Play.start({ project: { ...files, events: { ouch: { room: "start", starts: [{ on: "called" }], steps: [{ do: "effect", who: "beetle", effect: "hit", from: 1, to: 0, seconds: 1 }] } } }, start: "start" }), { world } = play;
  expect(world.events.call("ouch")).toBe(true);
  play.wait(0.25);
  expect(world.root.find("beetle/body", Sprite).effect("hit").amount).toBeCloseTo(0.75, 1);
  play.wait(1);
  expect([world.root.find("beetle/body", Sprite).effect("hit").amount, world.events.now]).toEqual([0, undefined]);
});

it("reads flashes, dissolving and other colors", async () => {
  const read = async (file: object) => (await Play.start({ project: project({ one: file as EffectFile }), start: "start" })).world.effects.one;
  expect([await read({ kind: "fill" }), await read({ kind: "brighten" })]).toEqual([{ kind: "fill", color: [1, 1, 1] }, { kind: "brighten", light: 2 }]);
  expect(await read({ kind: "dissolve", shape: "dots", glow: "#ff0000" })).toEqual({ kind: "dissolve", shape: "dots", grid: [10, 10], from: "top", glow: [1, 0, 0] });
  expect(await read({ kind: "recolor", hue: 170, only: "#00ff00" })).toEqual({ kind: "recolor", hue: 170, saturation: 1, brightness: 1, pale: 0, tint: [1, 1, 1], only: { hue: 120, width: 30, soft: 15, saturation: 0.15 } });
  expect(await read({ kind: "own", code: "stripes", values: { wide: 2, tone: "#ff0000", both: [1, 2] }, pictures: { noise: "clouds" }, room: 1.5 })).toEqual({ kind: "own", code: "stripes", values: { wide: 2, tone: [1, 0, 0], both: [1, 2] }, pictures: { noise: "clouds" }, room: 1.5, moves: true, amount: 1, always: false });
  await expect(read({ kind: "own" })).rejects.toThrow("effect one, code");
  await expect(read({ kind: "own", code: "a", values: { time: 1 } })).rejects.toThrow("effect one, values, time");
  await expect(read({ kind: "own", code: "a", values: { one: 1 }, pictures: { one: "clouds" } })).rejects.toThrow("effect one, pictures, one");
  await expect(read({ kind: "own", code: "a", values: { many: [1] } })).rejects.toThrow("two to four numbers, not 1");
  await expect(read({ kind: "dissolve", grid: [2.5, 1] })).rejects.toThrow("whole numbers above 0");
  await expect(read({ kind: "dissolve", from: "left" })).rejects.toThrow('there is no from "left"');
  await expect(read({ kind: "recolor", width: 20 })).rejects.toThrow("it needs `only`, a color");
});

it("changes nothing in a recording, so a game with and without effects is the same", async () => {
  const play = await Play.start({ project: project(undefined, plant("a")), start: "start", seed: 1 });
  play.wait(2);
  const again = await World.replay({ project: project({ breeze }, plant("a", ["breeze"])) }, readRecording(JSON.stringify(play.world.recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.moment.game > 1.9]).toEqual([undefined, true]);
});
