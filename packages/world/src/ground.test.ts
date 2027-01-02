import { expect, it } from "vitest";
import { Grid, type Square } from "./board";
import type { NodeFile, ProjectFile } from "./files";
import { Ground } from "./ground";
import { Character } from "./nodes";
import { Play } from "./play";
import { Walk } from "./walk";

const ways = ["up", "down", "left", "right", "upLeft", "upRight", "downLeft", "downRight"];
const animations = { fox: Object.fromEntries(["stand", "walk"].flatMap((what) => ways.map((way) => [`${what}-${way}`, { sheet: "fox" }]))) };
const fox = (more: Partial<NodeFile> = {}): NodeFile => ({
  kind: "Character", name: "fox", ...more, scripts: { Walk: { player: true, speed: 100 } } as never,
  children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "fox", play: "stand-down" }, { name: "hat", y: -40 }, { kind: "Area", name: "reach", children: [{ kind: "Shape", circle: 10 }] }],
} as unknown as NodeFile);
/** From y 0, where everything is half as large, to y 100, where it has its own size. Beyond that is a slope on which people are even smaller and slow. */
const room: NodeFile = { kind: "Ground", name: "ground", shapes: [[[0, 0, 0.5], [200, 0, 0.5], [200, 100, 1], [0, 100, 1]], [[0, 0, 0.5], [200, 0, 0.5], [100, -50, 0.25, 0.1]]] } as unknown as NodeFile;
const open = async (children: NodeFile[]) => {
  const play = await Play.start({ project: { sheets: { fox: { image: "fox" } }, animations, scenes: { a: { children } } } as unknown as ProjectFile, scripts: { Walk } as never, start: "a", seed: "a" });
  return { play, root: play.world.root };
};

it("says how large things are at each place", async () => {
  const { root } = await open([{ ...room, x: 10 }]), ground = root.find("ground", Ground), at = (x: number, y: number) => { const { size, pace } = ground.at({ x: x + 10, y }); return [Math.round(size * 1000) / 1000, Math.round(pace * 1000) / 1000]; };
  expect([at(100, 100), at(50, 0), at(30, 50), at(170, 25)]).toEqual([[1, 1], [0.5, 0.5], [0.75, 0.75], [0.625, 0.625]]);
  expect([at(100, -50), at(100, -25)]).toEqual([[0.25, 0.1], [0.375, 0.3]]);
  // Beside it, the nearest edge counts.
  expect([at(100, 500), at(-300, 50), at(1000, 1000)]).toEqual([[1, 1], [0.75, 0.75], [1, 1]]);
});

it("makes those who stand on it smaller and slower, with all that is in them", async () => {
  const { play, root } = await open([room, fox({ x: 100, y: 50, scale: 2 }), { name: "tree", x: 100, y: 0, onGround: true }, { name: "sign", x: 100, y: 0 }]), one = root.find("fox", Character);
  play.wait(0.1);
  expect([one.worldScale, one.scale, one.find("hat").worldPosition.y, root.find("tree").worldScale, root.find("sign").worldScale]).toEqual([1.5, 2, 50 - 60, 0.5, 1]);
  // The core has the same numbers: the feet of someone at half the size come twice as close to a wall.
  const before = one.x;
  play.hold("right", 0.5);
  expect(one.x - before).toBeCloseTo(0.5 * 100 * 0.75, 0);
  root.find("tree").onGround = false;
  expect(root.find("tree").worldScale).toBe(1);
  root.find("ground").remove();
  expect(one.worldScale).toBe(2);
});

it("lets people come as close to a wall as their size says", async () => {
  const wall: NodeFile = { kind: "Solid", x: 150, y: 0, children: [{ kind: "Shape", box: [20, 400] }] } as unknown as NodeFile;
  const near = async (y: number) => { const { play, root } = await open([room, wall, fox({ x: 100, y })]); play.hold("right", 3); return 140 - root.find("fox").x; };
  expect([await near(100), await near(0)]).toEqual([expect.closeTo(5, 1), expect.closeTo(2.5, 1)]);
});

it("lets people lean toward a point", async () => {
  const { play, root } = await open([{ ...room, vantage: [100, -100], lean: 0.5 } as NodeFile, fox({ x: 0, y: 0 }), { name: "post", x: 100, y: 50, onGround: true }]);
  play.wait(0.1);
  expect([root.find("fox").worldTurn, root.find("post").worldTurn, root.find("fox").turn]).toEqual([expect.closeTo(22.5), 0, 0]);
  expect(root.find("fox/hat").worldPosition.x).toBeGreaterThan(5);
});

it("has a board with depth, whose squares and places go both ways", async () => {
  const corners = [[-50, -40], [50, -40], [100, 60], [-100, 60]], { play, root } = await open([{ kind: "Grid", name: "board", columns: 4, rows: 4, corners, x: 100, y: 100 } as unknown as NodeFile, room, fox({ x: 60, y: 60 })]), grid = root.find("board", Grid);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) expect(grid.squareAt(grid.placeOf([column, row]))).toEqual([column, row]);
  const high = (row: number) => grid.placeOf([0, row + 1]).y - grid.placeOf([0, row]).y, wide = (row: number) => grid.placeOf([1, row]).x - grid.placeOf([0, row]).x;
  expect([high(0) < high(1), high(1) < high(2), wide(0) < wide(3), wide(3) < 50]).toEqual([true, true, true, true]);
  // In true perspective the two lines from corner to corner cross in the middle of the board, and not halfway down the picture.
  expect(grid.squareAt({ x: 1, y: -40 + 100 / 3 + 1 })).toEqual([2, 2]);
  expect([grid.squareAt({ x: -80, y: -30 }), grid.squareAt({ x: 0, y: 61 })]).toEqual([undefined, undefined]);
  const one = root.find("fox", Character), square: Square = [1, 3];
  grid.take(one, square, { seconds: 0 });
  play.wait(0.1);
  const { x, y } = grid.placeOf(square);
  expect([one.x, one.y]).toEqual([expect.closeTo(x + 100), expect.closeTo(y + 100)]);
  grid.mark("far", [[0, 0]], { text: "a" });
  grid.mark("near", [[0, 3]], { text: "a" });
  const [far, near] = grid.pieces.filter((piece) => piece.kind === "words");
  expect(far!.kind === "words" && near!.kind === "words" && far.size < near.size).toBe(true);
  expect(grid.pieces.every((piece) => piece.kind !== "box")).toBe(true);
});

it("says what is wrong", async () => {
  await expect(open([{ kind: "Ground", shapes: [[[0, 0, 1], [1, 0, 1]]] } as unknown as NodeFile])).rejects.toThrow("It needs 3 or 4");
  await expect(open([{ kind: "Ground", shapes: [[[0, 0, 1], [1, 0, 0], [0, 1, 1]]] } as unknown as NodeFile])).rejects.toThrow("needs a size and a pace above 0");
  await expect(open([{ kind: "Ground", shapes: [[[0, 0, 1], [1, 1, 1], [2, 2, 1]]] } as unknown as NodeFile])).rejects.toThrow("on one line");
  await expect(open([{ kind: "Grid", corners: [[0, 0], [10, 0], [2, 2], [0, 10]] } as unknown as NodeFile])).rejects.toThrow("none of them pointing inward");
});
