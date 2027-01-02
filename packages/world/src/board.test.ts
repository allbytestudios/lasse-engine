import { expect, describe, it } from "vitest";
import { Arrow, Dial, Grid, type Square } from "./board";
import type { NodeFile, ProjectFile } from "./files";
import { Node } from "./nodes";
import { Play } from "./play";
import { Script } from "./script";
import { World } from "./world";

const heard: string[] = [];
class Hears extends Script {
  override ready() {
    const grid = this.node.find("board", Grid);
    for (const what of ["choose", "tap", "point"] as const) grid.on(what, (square) => heard.push(`${what} ${square?.join() ?? "-"}`));
    this.world.taps.on("tap", () => heard.push("world"));
  }
}
const open = async (board: Partial<NodeFile> = {}, more: NodeFile[] = []) => {
  heard.length = 0;
  const project = { sheets: {}, scenes: { a: { scripts: { Hears: {} }, children: [{ kind: "Grid", name: "board", columns: 6, rows: 6, side: 30, ...board }, ...more] } } } as ProjectFile;
  const options = { project, scripts: { Hears }, start: "a", seed: "a", screen: { width: 400, height: 200 } }, play = await Play.start(options);
  return { play, options, grid: play.world.root.find("board", Grid) };
};
const fox = (square: Square): NodeFile => ({ name: "fox", square: [...square] });

