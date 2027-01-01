import { afterEach, describe, expect, it } from "vitest";
import { compile } from "../compile";
import { EndlessLoop, LoopGuard } from "./guard";

const guards: LoopGuard[] = [];
afterEach(() => { for (const guard of guards.splice(0)) guard.close(); });

/** Compiles the code with guarded loops and gives its `main`. */
function load(source: string, longest = 50, clock?: () => number): () => unknown {
  const compiled = compile(source, "loops");
  if ("error" in compiled) throw new Error(compiled.error);
  const guard = new LoopGuard(longest, clock), exports: { main?: () => unknown } = {};
  guards.push(guard);
  new Function("exports", "__jq", compiled.code)(exports, guard.forFile("a.ts"));
  return exports.main!;
}
function errorOf(run: () => unknown): unknown {
  try { run(); } catch (error) { return error; }
  return undefined;
}

describe("endless loops", () => {
  it.each([
    ["while (true) {}", 3], ["while (true);", 3], ["do {} while (true);", 3], ["for (;;) {}", 3], ["for (let i = 0; i < 1; i--) n++;", 3],
    ["for (const x of endless()) {}", 3], ["if (n === 0)\n    while (true) n++;", 4], ["for (;;) for (let i = 0; i < 3; i++) n++;", 3], ["for (;;) { try { n++; } catch {} }", 3],
  ])("are stopped, and the line is known: %s", (loop, line) => {
    const error = errorOf(load(`function* endless() { let i = 0; while (true) yield i++; }\nexport function main() { let n = 0;\n  ${loop}\n}`)) as EndlessLoop;
    expect(error).toBeInstanceOf(EndlessLoop);
    expect(error.file).toBe("a.ts");
    // The loop in `endless` also runs, and either may be the one that is noticed.
    expect(loop.includes("endless") ? [1, 3] : [line]).toContain(error.line);
  });

  it("don't change what other loops do", () => {
    expect(load(`export function main() {
      const seen = [];
      outer: for (let i = 0; i < 4; i++) for (const j of [1, 2, 3]) { if (j === 2) continue outer; if (i === 3) break outer; seen.push(i * 10 + j); }
      for (const key in { a: 1, b: 2 }) seen.push(key);
      let n = 3; while (n) n--; do n++; while (n < 5);
      return [...seen, n];
    }`)()).toEqual([1, 11, 21, "a", "b", 5]);
  });

  it.each(["const f = (n) => n < 2 ? n : f(n - 1) + f(n - 2);", "function f(n) { return n < 2 ? n : f(n - 1) + f(n - 2); }", "const f = function (n) { return n < 2 ? n : f(n - 1) + f(n - 2); };"])("are also those of functions that call each other: %s", (made) => {
    const error = errorOf(load(`${made}\nexport function main() { return f(60); }`)) as EndlessLoop;
    expect(error).toBeInstanceOf(EndlessLoop);
    expect([error.line, error.message]).toEqual([1, expect.stringContaining("Functions kept calling")]);
  });

  it("don't change what functions do", () => {
    expect(load(`class A { n = 1; get two() { return 2; } static make() { return new A(); } } class B extends A { constructor() { super(); this.n++; } }
      const add = (a) => (b) => a + b, object = () => ({ a: 1 }), strict = function () { "use strict"; return this; }, all = [];
      export function main() { for (const n of [1, 2]) all.push((() => n)()); for (const n of [3]) all.push([n].map((x) => x * 2)[0]), all.push(() => n)
        return [add(1)(2), object().a, strict() === undefined, new B().n, A.make().two, ...all.slice(0, 3)]; }`)()).toEqual([3, 1, true, 2, 2, 1, 2, 6]);
  });

  it("only count what runs without a pause", async () => {
    let time = 0;
    const main = load("export function main() { let n = 0; for (let i = 0; i < 5000; i++) n++; return n; }", 50, () => time);
    for (let i = 0; i < 5; i++) {
      main();
      time += 1000;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    main();
    time += 1000;
    expect(errorOf(main)).toBeInstanceOf(EndlessLoop);
  });
});
