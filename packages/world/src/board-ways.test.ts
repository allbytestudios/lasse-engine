import { describe, expect, it } from "vitest";
import { Grid, type Square, type StepsFrom } from "./board";
import type { NodeFile, ProjectFile } from "./files";
import { Play } from "./play";

const kinds = { "#": { name: "wall", blocks: true, hides: true }, "~": { name: "web", cost: 2, fill: "#808080" }, "o": { name: "pit", blocks: true } };
const open = async (squares: string[], things: Record<string, Partial<NodeFile>> = {}, more: Partial<NodeFile> = {}) => {
  const children = Object.entries(things).map(([name, file]): NodeFile => ({ name, ...file }));
  const play = await Play.start({ project: { sheets: {}, scenes: { a: { children: [{ kind: "Grid", name: "board", side: 30, kinds, squares, children, ...more }] } } } as ProjectFile, scripts: {}, start: "a", seed: "a", screen: { width: 600, height: 400 } });
  const grid = play.world.root.find("board", Grid);
  return { play, grid, who: grid.children[0]! };
};
const steps = (way: { square: Square; cost: number }[] | undefined) => way?.map(({ square, cost }) => `${square.join()}=${cost}`).join(" ");

describe("a board with holes and kinds of squares", () => {
  it("knows its squares and what they are", async () => {
    const { grid } = await open(["..#", " ~"]);
    expect([grid.columns, grid.rows, grid.squares]).toEqual([3, 2, ["..#", " ~ "]]);
    expect([grid.has([0, 1]), grid.has([2, 1]), grid.has([2, 0])]).toEqual([false, false, true]);
    expect([grid.kindAt([0, 0]), grid.kindAt([1, 1]).name]).toEqual([{ sign: "." }, "web"]);
    grid.setKind([0, 0], "#");
    expect([grid.squares[0], grid.kindAt([0, 0]).blocks]).toEqual(["#.#", true]);
    expect(() => grid.setKind([0, 0], "x")).toThrow('"board" has no kind of square "x". There is ".", "#", "~", "o"');
    expect(() => grid.placeOf([0, 1])).toThrow("has no square [0,1]");
    expect(grid.squareAt(grid.placeOf([1, 1]))).toEqual([1, 1]);
  });

  it("says what is wrong in a file", async () => {
    await expect(open(["..x"])).rejects.toThrow('no kind of square "x"');
    await expect(open([".."], {}, { columns: 3 })).rejects.toThrow("it can't have both");
    await expect(open([".."], { big: { square: [1, 0], size: [2, 1] } })).rejects.toThrow("has no square [2,0]");
    await expect(open([".."], {}, { kinds: { "##": {} } })).rejects.toThrow('a kind of square has one sign, and not "##"');
    await expect(open([".."], {}, { cell: [40, 20] })).rejects.toThrow('Only with the form "diamond" can they differ');
  });

  it("lets the keys go over holes", async () => {
    const { grid, play } = await open([" . ."], {}, { keys: true });
    for (let i = 0; i < 2; i++) play.press("right");
    expect(grid.chosen).toEqual([3, 0]);
  });
});

