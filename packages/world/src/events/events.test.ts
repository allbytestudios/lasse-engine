import { expect, it, vi } from "vitest";
import type { Actor, DialogueFile, EventFile, NodeFile, ProjectFile, Steps, WalkOptions, World } from "..";
import { AnimatedSprite, browserKeeper, commandWith, Condition, conditionWith, describe, fields, Play, readRecording, Script, Walk, World as Game } from "..";

const log: string[] = [];
const party = new Set<string>();
/** What a game adds: a command, and conditions. */
class Emote extends commandWith({ who: fields.node, sign: fields.choice("question", "surprise"), seconds: fields.optional(fields.seconds) }) {
  static override readonly inText = (sign: string) => ({ sign });
  *run(stage: World["stage"]): Steps {
    log.push(`${stage.find(this.who).name} ${this.sign}`);
    yield this.seconds ?? 0.5;
    log.push("sign over");
  }
}
class InParty extends conditionWith({ who: fields.text }) { isSo() { return party.has(this.who); } }
class Hears extends Script { override ready() { this.world.keys.on("press", (key) => log.push(`heard ${key}`)); } }
/** Someone whom a script of the game moves. */
class Ghost extends Script implements Actor {
  facing = "down" as const as Actor["facing"]; speed = 1; readonly stays = true;
  to({ x }: { x: number }, { then }: WalkOptions = {}) { log.push(`ghost to ${x}`); then?.(true); return () => {}; }
  face(direction: Actor["facing"]) { this.facing = direction; }
}
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const person = (name: string, x: number, walk = {}): NodeFile => ({ kind: "Character", name, x, scripts: { Walk: walk }, children: [
  { kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }, { kind: "Area", name: "reach", children: [{ kind: "Shape", circle: 20 }] }] });
const scenes: Record<string, NodeFile> = {
  one: { children: [
    { kind: "Camera", name: "camera", follow: true }, { name: "ears", scripts: { Hears: {} } }, { name: "house", x: 10, scale: 2, children: [{ kind: "Sprite", name: "lamp", sheet: "dot" }] },
    { kind: "Area", name: "bridge", x: -60, children: [{ kind: "Shape", circle: 10 }] }, { kind: "Solid", name: "wall", x: 50, children: [{ kind: "Shape", box: [6, 60] }] },
    { kind: "AnimatedSprite", name: "flag", animations: "flag" }, { name: "ghost", scripts: { Ghost: {} } }, person("ben", 100, { player: false, facing: "left" }), person("player", 0, { facing: "right" })] },
  two: { children: [{ name: "door", x: 30 }, person("player", 0)] },
  bird: { kind: "Sprite", sheet: "bird" },
};
const people = { ben: { name: "Old Ben" }, ann: { name: "Ann" } };
const files: ProjectFile = {
  facts: { story: 0, met: false, coins: 5, name: "Kim" }, sheets: { dot: { image: "dot" }, bird: { image: "bird" } }, sounds: { bell: { file: "bell" }, song: { file: "song", group: "music" } }, people, scenes,
  animations: { person: looks, flag: { wave: { sheet: "dot", frames: [0, 0], framesPerSecond: 10, repeat: "once" } } },
};
const more = { scripts: { Walk, Hears, Ghost }, commands: { emote: Emote }, conditions: { inParty: InParty } };
const options = (events: Record<string, EventFile>, dialogues: Record<string, DialogueFile> = {}) => ({ project: { ...files, events, dialogues }, ...more, start: "one", seed: 1 });
async function start(events: Record<string, EventFile>, dialogues: Record<string, DialogueFile> = {}, rest = {}) {
  log.length = 0, party.clear();
  const play = await Play.start({ ...options(events, dialogues), ...rest }), { world } = play;
  return { play, world, get: (name: string) => world.memory.get(name) };
}
const one = (steps: EventFile["steps"], rest: Partial<EventFile> = {}): EventFile => ({ room: "one", starts: { on: "called" }, steps, ...rest });
/** Plays these steps to their end. */
async function steps(all: EventFile["steps"], dialogues?: Record<string, DialogueFile>) {
  const game = await start({ test: one(all) }, dialogues);
  expect(game.world.events.call("test")).toBe(true);
  return game;
}
/** Everything that is said from now on, until nobody says anything. */
function hear(play: Play, seconds = 10): string[] {
  const said: string[] = [];
  for (let i = 0; i < seconds * 60 && (play.world.events.now || play.world.talk.open); i++) {
    play.wait(1 / 60);
    const { now } = play.world.talk;
    if (now?.whole) said.push(now.line.text), play.press("use");
  }
  return said;
}
const fact = (to: string): EventFile["steps"] => [{ do: "remember", facts: { name: to } }];

