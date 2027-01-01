import { parse } from "acorn";
import { transform } from "sucrase";
import { notAllowed, type Rules } from "./allowed";
import { guardLoops } from "./debug/guard";
import { instrument } from "./debug/instrument";

export type CompileResult =
  /** `lines` are the lines that can hold a breakpoint; only filled in for debugging. */
  | { code: string; lines: Set<number> }
  /** `stopped` says that the code can be read, but uses something that it can't use here. */
  | { error: string; line?: number; stopped?: true };

/**
 * Turns a TypeScript file into JavaScript that uses `require` and `exports`, keeping line numbers. Finds syntax
 * errors but does not check types. With `true`, the code also records what it does, for debugging. With `"loops"`, endless loops can be stopped (see `LoopGuard`).
 * What the code can't use is an error too, by `rules`. `false` leaves that out, for code that isn't going to run.
 */
export function compile(source: string, extra: boolean | "loops" = false, rules: Rules | false = {}): CompileResult {
  try {
    let { code } = transform(source, { transforms: ["typescript"], disableESTransforms: true });
    let lines = new Set<number>();
    const program = parse(code, { ecmaVersion: "latest", sourceType: "module", locations: true, preserveParens: true });
    const stopped = rules && notAllowed(code, program, rules);
    if (stopped) return { ...stopped, stopped: true };
    if (extra === true) ({ code, lines } = instrument(code, program));
    if (extra === "loops") code = guardLoops(code, program);
    return { code: transform(code, { transforms: ["imports"], disableESTransforms: true }).code, lines };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    const at = text.match(/^(?:Error transforming [^:]*: )?(.*?)\s*\((\d+):\d+\)$/s);
    return at ? { error: at[1]!, line: Number(at[2]) } : { error: text };
  }
}