describe("ways", () => {
  it("go around what blocks, and count what a square costs", async () => {
    const { grid, who } = await open([".#.", ".~.", "..."], { who: { square: [0, 0] } });
    expect(steps(grid.way(who, [2, 0]))).toBe("0,1=1 1,1=3 2,1=4 2,0=5");
    expect(steps(grid.reach(who, 2))).toBe("0,1=1 0,2=2");
    grid.setKind([1, 1], "#");
    expect(grid.way(who, [2, 0])!.at(-1)!.cost).toBe(6);
    grid.setKind([1, 2], "o");
    expect([grid.way(who, [2, 0]), grid.way(who, [0, 0])]).toEqual([undefined, []]);
  });

  it("take the cost from the game when it has its own", async () => {
    const { grid, who } = await open([".~#~."], { who: { square: [0, 0] } });
    expect(grid.way(who, [4, 0], { cost: (_, usual) => (usual === Infinity ? 1 : usual) })!.at(-1)!.cost).toBe(6);
    expect(grid.way(who, [1, 0], { cost: () => 0.5 })!.at(-1)!.cost).toBe(0.5);
    expect(() => grid.reach(who, 3, { cost: () => NaN })).toThrow("can't cost NaN");
  });

  it("are closed by others, unless the game says otherwise", async () => {
    const { grid, who } = await open(["....."], { who: { square: [0, 0] }, friend: { square: [1, 0] }, drop: { square: [3, 0] } });
    expect(grid.reach(who, 9)).toEqual([]);
    const through = (thing: { name: string }) => (thing.name === "friend" ? "pass" : thing.name === "drop");
    expect(steps(grid.reach(who, 9, { through }))).toBe("2,0=2 3,0=3 4,0=4");
    expect([steps(grid.way(who, [3, 0], { through })), grid.way(who, [1, 0], { through })]).toEqual(["1,0=1 2,0=2 3,0=3", undefined]);
  });

  it("need room for all squares of something large, and take the dearest", async () => {
    const { grid, who } = await open(["....", "..~.", "#..."], { troll: { square: [0, 0], size: [2, 2] } });
    expect(grid.squaresOf(who)).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
    expect(steps(grid.reach(who, 9))).toBe("1,0=2 2,0=4 1,1=4 2,1=6");
    expect([who.x, who.y]).toEqual([-30, -15]);
    expect(grid.nodesOn([1, 1])).toEqual([who]);
    expect(() => grid.move(who, [3, 0])).toThrow("has no square [4,0]");
  });

  it("go in the steps that the game gives, such as for something long that turns", async () => {
    const { grid, who } = await open(["...", "...", "#.."], { ox: { square: [0, 0], size: [1, 2] } });
    // A step to its side lays it down that way.
    const swap: StepsFrom = ({ square: [x, y], size: [wide, high] }) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([right, down]) => ({
      square: [x + right, y + down], size: (wide > high ? right === 0 : down === 0) ? [high, wide] : [wide, high],
    }));
    const [side] = grid.reach(who, 1, { steps: swap });
    expect(grid.reach(who, 1, { steps: swap })).toEqual([{ square: [1, 0], size: [2, 1], cost: 1 }]);
    expect(grid.reach(who, 1)).toEqual([{ square: [1, 0], size: [1, 2], cost: 1 }]);
    grid.put(who, side!.square, { size: side!.size });
    expect(grid.squaresOf(who)).toEqual([[1, 0], [2, 0]]);
  });

  it("know which way someone looks, when a turn is a step too", async () => {
    const { grid, who } = await open(["...", ".#."], { snail: { square: [0, 0] } });
    const ahead = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] } as const, names = Object.keys(ahead);
    const steps: StepsFrom = ({ square: [x, y], facing }) => {
      const [right, down] = ahead[facing as "up"], at = names.indexOf(facing!);
      return [{ square: [x + right, y + down] }, ...[1, 3].map((by) => ({ square: [x, y] as const, facing: names[(at + by) % 4]!, cost: 0.5 }))];
    };
    const way = grid.way(who, [2, 1], { steps, facing: "up" })!;
    expect(way.map(({ square, facing, cost }) => `${square.join()} ${facing} ${cost}`)).toEqual(["0,0 right 0.5", "1,0 right 1.5", "2,0 right 2.5", "2,0 down 3", "2,1 down 4"]);
    expect(grid.way(who, { square: [0, 0], facing: "down" }, { steps, facing: "up" })!.at(-1)!.cost).toBe(1);
  });

  it("are the cheapest there are, on many boards", async () => {
    let seed = 7;
    const chance = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let round = 0; round < 25; round++) {
      const squares = Array.from({ length: 7 }, () => Array.from({ length: 8 }, () => (chance() < 0.2 ? "#" : chance() < 0.3 ? "~" : chance() < 0.1 ? " " : ".")).join(""));
      squares[0] = `.${squares[0]!.slice(1)}`;
      const { grid, who } = await open(squares, { who: { square: [0, 0] } });
      // The slow way: until nothing gets cheaper any more.
      const best = new Map([["0,0", 0]]);
      for (let changed = true; changed;) {
        changed = false;
        for (const [key, cost] of [...best]) {
          const [x, y] = key.split(",").map(Number) as [number, number];
          for (const to of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Square[]) {
            if (!grid.has(to) || grid.kindAt(to).blocks) continue;
            const sum = cost + (grid.kindAt(to).cost ?? 1);
            if (sum < (best.get(to.join()) ?? Infinity)) { best.set(to.join(), sum); changed = true; }
          }
        }
      }
      best.delete("0,0");
      const found = grid.reach(who, 1000);
      expect(new Map(found.map(({ square, cost }) => [square.join(), cost]))).toEqual(best);
      expect(found.map(({ cost }) => cost)).toEqual(found.map(({ cost }) => cost).sort((a, b) => a - b));
      for (const { square, cost } of found) {
        const way = grid.way(who, square)!;
        expect(way.at(-1)).toMatchObject({ square, cost });
        for (const [i, { square: [x, y] }] of way.entries()) { const [a, b] = way[i - 1]?.square ?? [0, 0]; expect(Math.abs(a - x) + Math.abs(b - y)).toBe(1); }
      }
    }
  });
});

