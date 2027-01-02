import { openWithoutPage, type Action, type Entry, type Playable, type Sight } from "@lasse-engine/interface";
import { checkRecording, Area, Script, Walk, type NodeFile, type ProjectFile } from "@lasse-engine/world";
import { expect, it } from "vitest";
import { describeTour, explore, type Goal } from "./explore";
import { suspectOf } from "./suspect";

// A small game: a key is in the chest of the cellar, and with it the gate of the yard opens. Ben knows where it is. Each test plants one mistake in it.
class Chest extends Script {
  broken = false;
  override ready() {
    this.offer({ does: "open", can: () => !this.world.memory.get("key") || "it is empty", then: () => {
      if (this.broken) throw new Error("the chest has no lid");
      this.world.memory.set("key", true);
      this.talk({ lines: ["A key!"] });
    } });
  }
}
class Ben extends Script {
  endless = false;
  override ready() { this.offer({ does: "talk", then: () => this.ask() }); }
  private ask() { this.talk({ who: "Ben", lines: ["The gate is locked. Do you know where the key is?"], choices: ["Yes", "No"], then: (n) => { if (n === 1 || this.endless) this.talk({ who: "Ben", lines: ["In the cellar."], then: () => { if (this.endless) this.ask(); } }); } }); }
}
class Door extends Script {
  to = "";
  locked = false;
  override ready() { this.offer({ does: `to ${this.to}`, by: "enter", area: this.node.find("entry", Area), can: () => !this.locked || this.world.memory.get("key") === true || "it is locked", then: (who) => this.world.go(this.to, { at: `from-${this.world.room}`, who }) }); }
}
const scripts = { Walk, Chest, Ben, Door };
const frames = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "s", frames: [0] }])));
const person: NodeFile = { kind: "Character", name: "hero", children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "p", play: "stand-down" }], scripts: { Walk: {} } };
const wall = (name: string, x: number, y: number, width: number, height: number): NodeFile => ({ kind: "Solid", name, x, y, children: [{ kind: "Shape", box: [width, height] }] });
const thing = (name: string, script: string, x: number, y: number, more = {}): NodeFile => ({ name, x, y, scripts: { [script]: more }, children: [{ kind: "Solid", children: [{ kind: "Shape", box: [20, 12] }] }, { kind: "Area", name: "reach", children: [{ kind: "Shape", box: [44, 40] }] }] });
const door = (name: string, to: string, x: number, y: number, more = {}): NodeFile => ({ name, x, y, scripts: { Door: { to, ...more } }, children: [{ kind: "Area", name: "entry", children: [{ kind: "Shape", box: [30, 12] }] }] });
const around = [wall("top", 0, -160, 400, 20), wall("low", 0, 160, 400, 20), wall("left", -200, 0, 20, 340), wall("right", 200, 0, 20, 340)];

function game({ chest = {}, ben = {}, yard = [], cellar = [door("stairs", "yard", 0, 140)] }: { chest?: object; ben?: object; yard?: NodeFile[]; cellar?: NodeFile[] } = {}) {
  return { scripts, start: "yard", seed: "a", build: { game: "1" }, project: {
    sheets: { s: { image: "s" } }, animations: { p: frames }, scenes: {
      yard: { children: [...around, person, thing("ben", "Ben", -120, 60, ben), door("trapdoor", "cellar", 120, 100), { name: "from-cellar", x: 120, y: 60 }, door("gate", "meadow", 0, -140, { locked: true }), { name: "from-meadow", y: -100 }, ...yard] },
      cellar: { children: [...around, person, { name: "from-yard", y: 100 }, thing("chest", "Chest", 120, -80, chest), ...cellar] },
      meadow: { children: [...around, person, { name: "from-yard", y: 100 }, door("back", "yard", 0, 140)] },
    } } as unknown as ProjectFile };
}
const goals: Goal[] = [{ name: "outside", reached: ({ room }) => room === "meadow" }];

it("finds its way through a game that it doesn't know", async () => {
  const played = await openWithoutPage(game()), tour = await explore(played, { goals });
  expect([tour.end, tour.reached.map(({ goal }) => goal), tour.missed, tour.findings]).toEqual(["every goal", ["outside"], [], []]);
  expect(tour.actions).toBeLessThan(25);
  expect(tour.done).toContain("cellar: chest, open");
  expect(describeTour(tour)).toContain("Reached after");
  // What it did is a recording like any other.
  expect(await checkRecording(game(), played.recording)).toMatchObject({ verdict: "same", build: "same" });
});

it("does everything once, and then says that nothing new comes", async () => {
  for (const seed of [1, 2, 3]) {
    const tour = await explore(await openWithoutPage(game()), { seed });
    expect([tour.end, [...tour.rooms].sort(), tour.left, tour.findings]).toEqual(["nothing new", ["cellar", "meadow", "yard"], [], []]);
  }
});

it("takes the same turns with the same seed", async () => {
  const tours = await Promise.all([5, 5].map(async (seed) => explore(await openWithoutPage(game()), { seed })));
  expect(tours[0]).toEqual(tours[1]);
});

