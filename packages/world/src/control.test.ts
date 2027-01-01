import { expect, it } from "vitest";
import type { Hold, NodeFile, ProjectFile } from ".";
import { Area, Play, Script, Walk, World } from ".";

const log: string[] = [];
/** Hears every press, and does what a test wants with it. */
class Hears extends Script {
  static does: (this: Hears, key: string) => void = () => {};
  override ready() { this.world.keys.on("press", (key) => { log.push(`${this.node.name} ${key}`); Hears.does.call(this, key); }); }
}
/** Something that happens as soon as the room is there, and leads on at once. */
class Entry extends Script {
  static does: (this: Entry) => void = () => {};
  override ready() { Entry.does.call(this); }
}
class Spot extends Script<Area> {
  override ready() { this.node.on("enter", () => this.story(function* () { log.push("spot"); yield 0.5; })); }
}
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "down", "left", "right"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const player: NodeFile = { kind: "Character", name: "player", scripts: { Walk: {} }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }] };
const project: ProjectFile = { sheets: { dot: { image: "dot" } }, animations: { person: looks }, scenes: {
  one: { children: [{ name: "first", scripts: { Hears: {} } }, { name: "second", scripts: { Hears: {} } }, player] },
  two: { children: [{ name: "entry", scripts: { Entry: {} } }, { name: "first", scripts: { Hears: {} } }, player] },
  three: { children: [{ kind: "Area", name: "spot", scripts: { Spot: {} }, children: [{ kind: "Shape", circle: 20 }] }, player] },
} };
const scripts = { Walk, Hears, Entry, Spot };
async function start(does: typeof Hears.does = () => {}, entry: typeof Entry.does = () => {}) {
  Hears.does = does, Entry.does = entry, log.length = 0;
  const play = await Play.start({ project, scripts, start: "one", seed: 1 });
  return { play, world: play.world, first: play.world.root.find("first").script(Hears) };
}
/** All keys that a player has, and then lets time pass. Gives how far they came, so 0 means that they couldn't do anything. */
function tries(play: Play, seconds = 0.2): number {
  const before = play.world.player!.x, heard = log.length;
  play.press("use");
  play.hold("right", seconds);
  return play.world.player!.x - before + log.length - heard;
}

it("gives a press to one script only, when that does something with it", async () => {
  const { play, world } = await start(function (key) { if (key === "use") this.talk({ lines: ["Hello"] }); });
  expect(world.keysOf).toBe("player");
  play.press("use");
  expect([log, world.keysOf, play.look().keys]).toEqual([["first use"], "talk", "talk"]);
  play.press("left");
  expect(log).toEqual(["first use"]);
});

it("doesn't let a press through that was meant for what was there before", async () => {
  const { world } = await start();
  // Two presses in the same step, as someone who taps quickly on a slow computer.
  let press = (_: string) => {};
  const keyed = await World.open({ project, scripts, start: "one", keys: { actions: ["use"], isDown: () => false, on: (_, listener) => { press = listener as typeof press; return () => {}; } } });
  log.length = 0;
  keyed.root.find("first").script(Hears).talk({ lines: ["Hello"] });
  keyed.update(3);
  press("use"), press("use");
  keyed.update(1 / 60);
  expect([keyed.talk.open, keyed.keysOf, log]).toEqual([false, "player", []]);
  press("use");
  keyed.update(1 / 60);
  expect(log).toEqual(["first use", "second use"]);
  expect(world.keysOf).toBe("player");
});

