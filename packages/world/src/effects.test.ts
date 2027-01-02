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

it("changes nothing in a recording, so a game with and without effects is the same", async () => {
  const play = await Play.start({ project: project(undefined, plant("a")), start: "start", seed: 1 });
  play.wait(2);
  const again = await World.replay({ project: project({ breeze }, plant("a", ["breeze"])) }, readRecording(JSON.stringify(play.world.recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.moment.game > 1.9]).toEqual([undefined, true]);
});
