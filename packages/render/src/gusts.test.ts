import { expect, it } from "vitest";
import { BANDS, bandsGone, bladesGone, driftGone, type Drift, type Gusts } from "./gusts";

const gusts: Gusts = { kind: "gusts", light: 0.3, dark: 0.2, width: 50, every: 200, speed: 100, angle: 0, rough: 0, patchy: 0, color: [1, 1, 1], always: false };
const drift: Drift = { kind: "drift", light: 1, dark: 0, speed: [10, -5], always: true };

it("moves bands by their speed, and starts again after many", () => {
  expect([bandsGone(gusts, { game: 4, always: 9 }), bandsGone({ ...gusts, always: true }, { game: 4, always: 9 })]).toEqual([2, 4.5]);
  expect(bandsGone(gusts, { game: 2 * BANDS + 4, always: 0 })).toBeCloseTo(2);
  expect(bladesGone(gusts, { strength: 1, size: [4, 12], threshold: 0.8, soft: 0.1, grain: 0, speed: 2 }, { game: 6, always: 0 })).toBe(3);
  expect(bandsGone({ ...gusts, speed: -100 }, { game: 4, always: 0 })).toBe(BANDS - 2);
});

it("moves pictures without end, both ways", () => {
  const [x, y] = driftGone(drift, [100, 50], { game: 0, always: 12 });
  expect([x, y]).toEqual([expect.closeTo(0.2), expect.closeTo(0.8)]);
});
