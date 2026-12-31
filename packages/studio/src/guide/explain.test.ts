import { readFileSync } from "node:fs";
import { guides } from "@lasse-engine/games/guides";
import { expect, it } from "vitest";
import { outline } from "../outline";
import { findTopic } from "./explain";

const { guide } = guides["tic-tac-toe"]!;
const read = (path: string) =>
  readFileSync(new URL(`../../../games/src/tictactoe/${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const functions = outline(
  ["board", "winning", "turn", "display"].map((name) => ({ path: `functions/${name}.ts`, source: read(`functions/${name}.ts`) })),
  Object.keys(guide.functions),
);

/** Looks up `word` on the first line that contains `text`. */
function find(path: string, text: string, word?: string) {
  const source = read(path);
  const line = source.split("\n").findIndex((item) => item.includes(text)) + 1;
  expect(line, text).toBeGreaterThan(0);
  const { name, kind, path: at, exact } = findTopic(guide, functions, source, { path, line, word });
  return [name, kind, at, exact];
}

it("explains functions, types and engine parts, also from other files", () => {
  expect(find("functions/turn.ts", "const board = placeMark", "placeMark")).toEqual(["placeMark", "function", "functions/board.ts", true]);
  expect(find("functions/turn.ts", "export function nextPlayer", "Mark")).toEqual(["Mark", "type", "types.ts", true]);
  expect(find("engine/scene.ts", "this.takeTurn(cell)", "takeTurn")).toEqual(["takeTurn", "engine", "engine/scene.ts", true]);
  expect(find("engine/scene.ts", "color: COLORS.text", "COLORS")).toEqual(["COLORS", "engine", "engine/assets.ts", true]);
});

it("does not mix up equal names in files that don't share them", () => {
  // "button" is explained in assets.ts, but here it is something else.
  expect(find("engine/scene.ts", 'button("restart"', "button")).toEqual(["constructor", "engine", "engine/scene.ts", false]);
});

it("falls back to what is around the word", () => {
  expect(find("functions/turn.ts", "const board = placeMark", "board")).toEqual(["playTurn", "function", "functions/turn.ts", false]);
  expect(find("engine/scene.ts", "private state!", "state")).toEqual(["TicTacToeScene", "engine", "engine/scene.ts", false]);
  expect(find("types.ts", "Whose turn it is")).toEqual(["GameState", "type", "types.ts", false]);
  expect(find("types.ts", "The nine cells")).toEqual(["types.ts", "file", "types.ts", false]);
  expect(find("functions/turn.ts", "// Taking turns")).toEqual(["functions/turn.ts", "file", "functions/turn.ts", false]);
});

it("copes with code that is being changed", () => {
  expect(findTopic(guide, functions, "", { path: "functions/turn.ts", line: 1, word: "x" }).kind).toBe("file");
});
