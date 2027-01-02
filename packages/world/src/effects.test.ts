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

it("changes nothing in a recording, so a game with and without effects is the same", async () => {
  const play = await Play.start({ project: project(undefined, plant("a")), start: "start", seed: 1 });
  play.wait(2);
  const again = await World.replay({ project: project({ breeze }, plant("a", ["breeze"])) }, readRecording(JSON.stringify(play.world.recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.moment.game > 1.9]).toEqual([undefined, true]);
});
