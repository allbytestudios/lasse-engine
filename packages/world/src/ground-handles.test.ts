import { expect, it } from "vitest";
import { cornersOf, groundFile } from "./ground-handles";

const corner = (x: number, y: number, size = 1) => ({ x, y, size });

it("keeps corners together that pieces share", () => {
  expect(cornersOf([[corner(0, 0), corner(10, 0), corner(10, 10), corner(0, 10)], [corner(10, 0), corner(20, 0), corner(10, 10)]])).toEqual([[[0, 0]], [[0, 1], [1, 0]], [[0, 2], [1, 2]], [[0, 3]], [[1, 1]]]);
});

it("writes what a file has, with short numbers", () => {
  const shapes = [[{ ...corner(1.04, -0.01, 0.33333), pace: 0.2 }, corner(5, 0), corner(5, 5)]];
  expect(groundFile({ shapes, vantage: undefined, lean: 0 })).toEqual({ shapes: [[[1, 0, 0.333, 0.2], [5, 0, 1], [5, 5, 1]]] });
  expect(groundFile({ shapes, vantage: { x: 0, y: -400.26 }, lean: 0.3 })).toMatchObject({ vantage: [0, -400.3], lean: 0.3 });
});
