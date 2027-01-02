import { expect, it } from "vitest";
import type { GameInterface } from "./game-interface";
import { callTool, tools } from "./tools";

/** Nothing of the game may be touched by a command that is wrong. */
const untouched = new Proxy({} as GameInterface, { get: (_, name) => { throw new Error(`it used ${String(name)}`); } });
const say = async (name: string, given: Record<string, unknown>) => await callTool(untouched, { build: "one" }, name, given);

it("refuses what it can't read, before the game hears of it", async () => {
  for (const [name, given, about] of [
    ["walk", {}, 'it needs "to"'],
    ["walk", { to: [1] }, "to: expected a list of 2 numbers or text, not [1]"],
    ["walk", { to: [1, Number.NaN] }, "to: expected"],
    ["walk", { to: "door", near: -1 }, "near: it can't be less than 0"],
    ["walk", { to: "door", fast: true }, '"fast" is not something it has'],
    ["walk", { to: "door", run: "yes" }, 'run: expected true or false, not "yes"'],
    ["walk", { to: "door", patience: 0 }, "patience: it has to be more than 0"],
    ["press", { keys: "left" }, 'keys: expected a list of texts, not "left"'],
    ["press", { keys: [] }, "keys: expected at least 1 in the list"],
    ["press", { keys: ["left", 3] }, "keys[1]: expected text, not 3"],
    ["press", { keys: ["left"], seconds: 61 }, "seconds: it can't be more than 60"],
    ["tap", {}, "it needs either"],
    ["tap", { x: 1 }, "it needs either"],
    ["tap", { button: "Go", x: 1, y: 2 }, "it needs either"],
    ["choose", { item: "Go", square: [0, 0] }, "it needs either"],
    ["choose", { item: "Go", grid: "field" }, '"grid" goes with "square"'],
    ["recording", { do: "play", name: "a" }, 'do: expected "keep"'],
    ["recording", { do: "keep" }, 'it needs "name"'],
    ["recording", { do: "list", name: "a" }, "has no name"],
    ["log", { since: 1.5 }, "since: expected a whole number"],
    ["clock", { speed: 11 }, "speed: it can't be more than 10"],
    ["prepare", { change: [] }, "change: expected an object, not []"],
    ["prepare", { change: null }, "change: expected an object, not null"],
  ] as const) expect(await say(name, given)).toMatchObject({ ok: false, why: "bad command", build: "one", about: expect.stringContaining(about) });
  expect(await say("toString", {})).toMatchObject({ ok: false, why: "unknown" });
  expect(await say("look", JSON.parse('{ "__proto__": 1 }') as Record<string, unknown>)).toMatchObject({ why: "bad command" });
});

it("describes only what it checks", () => {
  const known = new Set(["type", "description", "minimum", "exclusiveMinimum", "maximum", "items", "minItems", "maxItems", "anyOf"]);
  for (const { name, inputSchema } of tools) for (const [key, form] of Object.entries(inputSchema.properties)) expect([name, key, ...Object.keys(form).filter((word) => !known.has(word))]).toEqual([name, key]);
});
