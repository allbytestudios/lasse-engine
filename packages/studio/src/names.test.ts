import { gameSources } from "@lasse-engine/games/sources";
import { describe, expect, it } from "vitest";
import { explainError, redLine } from "./errors";
import { findName, shapeBefore, type CodeFile } from "./names";

const one = (source: string): CodeFile[] => [{ path: "a.ts", source }];
/** Follows the name at the n-th place where `text` stands, and gives the lines it is made and used on. */
function lines(source: string, text: string, nth = 0) {
  let at = -1;
  for (let i = 0; i <= nth; i++) at = source.indexOf(text, at + 1);
  const found = findName(one(source), "a.ts", at);
  const line = (from: number) => source.slice(0, from).split("\n").length;
  return found && [line(found.made.from), ...found.uses.map(({ from }) => line(from))];
}

describe("following names", () => {
  it("finds where a variable is made and used", () => {
    expect(lines("let total = 0;\nfor (const price of [1]) {\n  total = total + price;\n}", "total", 2)).toEqual([1, 3, 3]);
  });

  it("keeps two variables with the same name apart", () => {
    const code = "const x = 1;\nfunction f(x) {\n  return x;\n}\nf(x);";
    expect(lines(code, "x", 0)).toEqual([1, 5]);
    expect(lines(code, "x", 2)).toEqual([2, 3]);
    expect(lines("for (let i = 0; i < 2; i++) {}\nfor (let i = 5; i > 2; i--) {}", "i <")).toEqual([1, 1, 1]);
  });

  it("knows the short way to write an object, and leaves other words alone", () => {
    expect(lines("const a = 1;\nconst b = { a };", "a =")).toEqual([1, 2]);
    expect(lines("console.log(1);", "console")).toBeUndefined();
  });

  it("follows names from file to file in the game", () => {
    const { files } = gameSources["tic-tac-toe"]!;
    const turn = files.find(({ path }) => path.endsWith("turn.ts"))!;
    const state = findName(files, turn.path, turn.source.indexOf("GameState"))!;
    expect(state.made.path).toBe("types.ts");
    expect(new Set(state.uses.map(({ path }) => path)).size).toBeGreaterThan(1);
    for (const { path, from, to } of [state.made, ...state.uses]) {
      expect(files.find((file) => file.path === path)!.source.slice(from, to)).toBe("GameState");
    }
  });
});

describe("what stands before a dot", () => {
  const shape = (source: string) => shapeBefore(one(source), "a.ts", source.lastIndexOf("."));
  it("is known when the code says so plainly", () => {
    expect(shape("const xs = [1];\nxs.")?.kind).toBe("list");
    expect(shape("const xs = [\"a\"];\nxs[0].")?.kind).toBe("text");
    expect(shape("const xs = [\"a\"];\nfor (const x of xs) {\n  x.\n}")?.kind).toBe("text");
    expect(shape("console.")?.kind).toBe("console");
    expect(shape("interface S { board: string[] }\nfunction f(s: S) {\n  s.board.\n}")?.kind).toBe("list");
    expect(shape("interface S { board: string[] }\nfunction f(s: S) {\n  s.\n}")).toMatchObject({ kind: "object", members: [{ name: "board", type: "string[]" }] });
  });

  it("is not guessed", () => {
    expect(shape("const n = 5;\nn.")).toBeUndefined();
    expect(shape("unknown.")).toBeUndefined();
  });
});

describe("errors in plain words", () => {
  it("says which part has no value", () => {
    const error = "Cannot read properties of undefined (reading 'length')";
    expect(explainError(error, "  if (words[i].length > 4) {")).toContain("`words` exists, but it doesn't have a value at that position");
    expect(explainError(error, "a[i].length > b[i].length")).toContain("Something on this line");
    expect(explainError("total is not defined")).toContain("no variable named `total`");
    const constant = "Assignment to constant variable.";
    expect(explainError(constant, "if (player = computer) {")).toContain("use `===`");
    expect(explainError(constant, "while (a = 3) {")).toContain("use `===`");
    for (const line of ["count = count + 1;", "if (a === b) a = 2;".slice(12), "for (const x of y) { n = x; }"]) expect(explainError(constant, line)).toContain("`let`");
    expect(explainError("something else")).toBeUndefined();
    expect(redLine("Unterminated string constant")).toContain("the closing quote is missing");
    expect(explainError('Unexpected token, expected ")"')).toBe("A `)` is missing here.");
  });
});