describe("a grid", () => {
  it("knows where its squares are, also when it is turned, larger and under a camera", async () => {
    const { grid, play } = await open({ rows: 4, x: 1000, turn: 90, scale: 0.5, choices: [[5, 0]] }, [{ kind: "Camera", x: 1000, zoom: 2 }]);
    expect(grid.placeOf([0, 0])).toEqual({ x: -75, y: -45 });
    for (const square of [[0, 0], [5, 3], [2, 1]] as const) expect(grid.squareAt(grid.placeOf(square))).toEqual(square);
    expect([grid.squareAt({ x: -91, y: 0 }), grid.squareAt({ x: 0, y: 60 }), grid.has([6, 0]), grid.has([0.5, 0])]).toEqual([undefined, undefined, false, false]);
    expect(() => grid.placeOf([6, 0])).toThrow('"board" has no square [6,0]. Its squares go from [0, 0] to [5, 3]');
    // Turned to the right, its upper right corner is at the lower right.
    play.tap(200 + 45, 100 + 75);
    expect(heard).toEqual(["choose 5,0"]);
  });

  it("moves what is on it, which counts as being there at once", async () => {
    const { grid, play } = await open({ children: [fox([0, 5])] }), node = grid.find("fox");
    expect([node.x, node.y, grid.squareOf(node)]).toEqual([-75, 75, [0, 5]]);
    let arrived = 0;
    grid.move(node, [1, 5], { seconds: 0.1, then: (is) => (arrived += Number(is)) });
    expect([grid.squareOf(node), grid.nodesOn([1, 5]), grid.nodesOn([0, 5]), node.x]).toEqual([[1, 5], [node], [], -75]);
    play.wait(0.05);
    expect([node.x > -75 && node.x < -45, arrived]).toEqual([true, 0]);
    play.wait(0.1);
    expect([node.x, arrived]).toEqual([-45, 1]);
    // A new place ends a move that is going on.
    grid.move(node, [5, 5], { then: (is) => (arrived += Number(is)) });
    grid.put(node, [2, 2]);
    play.wait(0.5);
    expect([node.x, node.y, arrived]).toEqual([-15, -15, 1]);
    // Something from elsewhere glides there from where it is.
    const owl = new Node(play.world.root, "owl");
    owl.worldPosition = { x: 200, y: 75 };
    grid.move(owl, [5, 5]);
    expect([owl.parent, owl.x]).toEqual([grid, 200]);
    owl.remove();
    expect(grid.things.map(({ node, square }) => [node.name, square])).toEqual([["fox", [2, 2]]]);
    grid.side = 10;
    expect([node.x, node.y]).toEqual([-5, -5]);
    grid.columns = 2;
    expect([grid.things, grid.squareOf(node)]).toEqual([[], undefined]);
  });

  it("tells of choices and of other squares, and of nothing under a button", async () => {
    const { grid, play } = await open({ choices: [[0, 0], [1, 0]] }, [{ kind: "Button", name: "go", text: "Go", x: -75, y: -75, width: 20, height: 20 }]);
    play.tapSquare("board", [1, 0]);
    play.tapSquare("board", [3, 3]);
    play.tap(10, 10);
    play.tap(125, 25);
    expect(heard).toEqual(["choose 1,0", "tap 3,3", "world"]);
    expect(() => play.tapSquare("board", [0, 0])).toThrow("can't be tapped now");
    grid.visible = false;
    play.wait(0.02);
    play.tap(155, 25);
    expect(heard.at(-1)).toBe("world");
    expect(() => (grid.choices = [[9, 9]])).toThrow("no square [9,9]");
  });

  it("hears the keys when it is asked to", async () => {
    const { grid, play } = await open({ choices: [[2, 2]] });
    play.press("right");
    expect([grid.chosen, heard]).toEqual([undefined, []]);
    grid.keys = true;
    for (const key of ["right", "use", "up", "use", "up", "up"]) play.press(key);
    expect([grid.chosen, heard]).toEqual([[2, 0], ["point 2,2", "choose 2,2", "point 2,1", "tap 2,1", "point 2,0"]]);
    grid.keys = false;
    play.press("down");
    expect(grid.chosen).toBe(undefined);
  });

  it("hears the mouse, and a recording has only the moves to another square", async () => {
    const { play, options } = await open({ choices: [[0, 0]] });
    for (const x of [125, 126, 130, 139, 142, 155]) play.point(x, 25);
    play.point(10, 10);
    play.point(125, 25);
    play.point();
    const pointed = ["point 0,0", "point 1,0", "point -", "point 0,0", "point -"];
    expect(heard).toEqual(pointed);
    const { recording } = play, points = recording.entries.filter(([, what]) => what === "point");
    expect(points.map(([, , at]) => at)).toEqual([[125, 25], [142, 25], [10, 10], [125, 25], []]);
    heard.length = 0;
    const again = await World.replay(options, recording);
    while (again.replaying) again.update(0.5);
    expect([heard, again.differs, again.recording.entries]).toEqual([pointed, undefined, recording.entries]);
  });

  it("marks squares in layers that can all be seen", async () => {
    const { grid } = await open({ columns: 2, rows: 1 }), before = grid.pieces;
    expect(grid.pieces).toBe(before);
    grid.mark("owl", [[0, 0], [1, 0]], { fill: "#0000ff", edge: "#ffffff" });
    grid.mark("bear", [[1, 0]], { fill: "#ff0000", edge: "#000000", text: "asleep" });
    const boxes = grid.pieces.flatMap((piece) => (piece.kind === "box" ? [piece] : [])), edges = boxes.filter(({ edge }) => edge);
    expect(boxes.filter(({ width, color }) => width === 30 && color !== "#00000000").map(({ x, color }) => [x, color])).toEqual([[-15, "#0000ff"], [15, "#0000ff"], [15, "#ff000080"]]);
    expect(edges.map(({ x, width, edge }) => [x, width, edge])).toEqual([[-15, 29, "#ffffff"], [15, 29, "#ffffff"], [15, 23, "#000000"]]);
    expect(grid.pieces.filter(({ kind }) => kind === "words")).toMatchObject([{ text: "asleep", x: 15 }]);
    expect(grid.marks).toEqual([{ name: "owl", squares: [[0, 0], [1, 0]] }, { name: "bear", squares: [[1, 0]], text: "asleep" }]);
    grid.mark("owl", [[0, 0]], { fill: "#0000ff" });
    grid.unmark("bear");
    expect(grid.marks.map(({ name, squares }) => [name, squares.length])).toEqual([["owl", 1]]);
    grid.unmark();
    expect(grid.pieces).toEqual(before);
    expect(() => grid.mark("owl", [[2, 0]], {})).toThrow("no square [2,0]");
    expect(() => grid.mark("owl", [], { fill: "blue" })).toThrow('fill of the mark "owl"');
  });

  it("draws a line around squares together", async () => {
    const { grid } = await open({ columns: 3, rows: 3 }), lines = () => grid.pieces.flatMap((piece) => (piece.kind === "box" && piece.color === "#ff0000" ? [[piece.x - piece.width / 2, piece.y - piece.height / 2, piece.x + piece.width / 2, piece.y + piece.height / 2]] : []));
    grid.mark("row", [[0, 0], [1, 0], [1, 0]], { edge: "#ff0000", around: true });
    // Above and below both squares, and at the two ends. Nothing between them.
    expect(lines()).toEqual([[-45, -45, -15, -43], [-45, -17, -15, -15], [-45, -45, -43, -15], [-15, -45, 15, -43], [-15, -17, 15, -15], [13, -45, 15, -15]]);
    // Inside another line, and around a corner that goes inward: both lines meet there.
    grid.mark("row", [[0, 0]], { edge: "#00ff00" });
    grid.mark("bend", [[0, 0], [0, 1], [1, 1]], { edge: "#ff0000", around: true });
    const inner = lines();
    expect(inner.length).toBe(8);
    expect(inner).toContainEqual([-20, -45 + 3, -18, -15 + 5]);
    expect(inner).toContainEqual([-20, -12, 12, -10]);
  });

  it("says what is wrong in a scene file", async () => {
    await expect(open({ columns: 0 })).rejects.toThrow("whole number of columns");
    await expect(open({ children: [fox([6, 0])] })).rejects.toThrow("no square [6,0]");
    await expect(open({}, [fox([0, 0])])).rejects.toThrow("square");
  });
});

