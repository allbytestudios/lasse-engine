import { expect, it } from "vitest";
import type { NodeFile, ProjectFile, Saved, StateFile } from ".";
import { AnimatedSprite, Area, browserKeeper, Play, readRecording, Script, Sprite, Walk, World } from ".";

class Looks extends Script { mood = "calm"; seen: unknown[] = []; override ready() { this.seen.push(this.node.x, this.node.visible, this.mood); } }
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "down", "left", "right"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const player: NodeFile = { kind: "Character", name: "player", scripts: { Walk: {} }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }] };
const states: StateFile[] = [{ when: { story: { from: 2, to: 3 } }, x: 50, visible: false, scripts: { Looks: { mood: "gone" } } }, { when: { story: 4, met: true }, x: 90 }];
const ben: NodeFile = { kind: "Area", name: "ben", x: 10, scripts: { Looks: {} }, states, children: [{ kind: "Shape", circle: 5 }] };
const facts: ProjectFile["facts"] = { story: 0, met: false, seen: { value: false, lasts: "playthrough" }, deaths: { value: 0, lasts: "playthrough" }, hints: { value: "on", lasts: "session" } };
const project: ProjectFile = { facts, sheets: { dot: { image: "dot" }, other: { image: "other", columns: 2 } }, animations: { person: looks }, scenes: { one: { children: [ben, player] }, two: { children: [player] } } };
const options = { project, scripts: { Walk, Looks }, start: "one", seed: 1 };
const inScene = (...children: NodeFile[]) => ({ ...options, project: { ...project, scenes: { one: { children: [...children, player] } } } });

function storage(): Storage {
  const kept = new Map<string, string>();
  return { get length() { return kept.size; }, key: (i) => [...kept.keys()][i] ?? null, getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), removeItem: (key) => void kept.delete(key), clear: () => kept.clear() };
}
const step = (play: Play) => play.wait(1 / 60);

it("begins with the first values, and finds wrong names and kinds", async () => {
  const play = await Play.start(options), { memory } = play.world;
  expect(Object.fromEntries(memory)).toEqual({ story: 0, met: false, seen: false, deaths: 0, hints: "on" });
  expect(() => memory.set("story", "3")).toThrow('memory, story: expected something like 0, not "3"');
  memory.set("one/chest", true); // names of scripts
  const wrong = (more: Partial<ProjectFile>) => Play.start({ ...options, project: { ...project, ...more } });
  const says = (remark: object) => ({ dialogues: { ben: { says: [{ lines: ["Hi"], ...remark }] } } });
  await expect(wrong(says({ when: { stroy: 3 } }))).rejects.toThrow('there is no fact "stroy". There is "story", "met"');
  await expect(wrong(says({ remember: { met: 1 } }))).rejects.toThrow("expected something like false, not 1");
  await expect(wrong(says({ remember: { met: { add: 1 } } }))).rejects.toThrow("expected something like false");
  await expect(wrong(says({ when: { met: { from: 1 } } }))).rejects.toThrow("expected something like false");
  // Also in a room where nobody has been yet.
  await expect(wrong({ scenes: { ...project.scenes, far: { children: [{ name: "ann", states: [{ when: { stroy: 1 } }] }] } } })).rejects.toThrow('far › ann, state 1, when: there is no fact "stroy"');
  await expect(wrong({ facts: { ...facts, story: { value: 0, lasts: "forever" as never } } })).rejects.toThrow('facts, story, lasts: expected "save", "playthrough" or "session"');
  await expect(wrong({ facts: { ...facts, "a/b": 1 } })).rejects.toThrow("can't have a / in it");
  // Without the list, any name will do.
  const { facts: _, ...free } = project;
  expect([...(await Play.start({ ...options, project: free })).world.memory]).toEqual([]);
});

