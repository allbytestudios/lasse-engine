import { describe, expect, it } from "vitest";
import { Area, defaultKeys, Grid, Hands, Menu, Script, Walk, World, type NodeFile, type ProjectFile } from "@lasse-engine/world";
import type { Action, Entry, Result } from "./contract";
import { GameInterface } from "./game-interface";

class Chest extends Script {
  open = false;
  override ready() { this.offer({ does: "open", can: () => !this.open || "it is open already", then: () => void (this.open = true, this.talk({ lines: ["A key!", "It is small."] })) }); }
}
class Ben extends Script {
  answer = "";
  override ready() { this.offer({ does: "talk", then: () => this.talk({ who: "Ben", lines: ["Tea?"], choices: ["Yes", "No", "Later"], then: (n) => (this.answer = ["Yes", "No", "Later"][n!]!) }) }); }
}
class Door extends Script {
  to = "";
  override ready() { this.offer({ does: `to ${this.to}`, by: "enter", area: this.node.find("entry", Area), then: (who) => this.world.go(this.to, { at: `from-${this.world.room}`, who }) }); }
}
/** Falls into the way once the player has left. */
class Gate extends Script { override update() { if (this.world.player!.worldPosition.x > 20) this.node.y = 0; } }

const person: NodeFile = { kind: "Character", name: "hero", children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "p", play: "stand-down" }], scripts: { Walk: { speed: 120, run: 2 } } };
const box = (name: string, x: number, y: number, width: number, height: number): NodeFile => ({ kind: "Solid", name, x, y, children: [{ kind: "Shape", box: [width, height] }] });
const reach = (name: string, width: number, height: number): NodeFile => ({ kind: "Area", name, children: [{ kind: "Shape", box: [width, height] }] });
const thing = (name: string, script: string, x: number, y: number): NodeFile => ({ name, x, y, scripts: { [script]: {} }, children: [{ kind: "Solid", children: [{ kind: "Shape", box: [20, 12] }] }, reach("reach", 44, 40)] });
const door = (name: string, to: string, x: number, y: number): NodeFile => ({ name, x, y, scripts: { Door: { to } }, children: [reach("entry", 30, 12)] });
const frames = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "s", frames: [0] }])));
const project = (more: NodeFile[] = [], events = {}): ProjectFile => ({
  sheets: { s: { image: "s" } }, animations: { p: frames }, events,
  scenes: {
    yard: { children: [box("room", 0, -160, 400, 20), box("low", 0, 160, 400, 20), box("left", -200, 0, 20, 340), box("right", 200, 0, 20, 340), { ...person }, thing("chest", "Chest", 120, -80), thing("ben", "Ben", -120, 60), door("gate", "house", 0, 140), { name: "from-house", y: 110 }, ...more] },
    house: { children: [{ ...person, y: 40 }, door("out", "yard", 0, 60), { name: "from-yard", y: 60 }] },
  },
});

async function open(more?: NodeFile[], events?: object) {
  const hands = new Hands(Object.keys({ ...defaultKeys, run: [] }));
  const world = await World.open({ project: project(more, events), scripts: { Menu, Walk, Chest, Ben, Door, Gate }, start: "yard", seed: "a", screen: { width: 400, height: 320 }, keys: hands.keys, taps: hands.taps });
  const game = new GameInterface(world, hands);
  /** Plays until the action is over and the game takes input again. */
  const act = (command: Action, most = 3000): Result => {
    const action = game.act(command), of = () => game.since(0, 1e6).entries.filter((entry): entry is Entry & { action: number; moment: string; result: Result } => "action" in entry && entry.action === action);
    const over = () => of().some(({ moment }) => moment === "ready" || moment === "refused");
    for (let i = 0; !over() && i < most; i++) world.update(1 / 60);
    expect(over(), `${command.do} has to end`).toBe(true);
    const moments = of().map(({ moment }) => moment);
    expect(moments).toEqual(moments.includes("refused") ? ["received", "refused"] : ["received", "accepted", "done", "ready"]);
    return of().find(({ result }) => result)!.result;
  };
  return { world, hands, game, act };
}