describe("drawings", () => {
  it("has an arrow between two places, which leaves room at its ends", async () => {
    const { play } = await open({}, [{ kind: "Arrow", name: "way", from: [0, 0], to: [40, 0], gap: 5, width: 4 }]), arrow = play.world.root.find("way", Arrow);
    const corners = () => (arrow.pieces[0] as { corners: number[] }).corners;
    expect([corners().length, Math.min(...corners().filter((_, i) => i % 2 === 0)), Math.max(...corners().filter((_, i) => i % 2 === 0))]).toEqual([14, 5, 35]);
    expect(play.look().sees.find(({ node }) => node === "way")!.shows).toBe("arrow from 0, 0 to 40, 0");
    arrow.to = { x: 8, y: 0 };
    expect(arrow.pieces).toEqual([]);
  });

  it("has a dial in parts", async () => {
    const { play } = await open({}, [{ kind: "Dial", name: "turns", parts: 2, filled: 1 }]), dial = play.world.root.find("turns", Dial);
    expect([dial.pieces.map(({ color }) => color), dial.says]).toEqual([["#ffd166", "#00000080"], "1 of 2"]);
    // The first part is the right half.
    expect((dial.pieces[0] as { corners: number[] }).corners.filter((_, i) => i % 2 === 0).every((x) => x > 0)).toBe(true);
    dial.filled = 5;
    expect(dial.says).toBe("2 of 2");
    expect(() => (dial.parts = 0)).toThrow("whole number of parts");
  });
});

it("has squares that lie flat, for a picture that is seen from in front and above", async () => {
  const { grid, play } = await open({ rows: 4, cell: [30, 18], choices: [[1, 3]] }, []);
  expect([grid.cell, grid.side, grid.placeOf([0, 0]), grid.placeOf([5, 3])]).toEqual([[30, 18], 30, { x: -75, y: -27 }, { x: 75, y: 27 }]);
  for (const square of [[0, 0], [5, 3], [1, 2]] as const) expect(grid.squareAt(grid.placeOf(square))).toEqual(square);
  expect(grid.squareAt({ x: 0, y: 40 })).toBeUndefined();
  const pieces = () => grid.pieces.filter((piece) => piece.kind === "box"), lines = pieces().filter(({ width, height }) => width === 1 || height === 1);
  expect(pieces()[0]).toMatchObject({ width: 180, height: 72 });
  expect([lines.filter(({ width }) => width === 1).every(({ height }) => height === 72), Math.max(...lines.filter(({ height }) => height === 1).map(({ y }) => y))]).toEqual([true, 36]);
  // It can change while the game runs, and whoever is on it goes along.
  const fox = new Node(play.world.root, "fox");
  grid.put(fox, [0, 3]);
  grid.cell = [30, 10];
  expect({ x: fox.x, y: fox.y }).toEqual({ x: -75, y: 15 });
  grid.side = 20;
  expect(grid.cell).toEqual([20, 20]);
});
