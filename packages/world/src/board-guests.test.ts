import { expect, it } from "vitest";
import { Grid, type Square } from "./board";
import type { NodeFile, ProjectFile } from "./files";
import { AnimatedSprite, Area, Character } from "./nodes";
import { Play } from "./play";
import { Script } from "./script";
import { Walk } from "./walk";

class Idle extends Script {}
const ways = ["up", "down", "left", "right", "upLeft", "upRight", "downLeft", "downRight"];
const open = async (board: Partial<NodeFile> = {}, more: NodeFile[] = []) => {
  const animations = { fox: Object.fromEntries(["stand", "walk", "ready"].flatMap((what) => ways.map((way) => [`${what}-${way}`, { sheet: "fox" }]))) };
  const project = {
    sheets: { fox: { image: "fox" } }, animations,
    scenes: { a: { scripts: { Idle: {} }, children: [
      { name: "people", sorted: true, x: 10, scale: 2, children: [
        { kind: "Character", name: "fox", x: -100, y: 0, scripts: { Walk: { player: true } }, children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "fox", play: "stand-down" }] }] },
      { kind: "Grid", name: "board", columns: 6, rows: 6, side: 30, x: 50, ...board }, ...more] } },
  } as unknown as ProjectFile;
  const play = await Play.start({ project, scripts: { Walk, Idle } as never, start: "a", seed: "a", screen: { width: 400, height: 300 } }), { root } = play.world;
  const fox = root.find("people/fox", Character);
  return { play, root, fox, walk: fox.script(Walk), body: fox.find("body", AnimatedSprite), grid: root.find("board", Grid), shows: () => fox.find("body", AnimatedSprite).animation };
};
const where = ({ x, y }: { x: number; y: number }) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
const placeOf = (grid: Grid, square: Square) => { const { x, y } = grid.placeOf(square); return where({ x: x * grid.worldScale + grid.x, y: y * grid.worldScale + grid.y }); };

it("takes someone from the room and lets them go, as the same node in the same place of the tree", async () => {
  const { play, root, fox, walk, grid } = await open({ form: "diamond", side: 40, scale: 0.5 }), told: unknown[] = [];
  walk.to({ x: 300, y: 0 }, { then: (...how) => told.push(how) });
  play.wait(0.1);
  grid.take(fox, [1, 2], { seconds: 0.2, then: (...how) => told.push(how) });
  expect([grid.squareOf(fox), grid.nodesOn([1, 2]), fox.parent!.name]).toEqual([[1, 2], [fox], "people"]);
  play.wait(0.3);
  expect([where(fox.worldPosition), told, walk.walking]).toEqual([placeOf(grid, [1, 2]), [[false, true], [true, undefined]], false]);
  // The keys are for the board now.
  play.hold("right", 0.2);
  expect(where(fox.worldPosition)).toEqual(placeOf(grid, [1, 2]));
  expect(grid.reach(fox, 1).length).toBe(4);
  grid.leave(fox);
  expect([grid.squareOf(fox), grid.things, where(fox.worldPosition), root.find("people/fox")]).toEqual([undefined, [], placeOf(grid, [1, 2]), fox]);
  play.hold("right", 0.2);
  expect(fox.worldPosition.x).toBeGreaterThan(placeOf(grid, [1, 2])[0]! + 5);
});

it("shows the steps with the animations of the walk, and leaves the rest to the fight", async () => {
  const { play, fox, walk, body, grid, shows } = await open();
  walk.standing = "ready";
  grid.take(fox, [0, 0], { seconds: 0 });
  play.wait(0.05);
  let arrived: boolean | undefined;
  grid.walk(fox, grid.way(fox, [2, 1])!, { seconds: 0.2, then: (is) => (arrived = is) });
  const first = shows();
  play.wait(0.5);
  const later = shows();
  play.wait(0.3);
  expect([first, later].every((name) => /^walk-(right|down)$/.test(name)), `${first} ${later}`).toBe(true);
  expect([shows(), arrived]).toEqual([`ready-${walk.facing}`, true]);
  body.play("stand-up");
  play.wait(0.2);
  expect(shows()).toBe("stand-up");
});