it("begins when the player comes in, before the room can be seen or they can do anything", async () => {
  const events = { hello: one([{ do: "delay", seconds: 0.5 }], { starts: { on: "enter" }, when: { story: 0 }, remember: { story: 1 } }), next: { ...one([{ do: "delay", seconds: 0.5 }], { starts: { on: "enter" }, when: { story: 1 } }), room: "two" } };
  const { play, world, get } = await start(events), told: unknown[] = [];
  world.on("event", ({ name, what }) => told.push([name, what, world.keysOf]));
  expect([world.keysOf, world.events.now, get("story")]).toEqual(["story", { name: "hello", step: 1 }, 0]);
  play.hold("right", 0.4);
  expect(world.player!.x).toBe(0);
  play.wait(0.2);
  expect([world.keysOf, world.events.now, get("story")]).toEqual(["player", undefined, 1]);
  world.go("two", { who: world.player! });
  play.until("there", () => world.room === "two");
  expect([world.fade, world.keysOf]).toEqual([1, "story"]);
  play.wait(1);
  expect(told).toEqual([["hello", "ends", "player"], ["next", "begins", "story"], ["next", "ends", "player"]]);
});

it("begins at a place, near a thing, by talking, by a dialogue, by a fact, or when a script asks", async () => {
  const { play, world, get } = await start({
    place: one(fact("place"), { starts: { on: "walkInto", area: "bridge" } }),
    talk: one([{ do: "delay", seconds: 0.1 }, ...fact("talk")], { starts: { on: "talk", who: "ben" } }),
    reached: one(fact("reached"), { starts: { on: "reached" }, when: { met: true }, remember: { met: false } }),
    answer: one(fact("answer"), { starts: [{ on: "dialogue", dialogue: "ann", does: "give" }, { on: "called" }] }),
    after: one(fact("after"), { starts: { on: "dialogue", dialogue: "ann", moment: "ends" }, when: { coins: 6 } }),
  }, { ann: { who: "ann", says: [{ lines: ["Well?"], choices: [{ text: "Yes", does: "give" }, { text: "No" }] }] } });
  play.hold("left", 0.7);
  expect(get("name")).toBe("place");
  world.player!.x = 84;
  play.press("use"); // looks away from Ben
  expect([get("name"), log]).toEqual(["place", ["heard left", "heard use"]]);
  play.hold("right", 0.02);
  log.length = 0;
  play.press("use");
  play.wait(0.2);
  expect([get("name"), log]).toEqual(["talk", []]); // the event comes first, and nobody else hears that press
  world.memory.set("met", true);
  play.wait(0.05);
  expect([get("name"), get("met")]).toEqual(["reached", false]);
  const ask = () => { world.root.find("ears").script(Hears).speak("ann"); hear(play); };
  ask();
  expect(get("name")).toBe("answer");
  world.memory.set("coins", 6), world.memory.set("name", "");
  ask();
  expect(get("name")).toBe("after");
  world.memory.set("name", "");
  expect([world.events.call("answer"), get("name")]).toEqual([true, "answer"]);
  expect(() => world.events.call("talk")).toThrow(`doesn't start with "called"`);
  expect(() => world.events.call("lost")).toThrow(`no event "lost" in one`);
});

it("can run next to the dialogue that set it off, and waits with its own words", async () => {
  const { play, world } = await start({ aside: one([{ do: "moveTo", who: "ben", to: [140, 0] }, { do: "dialogue", lines: ["Later"] }], { starts: { on: "dialogue", dialogue: "ann" } }) },
    { ann: { says: [{ lines: ["Look at Ben"] }] } });
  world.root.find("ears").script(Hears).speak("ann");
  play.wait(1);
  expect([world.root.find("ben").x, world.talk.now!.line.text, world.keysOf]).toEqual([expect.closeTo(140, 1), "Look at Ben", "talk"]);
  play.press("use");
  expect(hear(play)).toEqual(["Later"]);
});