describe("a program at a board", () => {
  it("sees what is on it, and chooses a square as a player would", async () => {
    const { world, game, act } = await open([{ kind: "Grid", name: "board", columns: 3, rows: 2, side: 20, choices: [[1, 0], [2, 1]], children: [{ name: "fox", square: [0, 0] }, { name: "ghost", square: [1, 1], visible: false }] }]);
    const grid = world.root.find("board", Grid), heard: string[] = [];
    grid.on("choose", (square) => heard.push(square.join()));
    grid.mark("danger", [[2, 0]], { fill: "#ff0000", text: "owl" });
    expect(game.look().boards).toEqual([{ grid: "board", columns: 3, rows: 2, things: [{ thing: "fox", square: [0, 0] }], marks: [{ mark: "danger", squares: [[2, 0]], text: "owl" }], choices: [[1, 0], [2, 1]] }]);
    expect(act({ do: "choose", square: [2, 1] })).toEqual({ ok: true, chosen: [2, 1] });
    expect(act({ do: "choose", square: [0, 0], grid: "board" })).toMatchObject({ ok: false, why: "not now", about: "the square 0, 0 can't be chosen now. There is [[1,0],[2,1]]" });
    expect(act({ do: "choose", square: [3, 0] })).toMatchObject({ ok: false, why: "bad command" });
    expect(act({ do: "choose", square: [1, 0], grid: "other" })).toMatchObject({ ok: false, why: "unknown" });
    grid.x = 1000;
    world.update(1 / 60);
    expect(act({ do: "choose", square: [1, 0] })).toMatchObject({ ok: false, why: "not now" });
    expect(heard).toEqual(["2,1"]);
  });
});

