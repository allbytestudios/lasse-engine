import { expect, it } from "vitest";
import type { NodeFile, ProjectFile, Steps, StoryOptions } from ".";
import { Character, Play, Script, Walk, World } from ".";

const log: unknown[] = [];
/** Whatever a test wants to happen, it starts when `use` is pressed. */
class Teller extends Script {
  static tells: (this: Teller) => Steps;
  static options: StoryOptions = {};
  heard = 0;
  get player() { return this.world.root.find("player", Character).script(Walk); }
  get ben() { return this.world.root.find("ben", Character).script(Walk); }
  override ready() { this.world.keys.on("press", (key) => { this.heard++; if (key === "use") this.story(Teller.tells, Teller.options); }); }
}
const looks = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "dot", frames: [0] }])));
const person = (name: string, x: number, walk = {}): NodeFile =>
  ({ kind: "Character", name, x, scripts: { Walk: walk }, children: [{ kind: "AnimatedSprite", name: "body", animations: "person" }, { kind: "Shape", circle: 4 }] });
const room: NodeFile = { children: [
  { name: "teller", scripts: { Teller: {} } }, person("ben", 100, { player: false }), person("player", 0),
  { kind: "Solid", name: "wall", x: 50, y: 0, children: [{ kind: "Shape", box: [10, 60] }] },
] };
const project: ProjectFile = { sheets: { dot: { image: "dot" } }, animations: { person: looks }, scenes: { one: room, two: room } };
const scripts = { Walk, Teller };
async function start(tells: typeof Teller.tells, options: StoryOptions = {}) {
  Object.assign(Teller, { tells, options });
  log.length = 0;
  const play = await Play.start({ project, scripts, start: "one", seed: 1 });
  return { play, teller: play.world.root.find("teller").script(Teller), player: play.world.player!, ben: play.world.root.find("ben", Character) };
}

it("waits for each step, and hears what it ended with", async () => {
  const { play } = await start(function* () {
    log.push("begins");
    yield 0.5;
    log.push(play.world.time);
    log.push(yield (then) => this.talk({ lines: ["Tea?"], choices: ["Yes", "No"], then }));
    log.push(yield [(then) => then("a"), (then) => void this.after(0.2, () => then("b")), 0.1]);
    for (let i = 0; i < 20_000; i++) yield (then) => then();
    log.push("ends");
  }, { then: () => log.push("then") });
  play.press("use");
  expect(log).toEqual(["begins"]);
  const from = play.world.time;
  play.wait(0.6);
  expect(log[1]).toBeCloseTo(from + 0.5, 1);
  play.wait(1);
  play.press("down");
  play.press("use");
  expect(log.slice(2)).toEqual([1]);
  play.wait(0.3);
  expect(log.slice(3)).toEqual([["a", "b", undefined], "ends", "then"]);
  expect(play.world.stories.open).toBe(false);
});

it("keeps the player from doing something else, unless it is free", async () => {
  for (const free of [false, true]) {
    const { play, player, teller } = await start(function* () { yield 1; }, { free });
    play.press("use");
    play.press("up");
    play.hold("left", 0.5);
    expect([player.x < -20, teller.heard > 1]).toEqual([free, free]);
    play.wait(1);
    play.hold("left", 0.5);
    expect(player.x).toBeLessThan(-20);
  }
});

it("lets people walk by themselves, around what is in the way", async () => {
  const { play, player, ben } = await start(function* () {
    log.push(yield (then) => this.player.to({ x: 90, y: 0 }, { then }));
    log.push(yield (then) => this.ben.to({ x: 130, y: 40 }, { speed: 50, then }));
    this.ben.face("left");
  });
  play.press("use");
  play.wait(0.1);
  expect(player.script(Walk).walking).toBe(true);
  expect(player.find("body")).toMatchObject({ animation: "walk-upRight" });
  play.wait(1.5);
  expect([player.x, player.y, log]).toEqual([expect.closeTo(90, 2), expect.closeTo(0, 2), [true]]);
  expect(player.find("body")).toMatchObject({ animation: "stand-downRight" });
  play.wait(1);
  expect([ben.x, ben.y, log]).toEqual([expect.closeTo(130, 2), expect.closeTo(40, 2), [true, true]]);
  expect(ben.find("body")).toMatchObject({ animation: "stand-left" });
  // The keys move only the player.
  expect(play.world.player).toBe(player);
  play.hold("down", 0.3);
  expect(ben.y).toBeCloseTo(40, 2);
  expect(player.y).toBeGreaterThan(20);
});

it("says when they can't get there, and goes through things if it has to", async () => {
  const { play, player } = await start(function* () {
    log.push(yield (then) => this.player.to({ x: 50, y: 0 }, { then }));
    log.push(this.player.node.x);
    log.push(yield (then) => this.player.to({ x: 50, y: 0 }, { near: 20, then }));
    log.push(yield (then) => this.player.to({ x: 50, y: 0 }, { through: true, then }));
  });
  play.press("use");
  play.wait(3);
  expect(log).toEqual([false, 0, true, true]);
  expect([player.x, player.y]).toEqual([expect.closeTo(50, 6), 0]);
});

