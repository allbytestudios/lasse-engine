// Runs in a worker, inside a sandboxed frame or in Node. The program follows this code as a call to `__jqRun` (see script.ts).
import { describe } from "@lasse-engine/studio/src/debug/recorder";

const MAX_LINES = 200;
const MAX_TEXT = 1000;

const output: string[] = [];
/** False while the programs above run, which shouldn't print again. */
let ready = false;
console.log = (...values: unknown[]) => {
  if (!ready || output.length > MAX_LINES) return;
  const text = values.map((value) => (typeof value === "string" ? value : describe(value).text)).join(" ");
  output.push(output.length === MAX_LINES ? "(no more lines are shown)" : text.slice(0, MAX_TEXT));
};

const send = postMessage.bind(self);

interface Ended {
  values: Record<string, unknown>;
  /** The questions of a test, asked where the program's variables are. */
  questions: (() => unknown)[];
}

Object.assign(self, {
  /** `before` is how many lines come before the program's first line. `expected` gives the values that a test compares with. */
  __jqRun(before: number, program: (onReady: () => void) => Ended, expected: (() => unknown)[]) {
    try {
      const { values, questions } = program(() => (ready = true));
      send({
        output: [...output], // what a question prints doesn't count
        values: Object.entries(values).map(([name, value]) => [name, copy(value)]),
        expected: expected.map((value) => copy(value())),
        answers: questions.map((ask) => {
          try {
            return { yes: ask() === true };
          } catch (error) {
            return { yes: false, error: messageOf(error) };
          }
        }),
      });
    } catch (error) {
      const place = error instanceof Error ? error.stack?.match(/(?:blob:[^\s)]*?|\[worker eval\]|evalmachine\.[^\s)]*?):(\d+):\d+/) : undefined;
      send({ output, error: { message: messageOf(error), ...(!ready && { above: true }), ...(place && { line: Number(place[1]) - before }) } });
    }
  },
});

const messageOf = (error: unknown) => (error instanceof Error ? error.message : `It threw ${describe(error).text}.`);

/** Functions and the like can't leave the worker, but their description can. */
function copy(value: unknown): { text: string; value?: unknown } {
  const { text } = describe(value);
  try {
    return { text, value: structuredClone(value) };
  } catch {
    return { text };
  }
}