it("puts nobody where there is no way back from, and lets go of everyone when it is removed", async () => {
  const box = (x: number, y: number, width: number, height: number): NodeFile => ({ kind: "Solid", x, y, children: [{ kind: "Shape", box: [width, height] }] }) as unknown as NodeFile;
  const { play, fox, grid } = await open({}, [box(50, -80, 400, 10), box(50, 80, 400, 10), box(-40, 0, 10, 170), box(140, 0, 10, 170)]), from = where(fox.worldPosition);
  grid.take(fox, [2, 2], { seconds: 0 });
  play.wait(0.1);
  grid.leave(fox);
  expect(where(fox.worldPosition)).toEqual(from);
  grid.take(fox, [3, 3], { seconds: 0.5 });
  play.wait(0.1);
  grid.remove();
  play.wait(0.5);
  expect([fox.removed, where(fox.worldPosition)]).toEqual([false, from]);
});

it("forgets someone who is removed", async () => {
  const { play, fox, grid } = await open();
  grid.take(fox, [2, 2], { seconds: 1 });
  play.wait(0.1);
  fox.remove();
  play.wait(0.1);
  expect([grid.things, grid.nodesOn([2, 2])]).toEqual([[], []]);
});

it("finds the nearest free place in the room", async () => {
  const { fox, grid } = await open({ columns: undefined, rows: undefined, scale: 2, kinds: { "#": { blocks: true } } as never, squares: ["......", ".#....", "......", "......", "......", "......"] as never }), at = (square: Square) => { const [x, y] = placeOf(grid, square); return { x: x!, y: y! }; };
  expect([grid.nearest(at([4, 3])), grid.nearest({ x: -9999, y: -9999 }), grid.nearest({ x: 9999, y: 9999 }, { size: [2, 2] })]).toEqual([[4, 3], [0, 0], [4, 4]]);
  // Beside the wall, on the side where it is asked for.
  expect(grid.nearest({ x: at([1, 1]).x + 5, y: at([1, 1]).y })).toEqual([2, 1]);
  grid.take(fox, [4, 3], { seconds: 0 });
  expect(grid.nearest({ x: at([4, 3]).x, y: at([4, 3]).y - 5 })).toEqual([4, 2]);
  expect([grid.nearest(at([4, 3]), { free: ([column]) => column === 0 }), grid.nearest(at([0, 0]), { free: () => false })]).toEqual([[0, 3], undefined]);
});

it("keeps someone on the board who is sent somewhere, or who was on the way when it took them", async () => {
  // Sent off while on the board, such as by a click on the floor.
  const late = await open(), told: unknown[] = [];
  late.grid.take(late.fox, [1, 2], { seconds: 0.2 });
  late.play.wait(0.5);
  late.walk.to({ x: 300, y: 0 }, { then: (...how) => told.push(how) });
  late.play.wait(1);
  expect([where(late.fox.worldPosition), told, late.walk.walking]).toEqual([placeOf(late.grid, [1, 2]), [[false, true]], false]);
  // Let go, the way is free again.
  late.grid.leave(late.fox);
  late.walk.to({ x: 100, y: 60 }, { through: true });
  late.play.wait(5);
  expect(where(late.fox.worldPosition)).toEqual([100, 60]);

  // The fight begins where someone walks in, in the middle of a step, and at the end of the way too.
  for (const [goal, place] of [[300, -60], [-150, -150]] as const) {
    const { play, root, fox, walk, grid } = await open({}, [{ kind: "Area", name: "trap", x: place, children: [{ kind: "Shape", box: [20, 60] }] }] as unknown as NodeFile[]), heard: unknown[] = [];
    let taken = 0;
    root.find("trap", Area).on("enter", (who) => { taken++; grid.take(who as Character, [4, 4], { seconds: 0.3 }); });
    walk.to({ x: goal, y: 0 }, { through: true, then: (...how) => heard.push(how) });
    play.wait(4);
    expect([taken, where(fox.worldPosition), heard.length, walk.walking], String(goal)).toEqual([1, placeOf(grid, [4, 4]), 1, false]);
  }
});