it("needs all its conditions, also those of the game, and the first that fits happens", async () => {
  const conditions = [{ is: "inParty", who: "Ben" }, { is: "any", of: [{ is: "facts", when: { coins: 9 } }, { is: "present", who: "flag" }] }, { is: "not", of: [{ is: "inParty", who: "Ann" }] }];
  const { play, world, get } = await start({ first: one(fact("first"), { starts: { on: "walkInto", area: "bridge" }, when: { story: { from: 0, to: 3 } }, conditions }), second: one(fact("second"), { starts: { on: "walkInto", area: "bridge" } }) });
  const visit = () => { world.memory.set("name", ""); world.player!.x = -60; play.wait(0.05); world.player!.x = 0; play.wait(0.05); return get("name"); };
  expect(visit()).toBe("second");
  party.add("Ben");
  expect(world.events.here).toEqual([{ name: "first", about: "", done: false, ready: true }, { name: "second", about: "", done: false, ready: true }]);
  world.events.here; // looking changes nothing
  world.memory.set("name", "");
  world.player!.x = -60;
  play.wait(1 / 60);
  expect(get("name")).toBe("second"); // both are over at once, one after the other
  world.root.find("flag").visible = false;
  expect(world.events.here[0]!.ready).toBe(false);
  world.memory.set("coins", 9);
  party.add("Ann");
  expect(world.events.here[0]!.ready).toBe(false);
});

it("happens once for as long as it should be remembered", async () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } as unknown as Storage;
  const game = { keeper: browserKeeper("test", storage, storage) }, events = Object.fromEntries((["save", "playthrough"] as const).map((once) => [once, one([{ do: "remember", facts: { coins: { add: 1 } } }], { once })]));
  const { play, world } = await start(events, {}, game), saved = world.save(), call = (of: World) => ["save", "playthrough"].map((name) => of.events.call(name));
  expect([call(world), call(world), world.events.here.map(({ done }) => done)]).toEqual([[true, true], [false, false], [true, true]]);
  play.wait(0.05);
  world.prepare({ do: "load", saved });
  play.wait(1);
  expect(call(world)).toEqual([true, false]);
  expect(call((await start(events, {}, { ...game, saved })).world)).toEqual([true, false]);
  expect(call((await start(events, {}, game)).world)).toEqual([true, true]);
});

it("has happened only when all of it is over", async () => {
  const { play, world, get } = await start({ long: one([{ do: "delay", seconds: 1 }], { once: "save", remember: { story: 1 } }) });
  world.events.call("long");
  play.wait(0.5);
  world.go("two", { who: world.player! });
  play.wait(1.5);
  expect([get("story"), world.memory.has("event/long"), world.events.now, world.keysOf]).toEqual([0, false, undefined, "player"]);
});

it("moves, turns and shows people, and puts their looks back afterwards", async () => {
  const { play, world } = await steps([
    { do: "moveTo", who: "ben", to: [140, 30], speed: 200 }, { do: "faceCharacter", who: "ben", other: "player" }, { do: "face", who: "player", to: "up" }, { do: "alpha", who: "lamp", to: 0 },
    { do: "position", who: "lamp", to: [5, 5] }, { do: "fadeIn", who: "lamp", seconds: 0.2 }, { do: "moveTo", who: "lamp", to: "flag", speed: 1000 }, { do: "moveTo", who: "ghost", to: [7, 0] }, { do: "face", who: "ghost", to: "left" },
    { do: "visibility", who: "flag", to: false }, { do: "delay", seconds: 0.5 }, { do: "fadeOut", who: "lamp", seconds: 0.1 }, { do: "speed", who: "ben", to: 33 },
  ]), ben = world.root.find("ben").script(Walk), lamp = world.root.find("house/lamp");
  play.until("the delay", () => world.events.now?.step === 11);
  expect([ben.node.x, ben.node.y, ben.facing, world.player!.script(Walk).facing]).toEqual([expect.closeTo(140, 1), expect.closeTo(30, 1), "left", "up"]);
  expect([lamp.worldPosition, lamp.alpha, world.root.find("flag").visible, log]).toEqual([{ x: expect.closeTo(0, 5), y: expect.closeTo(0, 5) }, 1, false, ["ghost to 7"]]);
  play.until("over", () => !world.events.now);
  expect(world.root.find("ghost").script(Ghost).facing).toBe("left");
  expect([lamp.alpha, ben.facing, ben.speed, world.player!.script(Walk).facing]).toEqual([0, "left", 33, "up"]);
});