it("remembers for as long as each fact says: a save, a playthrough, or a session", async () => {
  const forGood = storage(), forNow = storage(), keeper = browserKeeper("test", forGood, forNow), game = { ...options, keeper };
  const play = await Play.start(game), { world } = play, { memory } = world;
  memory.set("story", 2);
  step(play);
  const early = world.save();
  expect(early).toMatchObject({ memory: { story: 2, met: false }, playthrough: world.playthrough });
  expect(Object.keys(early.memory)).toEqual(["story", "met"]);
  for (const [name, value] of Object.entries({ story: 5, seen: true, deaths: 2, hints: "off" })) memory.set(name, value);
  step(play);
  const now = (of: World) => ["story", "seen", "deaths", "hints"].map((name) => of.memory.get(name));
  // A lost fight: back to the older save, but what was seen stays seen.
  world.prepare({ do: "load", saved: early });
  play.wait(1);
  expect(now(world)).toEqual([2, true, 2, "off"]);
  // The page is opened again, and goes on from the save.
  expect(now((await Play.start({ ...game, saved: early })).world)).toEqual([2, true, 2, "off"]);
  // A new game in the same tab, and a new tab.
  const fresh = await Play.start(game);
  expect([now(fresh.world), fresh.world.playthrough === world.playthrough]).toEqual([[0, false, 0, "off"], false]);
  forNow.clear();
  expect(now((await Play.start({ ...game, saved: early })).world)).toEqual([2, true, 2, "on"]);
});

