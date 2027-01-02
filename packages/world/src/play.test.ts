import { expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Area } from "./nodes";
import { Play, PlayError } from "./play";
import { readRecording, type Recording } from "./recording";
import { Script } from "./script";
import { Walk } from "./walk";
import { World } from "./world";

/** Leads to the other room, and notes it. */
class Exit extends Script {
  to = "";
  override ready() { this.node.find("reach", Area).on("enter", (who) => this.world.go(this.to, { at: "middle", who })); }
}
/** Gives a coin now and then, by chance, and opens when it is used. */
class Chest extends Script {
  open = false;
  coins = 0;
  override ready() {
    this.open = this.world.memory.get(this.key) === true;
    this.every(0.3, () => { if (this.world.random.chance(0.5)) this.node.x += this.world.random.between(-1, 1); });
    this.world.keys.on("press", (key) => { if (key === "use") this.world.memory.set(this.key, (this.open = true)); });
  }
}
const box = (width: number, height: number): NodeFile => ({ kind: "Shape", box: [width, height] });
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "down", "left", "right", "upLeft", "upRight", "downLeft", "downRight"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const room = (to: string): NodeFile => ({ children: [
  { name: "middle" }, { kind: "Camera" },
  { name: "chest", y: -50, scripts: { Chest: {} }, children: [{ kind: "Sprite", name: "picture", sheet: "dot" }, { kind: "Sprite", name: "secret", sheet: "dot", visible: false }] },
  { name: "exit", x: 200, scripts: { Exit: { to } }, children: [{ kind: "Area", name: "reach", children: [box(20, 200)] }] },
] });
const player: NodeFile = { kind: "Character", name: "player", scripts: { Walk: {} }, children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "person" }] };
const project: ProjectFile = { sheets: { dot: { image: "dot" } }, animations: { person: looks }, scenes: { one: { children: [...(room("two").children as NodeFile[]), player] }, two: room("one") } };
const scripts = { Exit, Chest, Walk };
const start = (more = {}) => Play.start({ project, scripts, start: "one", seed: "test", ...more });

/** Plays it all again without a player, and gives the same facts. */
async function again(recording: Recording, other = project) {
  const world = await World.replay({ project: other, scripts }, readRecording(JSON.stringify(recording)));
  while (world.replaying) world.update(0);
  return world;
}

async function aGame() {
  const play = await start();
  play.wait(1);
  play.press("use");
  play.hold(["right", "up"], 0.5);
  play.hold("right", { what: "in the other room", until: () => play.world.room === "two" });
  play.until("ready", () => play.look().ready);
  play.hold("left", 0.4);
  return play;
}

it("plays with keys, and sees what a player sees", async () => {
  const play = await aGame(), look = play.look();
  expect([look.room, look.ready, look.sees.map(({ node }) => node)]).toEqual(["two", true, ["chest/picture", "player/body"]]);
  expect(look.sees[1]).toMatchObject({ shows: "walk-left", onScreen: true });
  expect(look.player!.x).toBeLessThan(-30);
  expect(play.world.memory.get("one/chest")).toBe(true);
  expect(play.inside().find(({ node }) => node === "chest/secret")).toMatchObject({ kind: "Sprite", visible: false });
  expect(play.inside().find(({ node }) => node === "player")!.scripts).toMatchObject({ Walk: { speed: 100 } });
});

it("plays a recording again exactly, and can go on from there", async () => {
  const play = await aGame(), { recording } = play;
  const world = await again(recording);
  expect([world.differs, world.steps, world.recording]).toEqual([undefined, play.world.steps, recording]);
  // Going on gives the same as if it had never stopped.
  world.update(1 / 60);
  play.wait(1 / 60);
  expect(world.recording).toEqual(play.recording);
});

it("says where a changed game differs from its recording", async () => {
  const { recording } = await aGame();
  const slower = structuredClone(project);
  (slower.scenes.one!.children as NodeFile[]).at(-1)!.scripts = { Walk: { speed: 90 } };
  expect((await again(recording, slower)).difference).toEqual({ step: 60, looks: false, values: [{ what: "player, Walk.speed", expected: 100, came: 90 }] });
  const { notes: _, ...older } = recording;
  expect((await again(older, slower)).differs).toBe(120); // he begins to walk after step 61
  expect((await again({ ...recording, seed: "other" })).differs).toBe(60);
});

it("records what is prepared, before, between and after the steps", async () => {
  const play = await start({ memory: { "one/chest": true } });
  expect(play.inside().find(({ node }) => node === "chest")!.scripts).toMatchObject({ Chest: { open: true } });
  play.prepare({ do: "set", node: "player", values: { x: 50, scripts: { Walk: { speed: 200 } } } });
  play.hold("left", 0.5);
  expect(play.look().player!.x).toBeCloseTo(-50, 0);
  play.prepare({ do: "go", room: "two", at: "middle" });
  play.wait(1);
  play.prepare({ do: "remember", key: "coins", value: [1, 2] });
  play.prepare({ do: "set", node: "player", values: { y: 30 } });
  const world = await again(play.recording);
  expect([world.differs, world.memory.get("coins"), world.player!.y, world.recording]).toEqual([undefined, [1, 2], 30, play.recording]);
});

it("refuses changes that make no sense", async () => {
  const play = await start();
  const set = (values: any, node = "player") => () => play.prepare({ do: "set", node, values });
  expect(set({ x: "5" })).toThrow("expected a number");
  expect(set({ speed: 5 })).toThrow("not something it has");
  expect(set({ name: "x" })).toThrow("can't be changed");
  expect(set({ scripts: { Exit: {} } })).toThrow("has no script Exit");
  expect(set({}, "nobody")).toThrow("nobody");
  expect(() => play.prepare({ do: "go", room: "nowhere" })).toThrow("nowhere");
  expect(() => play.press("jump")).toThrow('no key for "jump"');
  expect(play.recording.entries).toEqual([]);
});

it("fails with the moment and the recording", async () => {
  const play = await start();
  const error = (() => { try { play.until("the player is far away", () => false, 1); } catch (error) { return error as PlayError; } })()!;
  expect(error).toBeInstanceOf(PlayError);
  expect(error.message).toBe('After 1 seconds still not: the player is far away (step 60, 1 s, in "one", player at 0, 0)');
  expect((await again(error.recording)).steps).toBe(60);
  expect(() => play.check("it rains", false)).toThrow("Not so: it rains");
});

it("reads only recordings that are whole", async () => {
  const { recording } = await start(), read = (more: object) => () => readRecording(JSON.stringify({ ...recording, ...more }));
  expect(() => readRecording("{")).toThrow("JSON");
  expect(read({ recording: 2 })).toThrow("version 2");
  expect(read({ entries: [[0, "jump", "x"]] })).toThrow("no kind");
  expect(read({ steps: 5, entries: [[3, "up", "a"], [2, "up", "a"]] })).toThrow("entry 2");
  expect(read({ extra: 1 })).toThrow("extra");
});