it("always arrives, also where nobody can walk", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {}), { play, world } = await steps([{ do: "moveTo", who: "player", to: "wall" }]);
  play.until("over", () => !world.events.now, 5);
  expect([world.player!.x, warn.mock.calls[0]![0]]).toEqual([50, expect.stringContaining('"player" can\'t walk to x 50')]);
  warn.mockRestore();
});

it("waits for a step or not, and for everything at its end", async () => {
  const { play, world, get } = await steps([
    { do: "emote", who: "ben", sign: "question", seconds: 1, sync: false }, { do: "together", steps: [{ do: "delay", seconds: 0.2 }, { do: "delay", seconds: 0.3 }] }, { do: "remember", facts: { story: 7 } },
  ]);
  play.wait(0.25);
  expect(get("story")).toBe(0);
  play.wait(0.1);
  expect([get("story"), log, world.keysOf]).toEqual([7, ["ben question"], "story"]);
  play.wait(0.8);
  expect([log, world.keysOf]).toEqual([["ben question", "sign over"], "player"]);
});

it("can take another way, and leads to another room at its end", async () => {
  const branch: EventFile["steps"][number] = { do: "if", when: { coins: { from: 5 } }, conditions: [{ is: "inParty", who: "Ben" }], then: [{ do: "remember", facts: { name: "then" } }, { do: "scene", room: "two", at: "door" }], else: [{ do: "remember", facts: { name: "else" } }] };
  for (const with_ of [false, true]) {
    const { play, world, get } = await start({ test: one([branch], { remember: { story: 2 } }) });
    if (with_) party.add("Ben");
    world.events.call("test");
    expect([get("name"), get("story"), world.keysOf]).toEqual(with_ ? ["then", 2, "loading"] : ["else", 2, "player"]);
    play.wait(1);
    expect([world.room, world.player!.x]).toEqual(with_ ? ["two", 30] : ["one", 0]);
  }
});

it("jumps, changes, adds and removes, and plays animations and sounds", async () => {
  const { play, world } = await steps([
    { do: "jump", who: "player", to: [20, 0], height: 30, seconds: 0.5 }, { do: "add", scene: "bird", in: "house", at: [5, 0] }, { do: "change", who: "bird", to: { x: 10, turn: 90 }, seconds: 0.2 },
    { do: "animation", who: "flag", play: "wave" }, { do: "remove", who: "bird" }, { do: "sound", play: "bell" }, { do: "music", play: "song", volume: 0.5 }, { do: "delay", seconds: 0.1 }, { do: "music" },
  ]), heard: unknown[] = [];
  world.sound.on("play", ({ sound }) => heard.push(sound));
  expect(world.sheetsNeeded).toContain("bird");
  play.wait(0.25);
  expect(world.player!.worldPosition).toEqual({ x: expect.closeTo(10, 0), y: expect.closeTo(-30, 0) });
  play.wait(0.27);
  expect(world.player!.worldPosition).toEqual({ x: 20, y: 0 });
  play.wait(0.2);
  expect(world.root.find("house/bird")).toMatchObject({ x: expect.closeTo(10, 0), turn: expect.closeTo(90, 0) });
  expect(world.root.find("flag", AnimatedSprite).animation).toBe("wave");
  play.until("the music", () => world.sound.music?.sound === "song");
  expect([heard, world.root.find("house").children.length]).toEqual([["bell"], 1]);
  play.wait(0.2);
  expect([world.sound.music, world.events.now]).toEqual([undefined, undefined]);
});

it("moves the camera and gives it back, shakes it, and colors the room", async () => {
  const { play, world } = await steps([
    { do: "moveCamera", to: "ben", zoom: 2, seconds: 0.5 }, { do: "shakeCamera", seconds: 0.2 }, { do: "tint", to: 0.5, color: "#000040", seconds: 0.2 }, { do: "flash", seconds: 0.2 }, { do: "delay", seconds: 0.2 },
  ]), camera = world.camera!, { screen } = world.stage;
  play.wait(0.25);
  expect([camera.center.x, camera.zoom]).toEqual([expect.closeTo(50, 0), expect.closeTo(1.5, 1)]);
  play.wait(0.35);
  expect(camera.shift).not.toEqual({ x: 0, y: 0 });
  play.wait(0.25);
  expect([screen.color, camera.center.x]).toEqual(["#000040", expect.closeTo(100, 0)]);
  play.wait(0.15);
  expect(screen.color).toBe("#ffffff");
  play.until("over", () => !world.events.now);
  play.wait(0.05);
  expect([screen, camera.follow, camera.zoom, camera.center]).toEqual([{ color: "#000040", alpha: 0.5 }, true, 1, world.player!.worldPosition]);
  world.go("two", { who: world.player! });
  play.wait(1);
  expect(world.stage.screen.alpha).toBe(0);
});