it("loads a save of another playthrough with what belongs to that one, also in a recording", async () => {
  const keeper = browserKeeper("test", storage(), storage()), game = { ...options, keeper };
  const old = await Play.start(game);
  old.world.memory.set("deaths", 7);
  step(old);
  const saved = old.world.save(), play = await Play.start(game);
  play.world.prepare({ do: "remember", key: "deaths", value: 1 });
  play.world.prepare({ do: "remember", key: "hints", value: "off" });
  step(play);
  play.world.prepare({ do: "load", saved });
  play.wait(1);
  expect([play.world.memory.get("deaths"), play.world.memory.get("hints"), play.world.playthrough]).toEqual([7, "off", old.world.playthrough]);
  // The recording doesn't need what the browser kept, and playing it again changes nothing there.
  const again = await World.replay(options, readRecording(JSON.stringify(play.recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, Object.fromEntries(again.memory), again.playthrough]).toEqual([undefined, Object.fromEntries(play.world.memory), play.world.playthrough]);
});

it("still reads saves from before, and isn't stopped by something broken in the browser", async () => {
  const older: Saved = { saved: 1, room: "one", player: { x: 1, y: 2, facing: "up" }, memory: { story: 3, seen: true, gone: 1 } };
  const forGood = storage(), keeper = browserKeeper("test", forGood, storage());
  const { world } = await Play.start({ ...options, keeper, saved: older });
  // `seen` became part of the playthrough since, so the save doesn't decide about it.
  expect(Object.fromEntries(world.memory)).toEqual({ story: 3, met: false, seen: false, deaths: 0, hints: "on", gone: 1 });
  for (const broken of ["{", "[]", '{"deaths":"many","other":1}']) {
    forGood.setItem("lasse:test:playthrough:p", broken);
    expect((await Play.start({ ...options, keeper, playthrough: "p" })).world.memory.get("deaths")).toBe(0);
  }
  await expect(Play.start({ ...options, saved: { ...older, memory: { story: "3" } } })).rejects.toThrow("memory, story");
  // Loading it in a running game fails too, and that one goes on as it was.
  const play = await Play.start(options);
  play.world.memory.set("story", 1), play.world.memory.set("deaths", 4);
  const before = Object.fromEntries(play.world.memory);
  play.world.prepare({ do: "load", saved: { ...older, memory: { story: "3" }, playthrough: "other" } });
  expect(() => play.wait(1)).toThrow("memory, story");
  expect([Object.fromEntries(play.world.memory), play.world.playthrough === "other"]).toEqual([before, false]);
});

it("shows people and things as what is remembered says, from before the room can be seen", async () => {
  for (const [story, met, x, visible, mood] of [[0, false, 10, true, "calm"], [2, false, 50, false, "gone"], [4, false, 10, true, "calm"], [4, true, 90, true, "calm"]] as const) {
    const { world } = await Play.start({ ...options, memory: { story, met } });
    expect(world.root.find("ben").script(Looks).seen).toEqual([x, visible, mood]);
  }
});

it("changes them when something else is remembered, but never in the middle of a story", async () => {
  const play = await Play.start(options), { world } = play, node = world.root.find("ben", Area), { memory } = world;
  const now = () => [node.x, node.visible, node.script(Looks).mood];
  memory.set("story", 2);
  step(play);
  expect(now()).toEqual([50, false, "gone"]);
  // Who stays in the same state stays where they are.
  node.x = 55;
  memory.set("story", 3);
  step(play);
  expect(now()).toEqual([55, false, "gone"]);
  node.script(Looks).story(function* () {
    memory.set("story", 4), memory.set("met", true);
    yield 0.5;
  });
  play.wait(0.3);
  expect(now()).toEqual([55, false, "gone"]);
  play.wait(0.5);
  expect(now()).toEqual([90, true, "calm"]);
  memory.set("met", false);
  step(play);
  expect(now()).toEqual([10, true, "calm"]);
});

it("can change pictures and animations, in scenes inside others and in those that come later", async () => {
  const lamp: NodeFile = { kind: "Sprite", name: "lamp", sheet: "dot", states: [{ when: { met: true }, sheet: "other", cell: 1, tint: "#ff0000" }] };
  const cat: NodeFile = { kind: "AnimatedSprite", name: "cat", animations: "person", play: "stand-up", states: [{ when: { met: true }, play: "walk-up" }] };
  const scenes = { one: { children: [{ scene: "lamp", name: "near", x: 5 }, { scene: "lamp", name: "far", states: [{ when: { met: true }, x: 7 }] }, cat, player] }, lamp };
  const play = await Play.start({ ...options, project: { ...project, scenes } }), { world } = play;
  expect(world.sheetsNeeded).toContain("other");
  const now = () => [...["near", "far"].map((name) => { const { x, sheet, cell, tint } = world.root.find(name, Sprite); return [x, sheet, cell, tint]; }), world.root.find("cat", AnimatedSprite).animation];
  expect(now()).toEqual([[5, "dot", 0, "#ffffff"], [0, "dot", 0, "#ffffff"], "stand-up"]);
  world.memory.set("met", true);
  step(play);
  expect(now()).toEqual([[5, "other", 1, "#ff0000"], [7, "dot", 0, "#ffffff"], "walk-up"]);
  expect((world.add("lamp") as Sprite).sheet).toBe("other");
  world.memory.set("met", false);
  step(play);
  expect(now()).toEqual([[5, "dot", 0, "#ffffff"], [0, "dot", 0, "#ffffff"], "stand-up"]);
  world.root.find("near").remove();
  world.memory.set("met", true);
  step(play);
});

it("finds a mistake in a state when the room is made, not when the story gets there", async () => {
  const wrong = (state: StateFile, more: NodeFile = {}) => Play.start(inScene({ kind: "Sprite", name: "lamp", sheet: "dot", ...more, states: [{ when: { story: 9 }, ...state }] }));
  await expect(wrong({ sheet: "lost" })).rejects.toThrow('there is no sheet "lost"');
  await expect(wrong({ active: true })).rejects.toThrow('"active" is not something it has');
  await expect(wrong({ colour: "red" })).rejects.toThrow('lamp, state 1: "colour" is not something it has');
  await expect(wrong({ cell: 1 })).rejects.toThrow("a cell needs its sheet");
  await expect(wrong({ scripts: { Looks: { mood: "sad" } } })).rejects.toThrow("it has no script Looks");
  await expect(wrong({ scripts: { Looks: { mood: 3 } } }, { scripts: { Looks: {} } })).rejects.toThrow('expected something like "calm"');
  await expect(Play.start(inScene({ kind: "AnimatedSprite", name: "cat", animations: "person", states: [{ when: { met: true }, play: "walk-up" }] }))).rejects.toThrow("needs a `play` of its own");
});

it("lets someone arrive where they should, also when the player has states", async () => {
  const hero: NodeFile = { ...player, states: [{ when: { met: true }, alpha: 0.5 }] };
  const play = await Play.start({ ...options, project: { ...project, scenes: { one: { children: [hero] }, two: { children: [{ name: "door", x: 70 }, { name: "things", sorted: true }] } } }, memory: { met: true } });
  play.world.go("two", { at: "door", who: play.world.player! });
  play.wait(1);
  expect([play.world.player!.x, play.world.player!.alpha]).toEqual([70, 0.5]);
});
