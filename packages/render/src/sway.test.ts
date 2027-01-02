import { expect, it } from "vitest";
import { leanOf, type Sway } from "./sway";

const sway: Sway = { kind: "sway", strength: [0.02, 0.1], interval: 2, speed: 0.5, push: 0, travel: 0, always: false };
const over = (more: Partial<Sway>, x = 0) => Array.from({ length: 4000 }, (_, i) => leanOf({ ...sway, ...more }, x, 50, { game: i / 20, always: 0 }));

it("leans to both sides, or more to one, and never too far", () => {
  const both = over({}), right = over({ push: 1 }), left = over({ push: -0.5 });
  expect([Math.max(...both) > 0.07, Math.min(...both) < -0.07, Math.max(...both.map(Math.abs)) <= 0.1]).toEqual([true, true, true]);
  expect([Math.min(...right) >= 0.02, Math.max(...right) <= 0.1, Math.max(...left) <= 1e-9]).toEqual([true, true, true]);
  // It moves smoothly.
  expect(Math.max(...both.slice(1).map((one, i) => Math.abs(one - both[i]!)))).toBeLessThan(0.025);
});

it("moves each one differently, and a wind that travels reaches the next one later", () => {
  expect(over({})).not.toEqual(over({}, 40));
  const near = over({ push: 1, travel: 100 }), far = over({ push: 1, travel: 100 }, 500);
  expect(far[1100]).toBeCloseTo(near[1000]!);
});

it("stands still with the game, unless it always goes on", () => {
  const at = (always: boolean, game: number, all: number) => leanOf({ ...sway, always }, 3, 4, { game, always: all });
  expect(at(false, 5, 5)).toBe(at(false, 5, 9));
  expect(at(true, 5, 5)).not.toBe(at(true, 5, 9));
});
