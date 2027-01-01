import { expect, it } from "vitest";
import type { NodeFile, ProjectFile, Saved } from ".";
import { Area, browserSaves, Play, readRecording, readSaved, Script, Walk, World } from ".";

/** Keeps in memory how often someone has come in, as a chest keeps that it is open. */
class Counter extends Script<Area> {
  override ready() { this.node.on("enter", () => this.world.memory.set(this.key, Number(this.world.memory.get(this.key) ?? 0) + 1)); }
}
class Teller extends Script {
  override ready() { this.world.keys.on("press", (key) => { if (key === "use") this.story(function* () { yield 1; yield (then) => this.talk({ lines: ["Hello"], then }); }); }); }
}
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "down", "left", "right"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const room = (x: number): NodeFile => ({ children: [
  { name: "teller", scripts: { Teller: {} } },
  { kind: "Area", name: "spot", x: 50, scripts: { Counter: {} }, children: [{ kind: "Shape", circle: 10 }] },
  { name: "things", x: 5, scale: 2, children: [{ kind: "Character", name: "player", x, scripts: { Walk: {} }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }] }] },
] });
const project: ProjectFile = { sheets: { dot: { image: "dot" } }, animations: { person: looks }, scenes: { one: room(0), two: room(-40), empty: {} } };
const options = { project, scripts: { Walk, Counter, Teller }, start: "one", seed: 1 };

async function savedGame(): Promise<Saved> {
  const play = await Play.start(options);
  play.world.go("two", { who: play.world.player! });
  play.wait(1);
  play.hold("right", 1.2);
  play.hold("up", 0.2);
  return play.world.save();
}

it("goes on where it was, with what the game remembered", async () => {
  const saved = await savedGame();
  expect(saved).toEqual({ saved: 1, room: "two", player: { x: expect.closeTo(45, 0), y: expect.closeTo(-20, 0), facing: "up" }, memory: { "two/spot": 1 }, playthrough: expect.any(String) });
  const play = await Play.start({ ...options, saved: JSON.parse(JSON.stringify(saved)) });
  const { player } = play.world;
  expect([play.world.room, player!.worldPosition, player!.find("body"), play.world.save()]).toEqual(["two", { x: saved.player.x, y: saved.player.y }, expect.objectContaining({ animation: "stand-up" }), saved]);
  play.hold("down", 0.2);
  expect(play.world.memory.get("two/spot")).toBe(2);
});

it("can be loaded in the middle of another game, which then is forgotten", async () => {
  const saved = await savedGame(), play = await Play.start(options);
  play.world.memory.set("other", true);
  play.press("use");
  play.world.prepare({ do: "load", saved });
  expect(play.world.canSave).toBe(false);
  play.wait(1.5);
  expect([play.world.save(), play.world.stories.open]).toEqual([saved, false]);
  // The same again, also from a recording that began with a saved game.
  for (const first of [play, await Play.start({ ...options, saved })]) {
    first.hold("left", 0.3);
    const recording = readRecording(JSON.stringify(first.world.recording)), again = await World.replay(options, recording);
    while (again.replaying) again.update(1 / 60);
    expect([again.differs, again.save()]).toEqual([undefined, first.world.save()]);
  }
});

it("can't be saved in the middle of something", async () => {
  const play = await Play.start(options);
  play.press("use");
  expect(() => play.world.save()).toThrow("can't be saved now");
  play.wait(1.2);
  expect([play.world.talk.open, play.world.canSave]).toEqual([true, false]);
  play.press("use");
  expect(play.world.canSave).toBe(true);
  play.world.go("two");
  expect(play.world.canSave).toBe(false);
});

it("says what is wrong with a saved game, and the running one goes on", async () => {
  const saved = await savedGame(), wrong = (change: object) => () => readSaved({ ...saved, ...change }, project);
  expect(wrong({ saved: 2 })).toThrow("this is version 2");
  expect(wrong({ room: "three" })).toThrow("saved game, room");
  expect(wrong({ player: { x: 1, y: 2, facing: "north" } })).toThrow('"north" isn\'t a direction');
  expect(wrong({ player: { x: 1, y: "2", facing: "up" } })).toThrow("saved game, player, y");
  expect(wrong({ memory: [] })).toThrow("saved game, memory");
  const play = await Play.start(options);
  play.world.memory.set("mine", 1);
  play.world.prepare({ do: "load", saved: { ...saved, room: "empty" } });
  expect(() => play.wait(1)).toThrow("needs a room with a player in it");
  play.wait(0.5);
  expect([play.world.room, [...play.world.memory]]).toEqual(["one", [["mine", 1]]]);
});

it("stays in the browser by name, the latest first", async () => {
  const kept = new Map<string, string>([["someone else's", "x"]]);
  let full = false;
  const storage = {
    get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new Error("full"); kept.set(key, value); }, removeItem: (key: string) => void kept.delete(key), clear: () => kept.clear(),
  };
  const saved = await savedGame(), saves = browserSaves("test", project, storage), other = browserSaves("test2", project, storage);
  expect([saves.list(), saves.read("1"), saves.write("1", saved), other.write("1", saved)]).toEqual([[], undefined, true, true]);
  expect(saves.read("1")).toEqual(saved);
  kept.set("lasse:test:save:old", '{"time":5,"saved":{}}');
  kept.set("lasse:test:save:broken", "{");
  expect(saves.list().map(({ name }) => name)).toEqual(["1", "old", "broken"]);
  expect(() => saves.read("broken")).toThrow('saved game "broken": this isn\'t JSON');
  full = true;
  expect(saves.write("2", saved)).toBe(false);
  saves.remove("1");
  expect([saves.read("1"), other.read("1"), kept.has("someone else's")]).toEqual([undefined, saved, true]);
});