describe("distance, sight and areas", () => {
  it("measures between the nearest squares", async () => {
    const { grid, who } = await open([".....", ".....", "....."], { troll: { square: [0, 0], size: [2, 2] } });
    expect([grid.distance(who, [3, 2]), grid.distance(who, [2, 2]), grid.distance(who, [2, 2], { firstDiagonalFree: true }), grid.distance(who, [4, 0], { firstDiagonalFree: true })]).toEqual([3, 2, 1, 3]);
  });

  it("sees past everything but what hides, the same both ways", async () => {
    const { grid } = await open(["..#..", ".o...", "....#", ".#..."]);
    expect([grid.sees([0, 0], [4, 0]), grid.sees([0, 1], [3, 1]), grid.sees([0, 0], [2, 0])]).toEqual([false, true, true]);
    const all = grid.block([0, 0], [5, 4]);
    for (const a of all) for (const b of all) expect(grid.sees(a, b)).toBe(grid.sees(b, a));
  });

  it("hits each square that something covers", async () => {
    const { grid, who } = await open(["....", "....", " ..."], { troll: { square: [1, 0], size: [2, 2] }, fly: { square: [3, 2] } });
    expect(grid.plus([0, 1], 2).map((square) => square.join()).sort()).toEqual(["0,0", "0,1", "1,1", "2,1"]);
    expect(grid.line([0, 1], [1, 0], 9)).toEqual([[1, 1], [2, 1], [3, 1]]);
    expect(grid.hits(grid.line([0, 1], [1, 0], 9))).toEqual([{ node: who, squares: [[1, 1], [2, 1]] }]);
    expect(grid.hits(grid.block([2, 1], [2, 2])).map(({ node, squares }) => [node.name, squares.length])).toEqual([["troll", 1], ["fly", 1]]);
  });
});

describe("a board of diamonds", () => {
  it("has its columns down to the right and its rows down to the left", async () => {
    const { grid, play } = await open(["...", "..."], {}, { form: "diamond", cell: [120, 70], choices: [[2, 0]] });
    expect([grid.placeOf([1, 0]).x - grid.placeOf([0, 0]).x, grid.placeOf([1, 0]).y - grid.placeOf([0, 0]).y]).toEqual([60, 35]);
    expect([grid.placeOf([0, 1]).x - grid.placeOf([0, 0]).x, grid.placeOf([0, 1]).y - grid.placeOf([0, 0]).y]).toEqual([-60, 35]);
    for (const square of grid.block([0, 0], [3, 2])) {
      const { x, y } = grid.placeOf(square);
      for (const [right, down] of [[0, 0], [55, 0], [-55, 0], [0, 32], [0, -32], [28, 16]] as const) expect(grid.squareAt({ x: x + right, y: y + down })).toEqual(square);
    }
    const heard: string[] = [];
    grid.on("choose", (square) => heard.push(square.join()));
    play.tapSquare("board", [2, 0]);
    expect(heard).toEqual(["2,0"]);
  });
});