it("does what is in a text when the text gets there, with the speaker", async () => {
  const { play, world, get } = await steps([{ do: "speak", dialogue: "ben" }], { ben: { who: "ben", says: [{ lines: [
    "0123456789@emote{question}0123456789@delay{1}@remember{coins+5} the end", "@sound{bell} @remember{story=3}", "You have @fact{coins}, @fact{name}. me@@home @remember{met}",
  ] }] } });
  const shown = () => world.talk.now?.text;
  play.wait(0.15);
  expect([shown()!.length < 10, log]).toEqual([true, []]);
  play.wait(0.1);
  expect(log).toEqual(["ben question"]);
  play.wait(0.5);
  expect([shown(), get("coins"), play.look().says?.text]).toEqual(["01234567890123456789", 5, "01234567890123456789"]);
  play.wait(1.2);
  expect([shown(), get("coins")]).toEqual(["01234567890123456789 the end", 10]);
  const heard: unknown[] = [];
  world.sound.on("play", ({ sound }) => heard.push(sound));
  play.press("use");
  // The line without words is never seen.
  expect([heard, get("story"), world.talk.now!.line.text, get("met")]).toEqual([["bell"], 3, "You have 5, Kim. me@home", false]);
  play.press("use");
  expect([get("met"), shown()]).toEqual([true, "You have 5, Kim. me@home"]);
});

it("does everything in a text also for someone who is in a hurry, and nothing after it is cancelled", async () => {
  const dialogues = { ben: { who: "ben", says: [{ lines: ["Hm @delay{9}@remember{coins+1} well @remember{story=4}"] }] } };
  const { play, world, get } = await steps([{ do: "speak", dialogue: "ben" }], dialogues);
  play.wait(0.2);
  play.press("use");
  expect([get("coins"), get("story"), world.talk.now!.whole]).toEqual([6, 4, true]);
  const other = await steps([{ do: "speak", dialogue: "ben" }], dialogues);
  other.play.wait(0.2);
  other.world.go("two", { who: other.world.player! });
  other.play.wait(1);
  expect([other.get("coins"), other.world.keysOf]).toEqual([5, "player"]);
});

it("lets a command of the game take over in the middle of a text, and come back", async () => {
  let close = () => {};
  class Shop extends commandWith({}) {
    static override readonly inText = () => ({});
    *run(stage: World["stage"]): Steps { const keys = stage.takeKeys("shop"); yield (then) => { close = () => { keys.release(); then(); }; }; }
  }
  const { play, world } = await start({ test: one([{ do: "speak", dialogue: "ann" }]) }, { ann: { who: "ann", says: [{ lines: ["Have a look@shop", "Bye"] }] } }, { commands: { ...more.commands, shop: Shop } });
  world.events.call("test");
  play.wait(1);
  expect(world.keysOf).toBe("shop");
  play.press("use");
  expect(world.talk.now!.line.text).toBe("Have a look");
  close();
  expect(hear(play)).toEqual(["Have a look", "Bye"]);
  expect(world.keysOf).toBe("player");
});