describe("a program at the controls", () => {
  it("sees what can be done, and does exactly that", async () => {
    const { world, game, act } = await open();
    expect(game.look({ ways: true }).can).toEqual([
      { thing: "chest", does: "open", by: "use", x: 120, y: -80, now: true, near: false, way: true },
      { thing: "ben", does: "talk", by: "use", x: -120, y: 60, now: true, near: false, way: true },
      { thing: "gate", does: "to house", by: "enter", x: 0, y: 140, now: true, near: false, way: true },
    ]);
    expect(act({ do: "use", thing: "chest" })).toMatchObject({ ok: true });
    expect(game.state).toMatchObject({ keys: "talk", ready: true, holder: "program" });
    expect(act({ do: "next" })).toEqual({ ok: true, over: false });
    expect(act({ do: "next" })).toEqual({ ok: true, over: true });
    expect(act({ do: "use", thing: "chest" })).toMatchObject({ why: "not now", about: "it is open already" });
    expect(act({ do: "use", thing: "ben" })).toMatchObject({ ok: true });
    expect(act({ do: "next" })).toMatchObject({ ok: true });
    expect(act({ do: "next" })).toMatchObject({ why: "not now", choices: ["Yes", "No", "Later"] });
    expect(act({ do: "answer", choice: "Maybe" })).toMatchObject({ why: "unknown" });
    expect(act({ do: "answer", choice: "Later" })).toEqual({ ok: true, answered: "Later" });
    expect(world.root.find("ben").script(Ben).answer).toBe("Later");
    const said = game.since(0).entries.flatMap((entry) => ("happened" in entry && entry.happened === "says" ? [entry.text] : []));
    expect(said).toEqual(["A key!", "It is small.", "Tea?"]);
  });

  it("walks to a place, near something, and through a door and back", async () => {
    const { world, act } = await open();
    for (const to of [[90, 37], [-150, -120], [3, 100]] as const) {
      expect(act({ do: "walk", to })).toMatchObject({ ok: true });
      const { x, y } = world.player!.worldPosition;
      expect(Math.hypot(x - to[0], y - to[1])).toBeLessThan(3);
    }
    expect(act({ do: "walk", to: "ben", near: 30, run: true })).toMatchObject({ ok: true });
    expect(act({ do: "use", thing: "gate" })).toEqual({ ok: true });
    expect(world.room).toBe("house");
    // The player stands in this door after arriving, so it goes out of it first.
    expect(act({ do: "use", thing: "out" })).toEqual({ ok: true });
    expect(world.room).toBe("yard");
  });

  it("says why not", async () => {
    const { act, game, world } = await open([box("a", 120, 60, 60, 10), box("b", 120, 120, 60, 10), box("c", 90, 90, 10, 60), box("d", 150, 90, 10, 60)]);
    expect(act({ do: "walk", to: [120, 90] })).toMatchObject({ why: "no way", reason: "closed" });
    expect(act({ do: "walk", to: "dragon" })).toMatchObject({ why: "unknown" });
    expect(act({ do: "use", thing: "dragon" }).about).toContain('"chest" (open)');
    expect(act({ do: "press", keys: "jump" })).toMatchObject({ why: "unknown" });
    expect(act({ do: "next" })).toMatchObject({ why: "not now", about: "nobody is talking" });
    expect(act({ do: "tap", button: "Go" })).toMatchObject({ why: "unknown" });
    expect(act({ do: "walk", to: [NaN, 1] })).toMatchObject({ why: "bad command" });
    game.act({ do: "walk", to: [0, -100] });
    expect(act({ do: "press", keys: "use" })).toMatchObject({ why: "busy" });
    for (let i = 0; i < 300; i++) world.update(1 / 60);
    game.act({ do: "use", thing: "gate" });
    while (world.ready) world.update(1 / 60);
    expect(game.state).toMatchObject({ ready: false, waitsFor: "room" });
  });

  it("ends every action, also when something else begins, something falls into the way, or the game is closed", async () => {
    const events = { trap: { room: "yard", starts: { on: "walkInto", area: "spot" }, once: "save", steps: [{ do: "delay", seconds: 1 }] } };
    const first = await open([{ ...reach("spot", 40, 300), x: 60 }], events);
    expect(first.game.look().can.map(({ thing: name }) => name)).not.toContain("spot");
    expect(first.game.inside().secret).toMatchObject([{ thing: "spot", now: true }]);
    expect(first.act({ do: "walk", to: [150, 0] })).toMatchObject({ why: "interrupted", about: "something began to happen" });
    expect(first.act({ do: "walk", to: [150, 0] })).toMatchObject({ ok: true });

    const second = await open([{ ...box("bars", 100, 400, 20, 320), scripts: { Gate: {} } }]);
    expect(second.act({ do: "walk", to: [150, 0] })).toMatchObject({ why: "blocked" });

    const third = await open();
    const walking = third.game.act({ do: "walk", to: [150, 0] });
    third.world.update(1 / 60);
    third.game.destroy();
    expect(third.game.since(0).entries.filter((entry) => "action" in entry && entry.action === walking).map((entry) => (entry as { moment: string }).moment)).toEqual(["received", "accepted", "done", "ready"]);
    expect(third.hands.holder).toBe("person");
  });

  it("shows in the log what was set up and not played, and who has the controls", async () => {
    const { game, hands, world } = await open();
    expect(game.prepare({ do: "set", node: "hero", values: { x: 50 } })).toEqual({ ok: true });
    expect(game.prepare({ do: "set", node: "nobody", values: {} })).toMatchObject({ ok: false, why: "bad command" });
    expect(game.since(0).entries).toEqual([{ n: 1, step: 0, prepared: { do: "set", node: "hero", values: { x: 50 } } }]);
    game.act({ do: "press", keys: ["left"], seconds: 5 });
    for (let i = 0; i < 30; i++) world.update(1 / 60);
    expect([hands.holder, Math.round(world.player!.x)]).toEqual(["program", -10]);
    game.release();
    for (let i = 0; i < 30; i++) world.update(1 / 60);
    expect([hands.holder, Math.round(world.player!.x), game.state.action]).toEqual(["person", -10, undefined]);
  });
});

it("goes around a door that it doesn't want to use", async () => {
  const { world, act } = await open([door("side", "house", 75, 0)]);
  expect(act({ do: "walk", to: [150, 0] })).toMatchObject({ ok: true });
  expect(world.room).toBe("yard");
});

it("reaches a door that a player only touches with the edge of the feet", async () => {
  // The wall begins 3 after the edge of the entry, so the middle of the feet never gets into it.
  const { world, act } = await open([box("wall", 0, 147, 380, 20)]);
  expect(act({ do: "use", thing: "gate" })).toEqual({ ok: true });
  expect(world.room).toBe("house");
});