describe("walking a way", () => {
  const start = async () => {
    const { grid, who, play } = await open([".....", "....."], { who: { square: [0, 0] } }), said: string[] = [];
    return { grid, who, play, said, way: grid.way(who, [3, 0])!, over: (arrived: boolean) => void said.push(arrived ? "there" : "not there") };
  };

  it("goes step by step, and takes as long as the steps together", async () => {
    const { grid, who, play, said, way, over } = await start();
    grid.walk(who, way, { seconds: 0.1, before: (from, to) => void said.push(`${from.square.join()}>${to.square.join()}`), after: ({ square }) => void said.push(square.join()), then: over });
    play.wait(0.28);
    expect(said).toEqual(["0,0>1,0", "1,0", "1,0>2,0", "2,0", "2,0>3,0"]);
    play.wait(0.05);
    expect([said.slice(5), grid.squareOf(who), who.x]).toEqual([["3,0", "there"], [3, 0], grid.placeOf([3, 0]).x]);
  });

  it("stands still while the game does something, and goes on or not", async () => {
    const { grid, who, play, said, way, over } = await start();
    grid.walk(who, way, { seconds: 0.1, before: ({ square }) => (square[0] === 1 ? 1 : undefined), after: ({ square }) => square[0] !== 2 && undefined, then: over });
    play.wait(0.9);
    expect([grid.squareOf(who), said]).toEqual([[1, 0], []]);
    play.wait(0.5);
    expect([grid.squareOf(who), said]).toEqual([[2, 0], ["not there"]]);
  });

  it("ends when something else moves or removes it, also while it waits", async () => {
    for (const waits of [false, true]) {
      const one = await start(), two = await start(), options = { before: () => (waits ? 1 : undefined) };
      one.grid.walk(one.who, one.way, { ...options, then: one.over });
      one.play.wait(0.1);
      one.grid.put(one.who, [4, 1]);
      one.play.wait(2);
      expect([one.said, one.grid.squareOf(one.who)]).toEqual([["not there"], [4, 1]]);
      two.grid.walk(two.who, two.way, { ...options, then: two.over });
      two.play.wait(0.1);
      two.who.remove();
      two.play.wait(2);
      expect(two.said).toEqual(["not there"]);
    }
  });

  it("can be cancelled, and is over at once without a step", async () => {
    const { grid, who, play, said, way, over } = await start(), cancel = grid.walk(who, way, { seconds: 0.2, then: over });
    play.wait(0.1);
    cancel();
    play.wait(1);
    expect([said, grid.squareOf(who), who.x]).toEqual([[], [1, 0], grid.placeOf([1, 0]).x]);
    grid.walk(who, [], { then: over });
    expect(said).toEqual(["there"]);
  });
});

it("takes the way with fewer turns when two cost the same", async () => {
  const { grid, who } = await open(["....", "....", "...."], { who: { square: [0, 0] } }), ahead = { right: [1, 0], down: [0, 1] } as const;
  const steps: StepsFrom = ({ square: [x, y], facing }) => (Object.keys(ahead) as (keyof typeof ahead)[]).map((way) => ({ square: [x + ahead[way][0], y + ahead[way][1]], facing: way, tie: way === facing ? 0 : 1 }));
  for (const [facing, turns] of [["right", 1], ["down", 1]] as const) {
    const way = grid.way(who, [3, 2], { steps, facing })!;
    expect([way.length, way.filter((at, i) => at.facing !== (way[i - 1]?.facing ?? facing)).length]).toEqual([5, turns]);
  }
});