it("is the same again in a recording", async () => {
  const events = { go: one([{ do: "moveTo", who: "player", to: [-20, 20] }, { do: "shakeCamera", seconds: 0.3 }, { do: "dialogue", who: "ben", lines: ["Oh@emote{surprise}!"] }, { do: "scene", room: "two" }], { starts: { on: "walkInto", area: "bridge" } }) };
  const { play, world } = await start(events);
  play.hold("left", 1);
  hear(play);
  play.wait(1);
  const again = await Game.replay(options(events), readRecording(JSON.stringify(play.recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.room, again.player!.x]).toEqual([undefined, "two", world.player!.x]);
});

it("says what is wrong in a file when the game starts, and where", async () => {
  const wrong = (event: object, dialogues = {}) => expect(start({ test: { ...one([{ do: "delay", seconds: 1 }]), ...event } }, dialogues)).rejects, step = (one: object, ...rest: object[]) => wrong({ steps: [one, ...rest] });
  await wrong({ room: "three" }).toThrow('event test, room: there is no scene "three"');
  await wrong({ starts: undefined }).toThrow('it needs "starts"');
  await wrong({ starts: { on: "fly" } }).toThrow('event test, starts: there is no trigger "fly". There is "enter"');
  await wrong({ starts: { on: "walkInto", area: "brigde" } }).toThrow('event test, starts (walkInto), area: there is no "brigde" in this room');
  await wrong({ when: { stroy: 1 } }).toThrow('event test, when: there is no fact "stroy"');
  await wrong({ remember: { story: "x" } }).toThrow("expected something like 0");
  await wrong({ conditions: [{ is: "inParty" }] }).toThrow('event test, conditions, 1 (inParty): it needs "who": text');
  await wrong({ once: "never" }).toThrow("event test, once");
  await wrong({ steps: [] }).toThrow("nothing happens in it");
  await step({ seconds: 1 }).toThrow('event test, step, 1: it needs "do"');
  await step({ do: "delay" }).toThrow('event test, step, 1 (delay): it needs "seconds": seconds');
  await step({ do: "delay", seconds: 1, who: "ben" }).toThrow('"who" is not something it has. It has do, seconds, sync');
  await step({ do: "face", who: "miler", to: "left" }).toThrow('there is no "miler" in this room. There is "player"');
  await step({ do: "face", who: "ben", to: "north" }).toThrow("isn't a direction");
  await step({ do: "emote", who: "ben", sign: "joy" }).toThrow('expected "question" or "surprise", not "joy"');
  await step({ do: "if", then: [{ do: "sound", play: "bel" }] }).toThrow('step, 1 (if), then, 1 (sound), play: there is no sound "bel"');
  await step({ do: "scene", room: "two" }, { do: "delay", seconds: 1 }).toThrow("has to be the last step");
  await step({ do: "dialogue", lines: ["Hi @emote{joy}"] }).toThrow('lines, 1, text, @emote{joy} (emote), sign: expected "question"');
  const says = (...lines: unknown[]) => wrong({}, { ben: { who: "ben", says: [{ lines }] } });
  await says("Hi @wave").toThrow('dialogue ben, says, 1, lines, 1, text, @wave (an @ that is only a letter is written @@): there is no command "wave"');
  await says("Hi @moveTo{3}").toThrow("this command can't be in a text");
  await says("Hi @delay{soon}").toThrow("expected a number");
  await says("Hi @fact{coin}").toThrow('there is no fact "coin"');
  await expect(start({}, {}, { commands: { delay: Emote } })).rejects.toThrow('there already is a command "delay"');
  const { play, world } = await steps([{ do: "delay", seconds: 0.1 }, { do: "animation", who: "house", play: "x" }, { do: "delay", seconds: 1 }]);
  expect(() => play.wait(1)).toThrow('event test, step 2: "house" has no AnimatedSprite');
  play.wait(0.1);
  expect([world.keysOf, world.events.now]).toEqual(["player", undefined]);
});

it("can tell an editor or an AI what can be written", async () => {
  const { world } = await start({}), all = describe(world.kinds);
  expect(all.commands.emote).toEqual({ who: { kind: "someone or something in the room", optional: false }, sign: { kind: '"question" or "surprise"', optional: false }, seconds: { kind: "seconds", optional: true } });
  expect([Object.keys(all.triggers), all.conditions.inParty, InParty.prototype instanceof Condition]).toEqual([["enter", "reached", "walkInto", "use", "talk", "dialogue", "called"], { who: { kind: "text", optional: false } }, true]);
});

it("gives the keys back when someone is sent somewhere else, and doesn't put them where they were going before", async () => {
  const { play, world } = await steps([{ do: "moveTo", who: "ben", to: [140, 0], sync: false }, { do: "delay", seconds: 0.1 }, { do: "moveTo", who: "ben", to: [100, 30] }]);
  play.until("over", () => !world.events.now, 5);
  play.wait(0.2);
  const ben = world.root.find("ben");
  expect([ben.x, ben.y, world.keysOf]).toEqual([expect.closeTo(100, 1), expect.closeTo(30, 1), "player"]);
});
