import { expect, it, vi } from "vitest";
import type { NodeFile, ProjectFile, TalkFile, TalkOptions } from ".";
import { Play, Script, Walk, World, type Recording } from ".";

/** Talks when `use` is pressed. What it says is set by the test. */
class Ben extends Script {
  static says: TalkOptions = { lines: ["Hello"] };
  static heard: string[] = [];
  override ready() { this.world.keys.on("press", (key) => { Ben.heard.push(key); if (key === "use") this.talk(Ben.says); }); }
}
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "down", "left", "right"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const scene: NodeFile = { children: [
  { kind: "Camera" }, { name: "ben", scripts: { Ben: {} } },
  { kind: "Character", name: "player", scripts: { Walk: {} }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }] },
] };
const project = (talk?: TalkFile): ProjectFile => ({
  sheets: { dot: { image: "dot" } }, animations: { person: looks }, scenes: { one: scene, two: scene },
  sounds: { pen: { file: "pen" }, tick: { file: "tick" }, page: { file: "page" } }, ...(talk && { talk }),
});
const scripts = { Walk, Ben };
async function start(says: TalkOptions, talk?: TalkFile) {
  Object.assign(Ben, { says, heard: [] });
  return Play.start({ project: project(talk), scripts, start: "one", seed: 1 });
}

it("shows a line letter by letter, and all of it after a key", async () => {
  const play = await start({ who: "Ben", lines: ["Hello there, friend", { text: "Bye", who: "Ann" }] });
  play.press("use");
  expect(play.look().says).toEqual({ who: "Ben", text: "", whole: false });
  play.wait(0.1);
  expect(play.look().says).toEqual({ who: "Ben", text: "Hello", whole: false });
  play.press("use");
  expect(play.look().says).toEqual({ who: "Ben", text: "Hello there, friend", whole: true });
  play.press("use");
  play.wait(1);
  expect(play.look().says).toEqual({ who: "Ann", text: "Bye", whole: true });
  play.press("use");
  expect([play.look().says, play.world.talk.open]).toEqual([undefined, false]);
});

it("takes an answer, and the next conversation can follow at once", async () => {
  const then = vi.fn(function (this: void) { });
  const play = await start({ lines: ["Tea?"], choices: ["Yes", "No", "Later"], then });
  play.press("use");
  play.press("down"); // too early
  play.wait(1);
  expect(play.look().says).toEqual({ text: "Tea?", whole: true, choices: ["Yes", "No", "Later"], chosen: 0 });
  play.press("up");
  expect(play.look().says!.chosen).toBe(2);
  play.press("down");
  play.press("down");
  then.mockImplementation(() => play.world.root.find("ben").script(Ben).talk({ lines: ["Good"] }));
  play.press("use");
  expect(then.mock.calls).toEqual([[1]]);
  expect(play.world.talk.now!.line.text).toBe("Good");
});

it("keeps the player and everyone else from hearing keys", async () => {
  const play = await start({ lines: ["Hello"] });
  play.press("use");
  const { x } = play.look().player!;
  play.hold("right", 0.5);
  expect([play.look().player!.x, Ben.heard]).toEqual([x, ["use"]]);
  play.press("use");
  play.hold("right", 0.5);
  expect(play.look().player!.x).toBeGreaterThan(x + 40);
  expect(Ben.heard).toEqual(["use", "right"]);
});

it("ends without an answer when its node is removed, or the room changes", async () => {
  for (const end of [(world: World) => world.root.find("ben").remove(), (world: World) => world.go("two")]) {
    const then = vi.fn(), play = await start({ lines: ["Hello"], then });
    play.press("use");
    end(play.world);
    expect([play.world.talk.open, then.mock.calls.length]).toEqual([false, 0]);
  }
});

it("can be cancelled, but only while it is the one that is open", async () => {
  const play = await start({ lines: ["Hello"] }), ben = play.world.root.find("ben").script(Ben);
  const cancel = ben.talk({ lines: ["First"] });
  expect(() => ben.talk({ lines: ["Second"] })).toThrow('someone is talking already: "First"');
  cancel();
  ben.talk({ lines: ["Second"] });
  cancel();
  expect(play.world.talk.now!.line.text).toBe("Second");
});

it("refuses a conversation without words", async () => {
  const play = await start({ lines: ["Hello"] }), ben = play.world.root.find("ben").script(Ben);
  expect(() => ben.talk({ lines: [] })).toThrow("at least one line");
  expect(() => ben.talk({ lines: ["Hello", " "] })).toThrow("is empty");
  expect(play.world.talk.open).toBe(false);
});

it("sounds like a pen while it writes, and ticks", async () => {
  const play = await start({ lines: ["Tea?"], choices: ["Yes", "No"] }, { sounds: { write: "pen", move: "tick", next: "page" } }), played: string[] = [];
  play.world.sound.on("play", ({ sound }) => played.push(sound));
  play.press("use");
  expect(play.look().hears).toEqual(["pen"]);
  play.wait(1);
  expect(play.look().hears).toEqual([]);
  play.press("down");
  play.press("use");
  expect(played).toEqual(["tick", "page"]);
});

it("is in a recording, which notices when someone says something else", async () => {
  const play = await start({ lines: ["Hello there", "Tea?"], choices: ["Yes", "No"] });
  play.press("use");
  play.wait(2);
  play.press("use");
  play.wait(2);
  play.press("down");
  const recording: Recording = play.recording;
  const again = async () => {
    const world = await World.replay({ project: project(), scripts }, recording);
    while (world.replaying) world.update(0);
    return world;
  };
  const same = await again();
  expect([same.differs, same.talk.now!.chosen]).toEqual([undefined, 1]);
  Ben.says = { lines: ["Hello there!", "Tea?"], choices: ["Yes", "No"] };
  expect((await again()).differs).toBeGreaterThan(0);
});

it("says where the look of conversations is wrong in the project", async () => {
  const open = (talk: unknown) => World.open({ project: project(talk as TalkFile), start: "one", scripts });
  await expect(open({ colour: "#000000" })).rejects.toThrow('talk: "colour" is not something it has');
  await expect(open({ color: "red" })).rejects.toThrow("talk, color: expected a color");
  await expect(open({ portraitLift: "high" })).rejects.toThrow("talk, portraitLift");
  await expect(open({ size: 0 })).rejects.toThrow("talk, size");
  await expect(open({ frame: { image: "frame" } })).rejects.toThrow("talk, frame, edge");
  await expect(open({ sounds: { write: "pencil" } })).rejects.toThrow('talk, sounds, write: there is no sound "pencil"');
});
