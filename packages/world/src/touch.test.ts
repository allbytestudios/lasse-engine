import { describe, expect, it } from "vitest";
import { buttonAt, layoutFor, meantBy, Stick, Touch, touchFor } from "./touch";

const keys = ["left", "right", "up", "down", "use", "cancel"];

it("gives a game in which someone walks a stick and buttons, and others only what they ask for", () => {
  expect(touchFor(undefined, keys, true)).toEqual({ move: ["left", "right", "up", "down"], buttons: [{ does: ["use"], at: "PadSouth" }, { does: ["cancel"], at: "PadEast" }] });
  expect(touchFor({ buttons: [{ does: ["cancel", "use"] }, { does: [], at: "PadNorth" }] }, keys, false, (action) => (action === "use" ? ["PadSouth"] : []))!.buttons).toEqual([{ does: ["cancel", "use"], at: "PadSouth" }, { does: [], at: "PadNorth" }]);
  expect(() => touchFor({ buttons: [{ does: ["use", "jump"] }] }, keys, false)).toThrow('there is no key for "jump"');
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

it("puts a button where its action is on a gamepad, or where the game says", () => {
  const codes = (action: string) => ({ left: ["PadR1"], use: ["KeyE", "PadSouth"], cancel: ["PadEast"] })[action] ?? [], at = (...buttons: object[]) => touchFor({ buttons } as never, keys, false, codes)!.buttons.map((one) => one.at);
  expect(at({ does: "up" }, { does: "left" }, { does: "cancel", at: "PadStart" }, { does: "use" })).toEqual(["PadSouth", "PadR1", "PadStart", "PadEast"]);
  expect(() => at({ does: "use", at: "South" })).toThrow('no place "South"');
  expect(() => at({ does: "use", at: "PadEast" }, { does: "up", at: "PadEast" })).toThrow('two of them are at "PadEast"');
});

it("gives a thumb the nearest button, and none between them", () => {
  const four = (["PadSouth", "PadEast", "PadWest", "PadNorth"] as const).map((at) => ({ at })), meant = (x: number, y: number, of = four) => buttonAt(of, x, y)?.at;
  expect([meant(0, 1), meant(0.9, 0.2), meant(-1, 0), meant(0.1, -0.5), meant(0, 0), meant(0.4, 0.5)]).toEqual(["PadSouth", "PadEast", "PadWest", "PadNorth", undefined, "PadSouth"]);
  expect([meant(0, -0.64, four.slice(0, 2)), meant(0.3, 0.3, four.slice(0, 1))]).toEqual([undefined, "PadSouth"]);
});

it("keeps the thumbs beside the picture where there is room, and over it as little as possible", () => {
  const over = (width: number, height: number, ratio: number, edge = 0) => { const { width: picture, size, from } = layoutFor(width, height, ratio, 0, edge); expect(from).toBeGreaterThanOrEqual(edge); return Math.round(from + size - (width - picture) / 2); };
  expect([over(844, 390, 1.38), over(740, 360, 4 / 3), over(915, 412, 1.38)].every((much) => much <= 0)).toBe(true);
  // With the camera of a phone, and with a wide picture.
  expect([over(844, 390, 1.38, 47), over(844, 390, 16 / 9)].every((much) => much > 0 && much < 50)).toBe(true);
});

it("lays the thumbs over the picture sideways, and below it upright", () => {
  for (const ratio of [0.75, 1.5, 2]) for (const [width, height] of [[375, 700], [700, 375], [300, 300], [320, 150], [1000, 700]] as const) for (const extra of [0, 52]) {
    const { over, width: picture, room, size } = layoutFor(width, height, ratio, extra), why = `${width}x${height}, ${ratio}, ${extra}`;
    expect(over, why).toBe(width > height);
    expect(picture, why).toBeGreaterThan(0);
    expect(picture, why).toBeLessThanOrEqual(width + 0.01);
    expect(picture / ratio + room, why).toBeLessThanOrEqual(height + 0.01);
    expect(size * 2, why).toBeLessThan(width);
    expect(size + (over ? 0 : extra), why).toBeLessThanOrEqual(over ? height : room);
  }
  expect([layoutFor(740, 360, 4 / 3).width, layoutFor(390, 700, 4 / 3).width]).toEqual([480, 390]);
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

describe("a stick", () => {
  const way = ["left", "right", "up", "down"], at = (stick: Stick, degrees: number, far = 0.5) => stick.slide(stick.middle.x + far * Math.cos(degrees * Math.PI / 180), stick.middle.y + far * Math.sin(degrees * Math.PI / 180)).join(" ");

  it("is only for four ways", () => {
    expect(touchFor({ move: way, stick: 4 }, keys, false)).toEqual({ move: way, stick: 4, buttons: [] });
    expect(() => touchFor({ move: ["left", "right"], stick: 4 }, keys, false)).toThrow("needs four actions");
    expect(() => touchFor({ move: way, stick: 5 as never }, keys, false)).toThrow("expected 4 or 8, not 5");
  });

  it("comes to the thumb, and has a quiet middle", () => {
    const stick = new Stick(way, 4);
    expect([stick.land(0.8, -0.3), stick.middle, stick.slide(0.9, -0.3), stick.slide(1, -0.3)]).toEqual([[], { x: 0.8, y: -0.3 }, [], ["right"]]);
    // Once it counts, it counts a little closer too.
    expect([stick.slide(0.9, -0.3), stick.slide(0.85, -0.3)]).toEqual([["right"], []]);
  });

  it("holds one of four, and doesn't flicker on a diagonal", () => {
    const stick = new Stick(way, 4);
    stick.land(0, 0);
    expect([0, 44, 46, 52, 55, 46, 38, 35, 90, 180, 270, 0].map((degrees) => at(stick, degrees))).toEqual(["right", "right", "right", "right", "down", "down", "down", "right", "down", "left", "up", "right"]);
  });

  it("holds two beside each other with eight", () => {
    const stick = new Stick(way, 8);
    stick.land(0, 0);
    expect([0, 45, 90, 135, 180, 225, 270, 315, 350].map((degrees) => at(stick, degrees))).toEqual(["right", "right down", "down", "left down", "left", "left up", "up", "right up", "right"]);
  });

  it("comes along beyond its rim, so turning back is quick", () => {
    const stick = new Stick(way, 4);
    stick.land(0, 0);
    expect(stick.slide(3, 0)).toEqual(["right"]);
    expect(stick.middle.x).toBeCloseTo(2.38);
    expect(stick.slide(2.1, 0)).toEqual(["left"]);
    stick.lift();
    expect([stick.middle, stick.knob]).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  });
});
