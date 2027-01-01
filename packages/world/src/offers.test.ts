import { Emitter } from "@lasse-engine/core";
import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Hands } from "./hands";
import { Script } from "./script";
import { Walk } from "./walk";
import { World } from "./world";

let done: string[] = [];
class Thing extends Script {
  closed = false; looking = true; by: "use" | "enter" = "use"; atStart = false;
  override ready() { this.offer({ does: "do", by: this.by, looking: this.looking, atStart: this.atStart, can: () => !this.closed || "it is closed", then: () => void done.push(this.node.name) }); }
}
const frames = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "s", frames: [0] }])));
const thing = (name: string, x: number, y: number, more = {}): NodeFile => ({ name, x, y, scripts: { Thing: more }, children: [{ kind: "Area", name: "reach", children: [{ kind: "Shape", circle: 40 }] }] });
async function open(children: NodeFile[], events = {}) {
  done = [];
  const project: ProjectFile = { sheets: { s: { image: "s" } }, animations: { p: frames }, events, scenes: { start: { children: [...children,
    { kind: "Character", name: "hero", children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "p", play: "stand-down" }], scripts: { Walk: { speed: 60 } } }] } } };
  const hands = new Hands(["up", "down", "left", "right", "use"]), world = await World.open({ project, scripts: { Walk, Thing }, start: "start", keys: hands.keys });
  const steps = (keys: string[], count = 1) => { for (let i = 0; i < count; i++) { hands.hold(keys); world.update(1 / 60); } };
  const use = () => { steps(["use"]); steps([]); return done.splice(0); };
  steps([]);
  return { world, hands, steps, use };
}

describe("what can be done", () => {
  it("is the nearest thing that the player looks at, and that can be done now", async () => {
    const { world, steps, use } = await open([thing("low", 0, 20), thing("lower", 0, 30), thing("right", 25, 0), thing("beside", -12, 0, { looking: false })]);
    const used: string[] = [];
    world.on("used", (offer) => used.push(offer.thing.name));
    expect(use()).toEqual(["beside"]);
    world.root.find("beside").script(Thing).closed = true;
    expect(world.offers.next?.thing.name).toBe("low");
    expect(use()).toEqual(["low"]);
    world.root.find("low").script(Thing).closed = true;
    expect(use()).toEqual(["lower"]);
    steps(["right"]);
    expect(use()).toEqual(["right"]);
    expect(used).toEqual(["beside", "low", "lower", "right"]);
    expect(world.offers.here.map((offer) => [offer.thing.name, offer.now()])).toEqual([["low", "it is closed"], ["lower", true], ["right", true], ["beside", "it is closed"]]);
  });

  it("is gone with its thing, and an event comes before it", async () => {
    const events = { talk: { room: "start", starts: { on: "use", thing: "low" }, once: "save", steps: [{ do: "delay", seconds: 0.1 }] } };
    const { world, use, steps } = await open([thing("low", 0, 20)], events);
    expect(world.offers.here.map(({ does, seen }) => [does, seen])).toEqual([["do", true], ["use", true]]);
    expect(world.offers.noticed.map(({ does }) => does)).toEqual(["use"]);
    expect(use()).toEqual([]);
    expect(world.events.now).toBeDefined();
    expect(world.offers.next).toBeUndefined();
    steps([], 20);
    expect(world.offers.noticed.map(({ does }) => does)).toEqual(["do"]);
    expect(use()).toEqual(["low"]);
    world.root.find("low").remove();
    steps([]);
    expect([world.offers.here, use()]).toEqual([[], []]);
  });

  it("happens on walking in, but not to someone who was there from the start", async () => {
    const { steps } = await open([thing("here", 0, 0, { by: "enter" }), thing("there", 100, 0, { by: "enter" }), thing("always", 0, 10, { by: "enter", atStart: true })]);
    expect(done).toEqual(["always"]);
    steps(["right"], 90);
    expect(done).toEqual(["always", "there"]);
  });
});

it("gives the controls to one at a time, and lets go of everything when they change", () => {
  const person = Object.assign(new Emitter<{ press: string }>(), { isDown: (key: string) => key === "left" }), heard: string[] = [];
  const hands = new Hands(["left", "use"], { keys: person });
  hands.keys.on("press", (key) => heard.push(key));
  person.emit("press", "use");
  expect([hands.holder, hands.keys.isDown("left"), heard.splice(0)]).toEqual(["person", true, ["use"]]);
  hands.hold(["use"]);
  hands.hold(["use"]);
  person.emit("press", "left");
  expect([hands.holder, hands.keys.isDown("left"), hands.keys.isDown("use"), heard.splice(0)]).toEqual(["program", false, true, ["use"]]);
  hands.give("person");
  hands.give("program");
  expect(hands.keys.isDown("use")).toBe(false);
  expect(() => hands.hold(["jump"])).toThrow('there is no key for "jump"');
});
