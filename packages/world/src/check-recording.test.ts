import { expect, it } from "vitest";
import { checkRecording, describeChecked } from "./check-recording";
import type { NodeFile, ProjectFile } from "./files";
import { Play } from "./play";
import { readRecording, type Recording } from "./recording";
import { Script } from "./script";
import { World } from "./world";

/** Loses health with every press, and remembers it at the end. */
class Bear extends Script {
  health = 10;
  costs = 3;
  override ready() {
    this.world.keys.on("press", () => {
      this.health -= this.costs;
      if (this.health < 0) this.world.memory.set("bear", "gone");
    });
  }
}
class Luck extends Script {
  number = 0;
  static next = () => 0;
  override update() { this.number = Luck.next(); }
}
const foe = (more = {}): NodeFile => ({ kind: "Character", name: "foe", scripts: { Bear: more }, children: [{ kind: "Shape", circle: 5 }] });
const project = (...children: NodeFile[]): ProjectFile => ({ sheets: {}, scenes: { one: { children }, two: {} } });
const build = { engine: "1" };

async function aFight(options: { project: ProjectFile; scripts: Record<string, typeof Bear | typeof Luck>; build?: Record<string, string> } = { project: project(foe()), scripts: { Bear }, build }) {
  const play = await Play.start({ ...options, start: "one", seed: "test" });
  for (let i = 0; i < 4; i++) play.press("use"), play.wait(0.5);
  return readRecording(JSON.stringify(play.recording));
}

it("notes what the game knows, and then only what has changed", async () => {
  const { notes } = await aFight();
  expect(notes!.map(([step]) => step)).toEqual([60, 120, 124]);
  expect(notes![0]![1]).toEqual({ room: "one", keys: "player", "foe, x": 0, "foe, y": 0, "foe, Bear.health": 4, "foe, Bear.costs": 3 });
  expect(notes!.slice(1).map(([, changes]) => changes)).toEqual([{ "foe, Bear.health": -2, "memory, bear": "gone" }, {}]);
});

it("finds nothing when the same build plays the same game", async () => {
  const checked = await checkRecording({ project: project(foe()), scripts: { Bear }, build }, await aFight());
  expect(checked).toEqual({ verdict: "same", build: "same", changed: [], steps: 124, of: 124, end: [] });
  expect(describeChecked(checked)).toBe("It is the same game.\nIt was played with the same build.");
});

it("says what was expected and what came after a change, though it looks the same", async () => {
  const checked = await checkRecording({ project: project(foe({ costs: 2 })), scripts: { Bear }, build: { engine: "2" } }, await aFight());
  expect(checked).toMatchObject({ verdict: "changed", build: "changed", changed: ["build engine", "scenes/one"], first: { step: 60, looks: false } });
  expect(checked.first!.values).toEqual([{ what: "foe, Bear.health", expected: 4, came: 6 }, { what: "foe, Bear.costs", expected: 3, came: 2 }]);
  expect(checked.end).toEqual([{ what: "memory, bear", expected: "gone" }]);
  expect(describeChecked(checked)).toContain('memory, bear: expected "gone", came nothing');
});

it("tells a game that can't be repeated from one that was changed", async () => {
  let count = 0;
  Luck.next = () => ++count;
  const options = { project: project({ name: "wheel", scripts: { Luck: {} } }), scripts: { Luck }, build };
  const recording = await aFight(options), checked = await checkRecording(options, recording);
  expect(checked).toMatchObject({ verdict: "not repeatable", build: "same", first: { step: 60, looks: false, values: [{ what: "wheel, Luck.number", expected: 60 }] }, end: [] });
  const { made: _, ...older } = recording;
  expect(await checkRecording(options, older)).toMatchObject({ verdict: "different", build: "unknown", changed: [] });
});

it("doesn't know the build without names for it", async () => {
  const options = { project: project(foe()), scripts: { Bear } };
  expect(await checkRecording(options, await aFight(options))).toMatchObject({ verdict: "same", build: "unknown", changed: [] });
  expect(await checkRecording({ ...options, build }, await aFight(options))).toMatchObject({ build: "unknown" });
});

it("lets a changed script have more settings", async () => {
  class Better extends Bear { angry = false; }
  expect(await checkRecording({ project: project(foe()), scripts: { Bear: Better }, build }, await aFight())).toMatchObject({ verdict: "same", changed: ["scripts/Bear"] });
});

it("still reads older recordings, and says when one doesn't fit any more", async () => {
  const { notes: _, made: __, ...older } = await aFight(), options = { project: project(foe()), scripts: { Bear }, build };
  const checked = await checkRecording(options, readRecording(JSON.stringify(older)));
  expect(checked).toEqual({ verdict: "same", build: "unknown", changed: [], steps: 124, of: 124 });
  const set: Recording = { ...older, entries: [[1, "change", { do: "set", node: "nobody", values: {} }]] };
  const stopped = await checkRecording(options, set);
  expect(stopped).toMatchObject({ verdict: "stopped", of: 124 });
  expect(stopped.error).toContain("nobody");
  const read = (more: object) => () => readRecording(JSON.stringify({ ...older, ...more }));
  expect(read({ notes: [[1, { a: [] }]] })).toThrow("note 1, a");
  expect(read({ made: { parts: { a: 1 } } })).toThrow("made");
});

it("keeps nodes with the same name apart", async () => {
  const { notes } = await aFight({ project: project({ ...foe(), name: undefined }, { ...foe({ health: 50 }), name: undefined }), scripts: { Bear } });
  expect(notes![0]![1]).toMatchObject({ "Character, Bear.health": 4, "Character (2), Bear.health": 44 });
});

it("doesn't let what the player has saved or kept into a recording", async () => {
  const options = { project: project(foe()), scripts: { Bear }, build }, recording = await aFight(options), written: unknown[] = [];
  const keeper = { read: () => ({ "memory": 1 }), write: (...given: unknown[]) => void written.push(given) };
  const saved = { saved: 1 as const, room: "two", player: { x: 0, y: 0, facing: "down" as const }, memory: { bear: "asleep" } };
  expect(await checkRecording({ ...options, keeper, saved, memory: { bear: "here" } } as never, recording)).toMatchObject({ verdict: "same", build: "same" });
  expect(written).toEqual([]);
});

it("begins with the volumes that the player had, unless whoever watches has their own", async () => {
  const options = { project: project(foe()), scripts: { Bear }, start: "one", seed: 1 };
  const play = await Play.start({ ...options, chosen: { volumes: { music: 0.5 } } });
  play.wait(0.1);
  const recording = readRecording(JSON.stringify(play.recording));
  expect(recording.volumes).toEqual({ music: 0.5 });
  expect((await World.replay(options, recording)).preferences.volume("music")).toBe(0.5);
  expect((await World.replay({ ...options, chosen: { volumes: { music: 0.2 } } }, recording)).preferences.volume("music")).toBe(0.2);
});