it("finds the mistake in a broken game", async () => {
  const tourOf = async (more: Parameters<typeof game>[0]) => explore(await openWithoutPage(game(more)), { goals });
  const broken = await tourOf({ chest: { broken: true } });
  expect([broken.end, broken.missed, broken.findings]).toMatchObject(["the game", ["outside"], [{ what: "error", room: "cellar", about: "the chest has no lid" }]]);
  expect(broken.findings[0]!.after.at(-1)).toEqual({ do: "use", thing: "chest", does: "open" });
  // The cellar has no stairs. Once the chest is empty, there is nothing to do in it.
  expect((await tourOf({ cellar: [] })).findings).toMatchObject([{ what: "stuck", room: "cellar", about: expect.stringContaining("it is empty") }]);
  // Here something can still be done, and it doesn't help.
  expect((await tourOf({ cellar: [thing("ghost", "Ben", -120, 60)] })).findings).toMatchObject([{ what: "no way out", room: "cellar" }]);
  expect((await tourOf({ ben: { endless: true } })).findings).toMatchObject([{ what: "endless talk", room: "yard" }]);
  const walled = await tourOf({ cellar: [door("stairs", "yard", 0, 140), wall("a", 130, -40, 130, 10), wall("b", 70, -90, 10, 120)] });
  expect(walled.findings).toMatchObject([{ what: "out of reach", room: "cellar", about: expect.stringContaining("cellar: chest, open") }]);
  expect(walled.missed).toEqual(["outside"]);
});

/** Plays back answers, without a game. */
function pretend(sights: Partial<Sight>[], act: (command: Action) => object = () => ({ ok: true })): Playable & { asked: Action[] } {
  const asked: Action[] = [], now = () => sights[Math.min(asked.length, sights.length - 1)]!, log: Entry[] = [];
  return {
    asked,
    look: () => ({ step: asked.length * 60, time: asked.length, room: "a", ready: true, keys: "player", sees: [], hears: [], can: [], buttons: [], state: { step: 0, time: 0, room: "a", ready: true, keys: "player", holder: "program" }, ...now() }) as Sight,
    act: (command) => (asked.push(command), act(command) as { ok: boolean }),
    ask: () => ({ ok: false }),
    since: () => ({ entries: log, last: 0 }),
  };
}

it("judges only what it is told, without a game", async () => {
  const chest = { thing: "chest", does: "open", by: "use", x: 0, y: 0, now: true, near: false, way: true } as const;
  expect((await explore(pretend([{ can: [chest] }], () => ({ ok: false, why: "no effect" })))).findings).toMatchObject([{ what: "no effect", about: "a: chest, open" }]);
  expect((await explore(pretend([{ can: [chest] }], () => ({ ok: false, over: false })))).findings).toMatchObject([{ what: "hangs" }]);
  expect((await explore(pretend([{}]))).findings).toMatchObject([{ what: "stuck", about: "there is nothing to do here" }]);
  const many = pretend([{ can: [chest] }]);
  expect([(await explore(many, { most: 5 })).end, many.asked.length]).toEqual(["enough", 5]);
});

it("names the layer where the search should begin", async () => {
  const layerOf = async (more: Parameters<typeof game>[0], given = goals) => (await explore(await openWithoutPage(game(more)), { goals: given })).findings.map(({ what, suspect }) => [what, suspect.layer]);
  expect(await layerOf({ chest: { broken: true } })).toEqual([["error", "game"]]);
  // The game is fine, and what was given along for it isn't.
  expect(await layerOf({}, [{ name: "odd", reached: (sight) => (sight.views!.fight as { won: boolean }).won }])).toEqual([["bad goal", "data"]]);

  const chest = { thing: "chest", does: "open", by: "use", x: 0, y: 0, now: true, near: false, way: true } as const, before = { can: [chest] } as unknown as Sight;
  const use: Action = { do: "use", thing: "chest" }, own: Action = { do: "game", action: "heal" };
  const layer = (...[command, result, more]: Parameters<typeof suspectOf>) => suspectOf(command, result, more)?.layer;
  expect(layer(use, { ok: true })).toBeUndefined();
  expect(layer(use, { ok: false, over: false })).toBe("engine");
  expect(layer(use, { ok: false, why: "not now" }, { before })).toBe("engine");
  expect(layer(use, { ok: false, why: "no effect" })).toBe("game");
  expect(layer(use, { ok: false, why: "interrupted" })).toBe("nobody");
  expect(layer(use, { ok: false, over: false, setup: "the game is paused" })).toBe("setup");
  // The same answer means something else depending on who chose the command, and on whether the game had already agreed.
  expect([layer(own, { ok: false, why: "unknown" }, { from: "data" }), layer(own, { ok: false, why: "unknown" }), layer(own, { ok: false, why: "unknown", step: 2 }, { from: "data" })]).toEqual(["data", "autoplay", "game"]);
  expect([layer(own, { ok: false, why: "not now" }, { from: "data" }), layer(own, { ok: false, why: "not now", step: 3 }, { from: "data" }), layer(own, { ok: false, why: "broken", step: 1 }, { from: "data" })]).toEqual(["data", "game", "game"]);
});