it("chooses in a menu with the arrows", async () => {
  const items = (...names: string[]): NodeFile[] => names.map((name) => ({ kind: "Button", name, text: name, ...(name === "Load" && { enabled: false }) }));
  const { world, act, game } = await open([{ name: "pause", scripts: { Menu: { opened: true, columns: 2, rows: 1 } }, children: items("Items", "Skills", "Save", "Load", "Quit") }]);
  const chosen: string[] = [];
  world.root.find("pause").script(Menu).on("choose", ({ text }) => chosen.push(text));
  expect(game.look().menu!.items.map(({ button }) => button)).toEqual(["Items", "Skills", "Save", "Load", "Quit"]);
  expect(act({ do: "choose", item: "Quit" })).toEqual({ ok: true, chosen: "Quit" });
  expect(act({ do: "choose", item: "Skills" })).toMatchObject({ ok: true });
  expect(act({ do: "choose", item: "Load" })).toMatchObject({ why: "not now" });
  expect(act({ do: "choose", item: "Fly" })).toMatchObject({ why: "unknown" });
  expect(act({ do: "walk", to: [10, 10] })).toMatchObject({ why: "not now" });
  expect(act({ do: "press", keys: "cancel" })).toMatchObject({ ok: true });
  expect([chosen, game.state.keys]).toEqual([["Quit", "Skills"], "player"]);
  expect(act({ do: "choose", item: "Quit" })).toMatchObject({ why: "not now", about: "no menu is open" });
});

describe("cues of animations", () => {
  const striker: NodeFile = { kind: "AnimatedSprite", name: "striker", animations: "fight", play: "swing" };
  const openWith = async () => {
    const hands = new Hands(Object.keys({ ...defaultKeys, run: [] })), base = project([striker]);
    base.animations!.fight = { swing: { sheet: "s", frames: [0, 0, 0], framesPerSecond: 2, repeat: "once", cues: [{ frame: 1, name: "hit" }] } };
    const world = await World.open({ project: base, scripts: { Menu, Walk, Chest, Ben, Door, Gate }, start: "yard", seed: "a", screen: { width: 400, height: 320 }, keys: hands.keys, taps: hands.taps });
    return { world, game: new GameInterface(world, hands) };
  };

  it("can be waited for and looked up", async () => {
    const { world, game } = await openWith();
    for (let i = 0; i < 5; i++) world.update(1 / 60);
    expect(game.look().cue).toBeUndefined();
    const action = game.act({ do: "wait", cue: "hit" });
    for (let i = 0; i < 60; i++) world.update(1 / 60);
    const { entries } = game.since(0, 1e6);
    expect(entries).toContainEqual(expect.objectContaining({ action, moment: "done", result: { ok: true } }));
    const cue = entries.find((entry) => "happened" in entry && entry.happened === "cue");
    expect(cue).toMatchObject({ cue: "hit", animation: "swing", frame: 1 });
    expect(game.look().cue).toMatchObject({ cue: "hit", of: expect.stringContaining("striker") });
  });

  it("don't keep anyone waiting for ever", async () => {
    const { world, game } = await openWith(), action = game.act({ do: "wait", cue: "nothing", seconds: 1 });
    for (let i = 0; i < 90; i++) world.update(1 / 60);
    expect(game.since(0, 1e6).entries).toContainEqual(expect.objectContaining({ action, moment: "done", result: expect.objectContaining({ ok: false, why: "too long" }) }));
  });
});

it("sees what the squares of a board are, and how large things are", async () => {
  const { game } = await open([{ kind: "Grid", name: "field", side: 20, kinds: { "#": { name: "rock", blocks: true } }, squares: ["..#", " .."], children: [{ name: "ox", square: [0, 0], size: [2, 1] }] }]);
  expect(game.look().boards).toMatchObject([{ grid: "field", columns: 3, rows: 2, squares: ["..#", " .."], kinds: { "#": { name: "rock", blocks: true } }, things: [{ thing: "ox", square: [0, 0], size: [2, 1] }] }]);
});