it("gives up when something new is in the way", async () => {
  const { play, player } = await start(function* () { log.push(yield (then) => this.player.to({ x: -100, y: 0 }, { then })); });
  play.press("use");
  play.wait(0.2);
  play.world.prepare({ do: "set", node: "wall", values: { x: -50 } });
  play.wait(2);
  expect(log).toEqual([false]);
  expect(player.x).toBeCloseTo(-41, 0);
});

it("is over when its node or the room is gone, and nothing goes on", async () => {
  for (const end of ["node", "room", "cancel", "itself"]) {
    let cancel = () => {};
    const { play, teller, player } = await start(function* () { yield 9; });
    cancel = teller.story(function* () {
      try {
        if (end === "itself") this.node.remove();
        yield [0.3, (then) => this.player.to({ x: -100, y: 0 }, { then })];
        log.push("goes on");
      } finally { log.push("cleaned up"); }
    }, { then: () => log.push("then") });
    play.wait(0.1);
    if (end === "node") teller.node.remove();
    else if (end === "room") play.world.go("two");
    else cancel();
    const { x } = player;
    play.wait(2);
    expect([end, log.splice(0)]).toEqual([end, ["cleaned up"]]);
    if (end !== "room") expect(player.x).toBe(x);
    expect(play.world.stories.open).toBe(false);
  }
});

it("is the same again in a recording", async () => {
  const { play } = await start(function* () {
    yield (then) => this.player.to({ x: 90, y: 0 }, { then });
    yield (then) => this.talk({ lines: ["Hello"], then });
    yield (then) => this.tween(this.ben.node, { alpha: 0 }, 0.3, { then });
  });
  play.press("use");
  play.wait(2);
  play.press("use");
  play.press("use");
  play.wait(1);
  const again = await World.replay({ project, scripts }, play.world.recording);
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.player!.x, again.root.find("ben").alpha]).toEqual([undefined, play.world.player!.x, 0]);
});

it("refuses what makes no sense, with a clear message", async () => {
  const { teller, player } = await start(function* () { yield 1; });
  expect(() => player.script(Walk).to({ x: NaN, y: 0 })).toThrow('"player" can\'t walk to x NaN, y 0');
  expect(() => player.script(Walk).to({ x: 1, y: 0 }, { speed: 0 })).toThrow("can't walk with a speed of 0");
  expect(() => teller.story(function* () { yield "soon" as never; })).toThrow("a story can wait for seconds");
  expect(teller.world.stories.open).toBe(false);
});

it("goes on when what it waits for is cut off", async () => {
  const cut: [string, (then: () => void, play: Play, ben: Character, teller: Teller) => () => void, (play: Play, ben: Character, teller: Teller) => void][] = [
    ["a tween of someone who is removed", (then, _, ben, teller) => teller.tween(ben, { alpha: 0 }, 5, { then }), (_, ben) => ben.remove()],
    ["a tween that another one takes over", (then, _, ben, teller) => teller.tween(ben, { alpha: 0 }, 5, { then }), (_, ben, teller) => void teller.tween(ben, { alpha: 1 }, 5)],
    ["a walk of someone who is removed", (then, _, ben) => ben.script(Walk).to({ x: 300, y: 0 }, { then }), (_, ben) => ben.remove()],
    ["a walk that another one replaces", (then, _, ben) => ben.script(Walk).to({ x: 300, y: 0 }, { then }), (_, ben) => void ben.script(Walk).to({ x: 100, y: 50 })],
    ["a conversation of someone who is removed", (then, _, ben) => ben.script(Walk).talk({ lines: ["Hello"], then }), (_, ben) => ben.remove()],
  ];
  for (const [what, begin, end] of cut) {
    const { play, ben, teller } = await start(function* () {
      log.push(yield (then) => begin(then, play, ben, teller));
      log.push("on");
    });
    play.press("use");
    play.wait(0.5);
    expect([what, log]).toEqual([what, []]);
    end(play, ben, teller);
    expect([what, log]).toEqual([what, []]); // not in the middle of whatever did it
    play.wait(0.1);
    expect([what, log.slice(1), log[0] || false, play.world.stories.open]).toEqual([what, ["on"], false, false]);
  }
});

it("calls nobody who was removed as well, or is in another room now", async () => {
  const { play, ben, teller } = await start(function* () {});
  let called = 0;
  const then = () => void called++;
  teller.tween(ben, { alpha: 0 }, 5, { then });
  ben.script(Walk).tween(teller.node as never, { x: 50 } as never, 5, { then });
  ben.remove();
  teller.node.remove();
  play.wait(0.5);
  expect(called).toBe(0);
  play.world.player!.script(Walk).to({ x: -300, y: 0 }, { then });
  play.world.go("two");
  play.wait(3);
  expect([called, play.world.room]).toEqual([0, "two"]);
});
