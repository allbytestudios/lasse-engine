import { parse } from "acorn";
import { transform } from "sucrase";
import { guardLoops } from "./debug/guard";
import { instrument } from "./debug/instrument";

export type CompileResult =
  /** `lines` are the lines that can hold a breakpoint; only filled in for debugging. */
  | { code: string; lines: Set<number> }
  | { error: string; line?: number };

/**
 * Turns a TypeScript file into JavaScript that uses `require` and `exports`, keeping line numbers. Finds syntax
 * errors but does not check types. With `true`, the code also records what it does, for debugging. With `"loops"`, endless loops can be stopped (see `LoopGuard`).
 */
export function compile(source: string, extra: boolean | "loops" = false): CompileResult {
  try {
    let { code } = transform(source, { transforms: ["typescript"], disableESTransforms: true });
    let lines = new Set<number>();
    const program = parse(code, { ecmaVersion: "latest", sourceType: "module", locations: true, preserveParens: true });
    if (extra === true) ({ code, lines } = instrument(code, program));
    if (extra === "loops") code = guardLoops(code, program);
    return { code: transform(code, { transforms: ["imports"], disableESTransforms: true }).code, lines };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    const at = text.match(/^(?:Error transforming [^:]*: )?(.*?)\s*\((\d+):\d+\)$/s);
    return at ? { error: at[1]!, line: Number(at[2]) } : { error: text };
  }
}
