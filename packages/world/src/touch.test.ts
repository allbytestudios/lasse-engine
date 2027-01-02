import { expect, it } from "vitest";
import { layoutFor, meantBy, Touch, touchFor } from "./touch";

const keys = ["left", "right", "up", "down", "use", "cancel"];

it("gives a game in which someone walks a stick and buttons, and others only what they ask for", () => {
  expect(touchFor(undefined, keys, true)).toEqual({ move: ["left", "right", "up", "down"], buttons: [{ does: "use", text: "Use" }, { does: "cancel", text: "Back" }] });
  expect([touchFor(undefined, keys, false), touchFor(false, keys, true), touchFor({}, keys, true), touchFor(undefined, ["jump"], true)]).toEqual([undefined, undefined, undefined, undefined]);
  expect(touchFor({ move: ["left", "right"] }, keys, false)).toEqual({ move: ["left", "right"], buttons: [] });
  expect(() => touchFor({ buttons: [{ does: "jump" }] }, keys, false)).toThrow('touch: there is no key for "jump". There is "left"');
  expect(() => touchFor({ move: ["left", "right", "up"] }, keys, false)).toThrow("not 3");
});

it("knows what a thumb means", () => {
  const two = (x: number) => meantBy(["left", "right"], x, 0.9), four = (x: number, y: number) => meantBy(["left", "right", "up", "down"], x, y).join(" ");
  expect([two(-0.01), two(0.01), two(-3), two(3)]).toEqual([["left"], ["right"], ["left"], ["right"]]);
  expect([four(0.1, 0.1), four(1, 0), four(-1, 0.1), four(-1, -0.1), four(0, -1), four(0, 3)]).toEqual(["", "right", "left", "left", "up", "down"]);
  expect([four(1, 1), four(1, -1), four(-1, 1), four(-1, -1)]).toEqual(["right down", "right up", "left down", "left up"]);
  // Straight ahead is twice as wide as the ways between.
  const at = (degrees: number) => four(Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180));
  expect([29, 31, 59, 61, -29, 151, 149, 119].map(at)).toEqual(["right", "right down", "right down", "down", "right", "left", "left down", "down"]);
});

it("keeps the picture whole and as large as possible beside the places for the thumbs", () => {
  for (const ratio of [0.75, 1.5, 2]) for (const [width, height] of [[375, 700], [700, 375], [300, 300], [320, 150], [1000, 700]] as const) {
    const { below, width: picture, room } = layoutFor(width, height, ratio), why = `${width}x${height}, ${ratio}`;
    expect(picture, why).toBeGreaterThan(0);
    expect(picture + (below ? 0 : 2 * room), why).toBeLessThanOrEqual(width + 0.01);
    expect(picture / ratio + (below ? room : 0), why).toBeLessThanOrEqual(height + 0.01);
    expect(room, why).toBeGreaterThan(50);
  }
  expect([layoutFor(375, 700, 1.5).below, layoutFor(700, 375, 1.5).below, layoutFor(375, 700, 1.5).room]).toEqual([true, false, 140]);
});

it("says once what a script changed about the looks, and forgets it in another room", () => {
  const touch = new Touch(), heard: string[] = [];
  touch.on("change", () => heard.push(`${touch.swapped} ${touch.isUseful("use")}`));
  touch.useful("use", true);
  touch.useful("use", false);
  touch.useful("use", false);
  touch.swapped = true;
  touch.swapped = true;
  touch.begin();
  touch.begin();
  expect(heard).toEqual(["false false", "true false", "true true"]);
  const other = new Touch();
  touch.controls = false;
  other.choose(JSON.parse(JSON.stringify(touch.chosen)));
  expect([other.chosen, new Touch().chosen]).toEqual([{ controls: false, swapped: true }, {}]);
  for (const wrong of [undefined, 5, null, { controls: "no", swapped: 1 }]) { other.choose(wrong); expect(other.chosen).toEqual({}); }
});