it("lets a fight take the keys, with a conversation and a story on top, and gives them back in order", async () => {
  const { play, world, first } = await start(), heard: string[] = [];
  const fight = first.takeKeys("fight", (key) => heard.push(key));
  expect([world.keysOf, fight.active, world.canSave, tries(play), heard]).toEqual(["fight", true, false, 0, ["use", "right"]]);
  const talking = first.talk({ lines: ["Yikes!"] });
  expect([world.keysOf, fight.active, tries(play), heard.length]).toEqual(["talk", false, 0, 2]);
  talking();
  expect(world.keysOf).toBe("fight");
  first.story(function* () { yield 0.2; });
  expect(world.keysOf).toBe("story");
  play.wait(0.3);
  expect(world.keysOf).toBe("fight");
  fight.release(), fight.release();
  expect([world.keysOf, world.canSave, fight.isDown("right")]).toEqual(["player", true, false]);
  expect(tries(play)).toBeGreaterThan(5);
});

it("gives the keys back when whoever took them is gone, in whatever order", async () => {
  const { play, world, first } = await start(), second = world.root.find("second").script(Hears);
  first.takeKeys("menu"), second.takeKeys("fight");
  first.node.remove();
  expect(world.keysOf).toBe("fight");
  second.node.remove();
  expect([world.keysOf, tries(play) > 0]).toEqual(["player", true]);
  expect(() => second.takeKeys("menu")).toThrow("was removed");
  const other = await start();
  for (const name of ["player", "talk", "story", "loading", ""]) expect(() => other.first.takeKeys(name)).toThrow("the engine uses that name");
  const hold: Hold = other.first.takeKeys("fight");
  other.world.go("two", { who: other.world.player! });
  expect([other.world.keysOf, hold.active, hold.isDown("use")]).toEqual(["loading", false, false]);
  other.play.wait(1);
  expect(other.world.keysOf).toBe("player");
});

it("lets a conversation end that a story came in between", async () => {
  const { play, world, first } = await start();
  let over = false;
  first.talk({ lines: ["Hello"], then: () => (over = true) });
  first.story(function* () { yield 0.1; });
  expect(world.keysOf).toBe("talk");
  play.wait(1);
  play.press("use");
  expect([over, world.keysOf]).toEqual([true, "player"]);
});

it("leaves no gap between the end of one thing and the start of the next", async () => {
  const owners = new Set<string>();
  const { play, world, first } = await start(() => {}, function () { this.story(function* () { yield 0.2; }); });
  const fights = (then: () => void) => {
    const fight = first.takeKeys("fight");
    first.after(0.2, () => { then(); fight.release(); });
  };
  first.story(function* () {
    yield 0.2;
    yield fights;
    yield (then) => this.talk({ lines: ["Done"], then });
  }, { then: () => world.go("two", { who: world.player! }) });
  for (let i = 0; world.room === "one" && i < 600; i++) {
    owners.add(world.keysOf);
    expect(tries(play, 0)).toBe(0);
  }
  for (let i = 0; i < 10; i++) { owners.add(world.keysOf); play.wait(1 / 60); }
  expect([...owners]).toEqual(["story", "fight", "talk", "loading"]);
  play.wait(0.5);
  expect(world.keysOf).toBe("player");
});

it("finds out what happens in a room before it can be seen, and before the player can do anything", async () => {
  for (const room of ["two", "three"]) {
    const { play, world } = await start(() => {}, function () { this.story(function* () { yield 0.5; }); });
    world.go(room, { who: world.player! });
    play.until("the other room is there", () => world.room === room);
    // The very moment the room is there, it is still dark and already belongs to the story, whether a script or an area begins it.
    expect([world.fade, world.keysOf]).toEqual([1, "story"]);
    const { x } = world.player!;
    play.hold("right", 0.3);
    expect([world.fade, world.player!.x]).toEqual([0, x]);
    play.wait(0.5);
    expect(world.keysOf).toBe("player");
  }
});

it("is the same again in a recording", async () => {
  const { play, first } = await start(function (key) { if (key === "use") { const fight = this.takeKeys("fight"); this.after(0.3, () => fight.release()); } });
  expect(first.world.replaying).toBe(false);
  play.press("use");
  play.hold("right", 1);
  const again = await World.replay({ project, scripts }, play.recording);
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.player!.x]).toEqual([undefined, play.world.player!.x]);
  expect(again.player!.x).toBeLessThan(80);
});
