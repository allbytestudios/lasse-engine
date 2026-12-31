import { readFileSync } from "node:fs";
import { guides } from "@lasse-engine/games/guides";
import { describe, expect, it } from "vitest";
import { compile } from "../compile";
import { rows } from "../guide/diagrams";
import { testCode } from "../tests/code";
import { blank, imports, isBlank, lineOf, outline, parts } from "../outline";
import { parseResult } from "./frame";
import { isolate } from "./isolate";
import { isSame, runChecks } from "./run";

const { guide, finished } = guides["tic-tac-toe"]!;
const ids = Object.keys(guide.functions);
const read = (path: string) => readFileSync(new URL(`../../../games/src/tictactoe/${path}`, import.meta.url), "utf8");
const files = ["board", "winning", "turn", "display"].map((name) => {
  const path = `functions/${name}.ts`;
  return { path, source: read(path) };
});
const functions = outline(files, ids);

/** Checks function `id` as the studio does, with the file's text changed by `edit`. */
function check(id: string, edit = (source: string) => source) {
  const { path } = functions.find((item) => item.id === id)!;
  const source = edit(files.find((file) => file.path === path)!.source.replaceAll("\r\n", "\n"));
  const exports: Record<string, unknown> = {};
  new Function("require", "exports", "__finished", isolate(source, id, ids))(() => finished, exports, finished);
  return runChecks(id, exports[id], guide.functions[id]!.checks);
}

const replace = (from: string, to: string) => (source: string) => {
  expect(source).toContain(from);
  return source.replace(from, () => to);
};

it("teaches the functions in the game's order, each using only earlier ones", () => {
  expect(ids).toEqual(finished.functionIds);
  for (const { id, uses } of functions) {
    for (const used of uses) expect(ids.indexOf(used), `${id} uses ${used}`).toBeLessThan(ids.indexOf(id));
  }
  expect(functions.find((item) => item.id === "playTurn")!.uses).toEqual(["isCellEmpty", "placeMark", "nextPlayer", "isGameOver"]);
});

it("explains the parts of files that really exist, in their order", () => {
  for (const [path, { parts: contents = [] }] of Object.entries(guide.files)) {
    const lines = contents.map(({ name }) => {
      const line = lineOf(read(path).replaceAll("\r\n", "\n"), name);
      expect(line, `${name} in ${path}`).toBeGreaterThan(1 - Number(name === "Mark"));
      return line;
    });
    expect(lines, path).toEqual([...lines].sort((a, b) => a - b));
  }
});

it("reads what files import and functions are given", () => {
  const all = Object.keys(guide.files).map((path) => ({ path, source: read(path) }));
  const uses = imports(all);
  expect(uses.get("functions/turn.ts")).toEqual(["types.ts", "functions/board.ts", "functions/winning.ts"]);
  expect(uses.get("engine/scene.ts")).toEqual(expect.arrayContaining(["core", "engine/assets.ts", "functions/display.ts", "types.ts"]));
  expect(rows([{ id: "a", uses: ["b"] }, { id: "b", uses: [] }, { id: "c", uses: ["a", "b"] }])).toEqual([["b"], ["a"], ["c"]]);
  expect(parts("f(a: Board, b: number): Mark | null")).toEqual({ given: [{ name: "a", type: "Board" }, { name: "b", type: "number" }], returns: "Mark | null" });
  expect(parts("f(): Board")).toEqual({ given: [], returns: "Board" });
});

it("explains every file and gives every function examples", () => {
  expect(Object.keys(guide.files).sort()).toEqual([...files.map((file) => file.path), "engine/assets.ts", "engine/scene.ts", "types.ts"].sort());
  for (const id of ids) expect(guide.functions[id]!.checks.some((item) => item.example), id).toBe(true);
});

describe.each(ids)("%s", (id) => {
  it("passes when finished and fails when blank", () => {
    const { total } = check(id);
    expect(check(id)).toEqual({ passed: total, total, cases: Array(total).fill({}) });
    const empty = check(id, (source) => blank(source, ids));
    expect(empty).toMatchObject({ passed: 0, failure: { detail: `${id} is not built yet` } });
  });

  it("can be built while the rest of its file is still blank", () => {
    const others = ids.filter((other) => other !== id);
    expect(check(id, (source) => blank(source, others)).failure).toBeUndefined();
  });
});

it("blanks functions without breaking the file", () => {
  for (const { source } of files) {
    const result = blank(source, ids);
    expect(compile(result)).not.toHaveProperty("error");
    expect(result.split("export function").length).toBe(source.split("export function").length);
  }
  expect(isBlank(blank(files[0]!.source, ["placeMark"]), "placeMark")).toBe(true);
  expect(isBlank(blank(files[0]!.source, ["placeMark"]), "createBoard")).toBe(false);
});

