// Runs in a Web Worker inside a sandboxed frame. The learner's program follows this code as a call to `__jqProgram`.
import { describe } from "@lasse-engine/studio/src/debug/recorder";

const MAX_LINES = 200;
const MAX_TEXT = 1000;

const output: string[] = [];
/** False while programs above it run, which shouldn't print again. */
let ready = false;
console.log = (...values: unknown[]) => {
  if (!ready || output.length > MAX_LINES) return;
  const text = values.map((value) => (typeof value === "string" ? value : describe(value).text)).join(" ");
  output.push(output.length === MAX_LINES ? "(no more lines are shown)" : text.slice(0, MAX_TEXT));
};

const send = postMessage.bind(self);

Object.assign(self, {
  /** `before` is how many lines come before the program's first line. */
  __jqProgram(before: number, program: (onReady: () => void) => Record<string, unknown>) {
    try {
      const values = Object.entries(program(() => (ready = true))).map(([name, value]) => [name, copy(value)]);
      send({ output, values });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const place = error instanceof Error ? error.stack?.match(/blob:[^\s)]*?:(\d+):\d+/) : undefined;
      send({ output, error: { message, ...(!ready && { above: true }), ...(place && { line: Number(place[1]) - before }) } });
    }
  },
});

/** Functions and the like can't leave the worker, but their description can. */
function copy(value: unknown): { text: string; value?: unknown } {
  const { text } = describe(value);
  try {
    return { text, value: structuredClone(value) };
  } catch {
    return { text };
  }
}
