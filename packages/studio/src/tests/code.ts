import type { Check } from "@lasse-engine/games/guides";

const write = (value: unknown) => JSON.stringify(value, null, 1).replace(/\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]");

/** Writes out what `runChecks` does for one test, as code. `names` are the function's parameters. */
export function testCode(id: string, names: string[], check: Check): string {
  const call = `${id}(${names.join(", ")})`;
  return [
    ...(names.length > 0 ? ["// Set up: what the function is given", ...names.map((name, i) => `const ${name} = ${write(check.args[i])};`), ""] : []),
    "// Run your function",
    `const result = ${call};`,
    "",
    "// The answer must be right",
    `const expected = ${write(check.returns)};`,
    `if (!isSame(result, expected)) fail("${id} returned", result);`,
    ...(names.length > 0 ? [
      "",
      "// What it was given must not have changed",
      ...names.map((name, i) => `if (!isSame(${name}, ${write(check.args[i])})) fail("${id} changed ${name}");`),
    ] : []),
    ...(check.fresh ? ["", "// A second call must make a new one", `if (${call} === result) fail("${id} returned the same list twice");`] : []),
  ].join("\n");
}