it.each([
  ["createBoard", "Array<Cell>(9).fill(null)", "Array<Cell>(9)"],
  ["createBoard", "Array<Cell>(9).fill(null)", "shared;\n}\nconst shared: Board = Array<Cell>(9).fill(null);\nfunction unused() {"],
  ["isCellEmpty", "=== null", "!== null"],
  ["isCellEmpty", "board[cell] === null", "board[cell] !== 'X'"],
  ["placeMark", "[...board]", "board"],
  ["placeMark", "next[cell] = mark", "next[cell] = 'X'"],
  ["nextPlayer", '? "O" : "X"', '? "O" : "O"'],
  ["isBoardFull", "cell < 9", "cell < 8"],
  ["isBoardFull", "cell = 0", "cell = 1"],
  ["getWinningLine", "!isCellEmpty(board, a) && ", ""],
  ["getWinningLine", ", [2, 4, 6]", ""],
  ["getWinningLine", " && board[a] === board[c]", ""],
  ["getWinner", "board[line[0]!]!", '"X"'],
  ["isGameOver", " || isBoardFull(board)", ""],
  ["isGameOver", "getWinner(board) !== null || ", ""],
  ["cellAtPoint", "row * 3 + column", "column * 3 + row"],
  ["cellAtPoint", " || y >= boardSize", ""],
  ["cellAtPoint", "x < 0 || ", ""],
  ["playTurn", "isGameOver(state.board) || ", ""],
  ["playTurn", " || !isCellEmpty(state.board, cell)", ""],
  ["playTurn", "isGameOver(board) ? state.player : ", ""],
  ["statusMessage", 'if (isBoardFull(state.board)) return "Draw!";\n', ""],
  ["statusMessage", "  const winner", '  if (isBoardFull(state.board)) return "Draw!";\n  const winner'],
  ["soundForTurn", '  if (!allowed) return "invalid";\n', ""],
  ["soundForTurn", '  if (getWinner(board)) return "win";\n  if (isBoardFull(board)) return "draw";', '  if (isBoardFull(board)) return "draw";\n  if (getWinner(board)) return "win";'],
])("catches a mistake in %s: %s → %s", (id, from, to) => {
  expect(check(id, replace(from, to)).failure).toBeDefined();
});

it("accepts other ways of writing a function, with helpers", () => {
  const arrow = 'const other = { X: "O", O: "X" } as const;\nexport const nextPlayer = (player: Mark): Mark => other[player];';
  expect(check("nextPlayer", replace('export function nextPlayer(player: Mark): Mark {\n  return player === "X" ? "O" : "X";\n}', arrow)).failure).toBeUndefined();
  expect(check("playTurn", replace('export function nextPlayer(player: Mark): Mark {\n  return player === "X" ? "O" : "X";\n}', arrow)).failure).toBeUndefined();
  expect(check("nextPlayer", replace("export function nextPlayer", "function nextPlayer")).failure!.detail).toContain("missing");
});

it("compares by value", () => {
  expect(isSame({ a: [1, null] }, { a: [1, null] })).toBe(true);
  for (const [a, b] of [[[1], [1, 2]], [Array(2), [null, null]], [{ a: 1 }, { b: 1 }], [[], {}], [null, undefined], ["1", 1]]) {
    expect(isSame(a, b)).toBe(false);
  }
});

it("reports every case, with what came back", () => {
  const { passed, failure, cases } = check("isCellEmpty", replace("=== null", '!== "X"'));
  expect(passed).toBe(3);
  expect(cases).toEqual([{}, {}, { detail: "isCellEmpty returned true", json: "true" }, {}]);
  expect(failure!.detail).toBe(cases![2]!.detail);
  // A list with gaps would look like a list of nulls in JSON, so it is left out.
  expect(check("createBoard", replace(".fill(null)", "")).cases![0]).not.toHaveProperty("json");
});

it("writes a test as code that does the same", () => {
  const { checks } = guide.functions.placeMark!;
  const run = (placeMark: unknown) => {
    const failures: string[] = [];
    new Function("placeMark", "isSame", "fail", testCode("placeMark", ["board", "cell", "mark"], checks[0]!))(
      placeMark, isSame, (text: string) => failures.push(text));
    return failures;
  };
  expect(run(finished.placeMark)).toEqual([]);
  expect(run((board: unknown[], cell: number, mark: string) => ((board[cell] = mark), board))).toEqual(["placeMark changed board"]);
  expect(run(() => null)).toEqual(["placeMark returned"]);
  expect(testCode("createBoard", [], guide.functions.createBoard!.checks[1]!)).toContain("createBoard() === result");
});

it("does not trust results from the frame", () => {
  const failure = { name: "a", detail: "b" };
  const cases = [{}, { detail: "b", json: "[1]", extra: 1 }];
  expect(parseResult({ passed: 1, failure, cases }, 2).cases).toEqual([{}, { detail: "b", json: "[1]" }]);
  expect(parseResult({ passed: 1, failure, cases: [{}, { detail: "b", json: "{" }] }, 2).cases).toEqual([{}, { detail: "b" }]);
  for (const bad of ["x", [{}], [{}, {}], [null, null]]) expect(parseResult({ passed: 1, failure, cases: bad }, 2)).not.toHaveProperty("cases");
  expect(parseResult({ passed: 3, total: 3 }, 3)).toEqual({ passed: 3, total: 3 });
  expect(parseResult("timeout", 3).failure!.detail).toContain("endless loop");
  for (const bad of [null, {}, { passed: 9 }, { passed: 1 }, { passed: -1, failure: { name: "a", detail: "b" } }, { passed: 1, failure: { name: 1 } }]) {
    expect(parseResult(bad, 3)).toMatchObject({ passed: 0, total: 3, failure: {} });
  }
});
