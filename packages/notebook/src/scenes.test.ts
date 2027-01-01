import { describe, expect, it } from "vitest";
import { runProgram, runTest } from "./run";
import { nodeRunner } from "./node";
import { callOnLine, changeInCode, sceneTypes } from "./scenes";

const runner = nodeRunner({ limit: 700 });
/** The code after a control was changed. */
function changed(source: string, name: string, before: unknown, value: unknown, call = 0): string | undefined {
  return changeInCode(source, call, name, before, value)?.sort((a, b) => b.from - a.from).reduce((text, { from, to, insert }) => text.slice(0, from) + insert + text.slice(to), source);
}

describe("a program that shows scenes", () => {
  it("says which ones, with their settings and lines", async () => {
    const { scenes, error } = await runProgram(runner, 'const enemy: string = "bear";\nscene("fight", {\n  enemy, armor: slider(3, 0, 10), loud: toggle(true), tint: color("#ffcc00"), weapon: choice("club", "claws"),\n}, { name: "Hard" });\nfor (const n of [1, 2]) scene("fight", { n });');
    expect(error).toBeUndefined();
    expect(scenes).toEqual([
      { scene: "fight", title: "Hard", line: 2, settings: {
        enemy: { value: "bear" }, armor: { value: 3, control: { kind: "slider", low: 0, high: 10, step: 1 } }, loud: { value: true, control: { kind: "toggle" } },
        tint: { value: "#ffcc00", control: { kind: "color" } }, weapon: { value: "club", control: { kind: "choice", options: ["club", "claws"] } },
      } },
      { scene: "fight", line: 5, settings: { n: { value: 1 } } }, { scene: "fight", line: 5, settings: { n: { value: 2 } } },
    ]);
  });

  it("doesn't show those of a program above, and can have a slider of its own", async () => {
    const above = ['const size = slider(4);\nscene("one");', "function slider(n: number) { return n * 2; }"];
    expect((await runProgram(runner, 'scene("two", { size: size + 1 });', { above })).scenes).toEqual([{ scene: "two", line: 1, settings: { size: { value: 5 } } }]);
    expect((await runProgram(runner, 'scene("two", { size: slider(4) });', { above })).scenes[0]!.settings).toEqual({ size: { value: 8 } });
  });

  it("says what is wrong, with the line", async () => {
    expect((await runProgram(runner, '\nscene("a", { b: slider(30, 0, 10) });')).error).toMatchObject({ line: 2, message: expect.stringContaining("doesn't fit") });
    expect((await runProgram(runner, "for (;;) scene('a');")).error?.message).toContain("at most 6");
    expect((await runProgram(runner, "scene();")).error?.message).toContain("needs the name");
  });

  it("has types for these words, without moving a line", async () => {
    expect(sceneTypes("const a = 1;", ["b"])).toEqual(["b"]);
    expect(sceneTypes("scene('a', { b: slider(1) });", [])[0]!.split("\n")).toHaveLength(2);
    expect(sceneTypes("function slider() {}\nslider();", [])).toEqual([]);
    expect((await runTest(runner, "const a: number = slider(1);\nscene('a', { a });\nconst b: string = slider(2);", [], { types: true })).cases[0]?.detail).toMatch(/line 3/);
  });
});

describe("a control", () => {
  const code = 'scene("a", { x: slider(3, 0, 10), "y": slider(-2, -5, 5) });\nscene("b", { x: slider(3), on: toggle(true), who: choice("bear", \'wolf\'), tint: color("#aabbcc") });';
  it("writes its value where it stands", () => {
    expect(changed(code, "x", 3, 7)).toBe(code.replace("slider(3, 0", "slider(7, 0"));
    expect(changed(code, "y", -2, 4)).toBe(code.replace("slider(-2", "slider(4"));
    expect(changed(code, "x", 3, 7.5, 1)).toBe(code.replace("slider(3)", "slider(7.5)"));
    expect(changed(code, "on", true, false, 1)).toBe(code.replace("true", "false"));
    expect(changed(code, "who", "bear", "wolf", 1)).toBe(code.replace('"bear", \'wolf\'', '\'wolf\', "bear"'));
    expect(changed(code, "tint", "#aabbcc", "#000000", 1)).toBe(code.replace("#aabbcc", "#000000"));
  });

  it("leaves the code alone when the value isn't right there, or is another one by now", () => {
    expect(changed('scene("a", { x: slider(n, 0, 9) });', "x", 3, 4)).toBeUndefined();
    expect(changed('scene("a", { x: slider(1 + 2) });', "x", 3, 4)).toBeUndefined();
    expect(changed('scene("a", settings);', "x", 3, 4)).toBeUndefined();
    expect(changed(code, "x", 5, 4)).toBeUndefined();
    expect(changed(code, "z", 3, 4)).toBeUndefined();
    expect(changed(code, "x", 3, 4, 2)).toBeUndefined();
  });

  it("knows its call by the line, if there is only one", () => {
    expect([callOnLine(code, 1), callOnLine(code, 2), callOnLine(code, 3), callOnLine('scene("a"); scene("b");', 1)]).toEqual([0, 1, undefined, undefined]);
  });
});
