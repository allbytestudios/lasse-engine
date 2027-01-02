import { expect, it } from "vitest";
import { goesOn, hueOf, type Own } from "./looks";

it("knows what looks different as time goes by", () => {
  const own: Own = { kind: "own", code: "stripes", values: {}, pictures: {}, room: 1, moves: true, amount: 1, always: false };
  expect([goesOn(own), goesOn({ ...own, moves: false }), goesOn({ kind: "fill", color: [1, 1, 1] })]).toEqual([true, false, false]);
});

it("knows the hue of a color", () => {
  expect([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [0.5, 0.5, 0.5]].map((color) => hueOf(color as never))).toEqual([0, 120, 240, 300, 0]);
});
