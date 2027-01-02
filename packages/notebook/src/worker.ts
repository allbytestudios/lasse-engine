// Runs in a worker, inside a sandboxed frame or in Node. The program follows this code as a call to `__jqRun` (see script.ts).
import { describe, Recorder } from "@lasse-engine/studio/src/debug/recorder";
import type { Recording } from "@lasse-engine/studio/src/debug/steps";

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

// ---- Scenes: what the program asks for is shown by the page. ----

type Simple = string | number | boolean;
/** A value that can be changed below the scene. In a calculation it counts as its value. */
class Changeable {
  constructor(readonly value: Simple, readonly control: object) {}
  valueOf() { return this.value; }
  toString() { return String(this.value); }
}
const scenes: object[] = [];
const MOST_SCENES = 6;
/** How many lines come before the program's own. */
let linesBefore = 0;

/** The lines of the program that an error went through, from the inside out. Those of what comes before the program are 0 or less. */
const linesIn = (error: Error) => [...(error.stack ?? "").matchAll(/(?:blob:[^\s)]*?|\[worker eval\]|evalmachine\.[^\s)]*?):(\d+):\d+/g)].map(([, line]) => Number(line) - linesBefore);
/** One of the words below was used in a wrong way. The mistake is where the program calls it. */
class Misuse extends Error {}

const numbers = (what: string, ...values: unknown[]) => {
  if (!values.every(Number.isFinite)) throw new Misuse(`${what} needs numbers, such as ${what}(3, 0, 10).`);
};
Object.assign(self, {
  slider(value: number, low = Math.min(0, value * 2), high = Math.max(10, value * 2), step?: number) {
    step ??= [value, low, high].every(Number.isInteger) ? 1 : (high - low) / 100;
    numbers("slider", value, low, high, step);
    if (low >= high || value < low || value > high || step <= 0) throw new Misuse(`slider(${value}, ${low}, ${high}) doesn't fit: the value comes first, then the lowest and the highest.`);
    return new Changeable(value, { kind: "slider", low, high, step });
  },
  toggle(value: boolean) {
    if (typeof value !== "boolean") throw new Misuse("toggle needs true or false.");
    return new Changeable(value, { kind: "toggle" });
  },
  choice(...options: Simple[]) {
    if (options.length === 0 || !options.every((one) => ["string", "number", "boolean"].includes(typeof one))) throw new Misuse('choice needs the values to choose from, such as choice("bear", "wolf").');
    return new Changeable(options[0]!, { kind: "choice", options });
  },
  color(value: string) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Misuse('color needs a color such as "#ffcc00".');
    return new Changeable(value, { kind: "color" });
  },
  scene(name: string, settings: Record<string, unknown> = {}, { name: title }: { name?: string } = {}) {
    if (!ready) return; // a program above, which has its own place to show it
    if (typeof name !== "string") throw new Misuse('scene needs the name of a scene first, such as scene("battle/fight").');
    if (scenes.length >= MOST_SCENES) throw new Misuse(`A program can show at most ${MOST_SCENES} scenes.`);
    const line = linesIn(new Error()).find((at) => at > 0);
    scenes.push({
      scene: name, line, ...(title !== undefined && { title: String(title) }),
      settings: Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, value instanceof Changeable ? { value: value.value, control: value.control } : { value: copy(value).value }])),
    });
  },
});

// ---- The files that a tested file imports ----

type Exports = Record<string, unknown>;
const files = new Map<string, { links: Record<string, string>; make(require: (to: string) => Exports, exports: Exports): void; exports?: Exports }>();
Object.assign(self, {
  __jqFile: (path: string, links: Record<string, string>, make: () => void) => void files.set(path, { links, make }),
  /** The tested file itself, which others can import too. */
  __jqOwn: (path: string, exports: Exports) => void files.set(path, { links: {}, make() {}, exports }),
  __jqNeed: need,
});
function need(path: string): Exports {
  const file = files.get(path)!;
  if (!file.exports) file.make((to) => need(file.links[to]!), (file.exports = {}));
  return file.exports;
}

// ---- Debugging ----

let recording: Recording | undefined;
let recorder: { all: Recorder; program: ReturnType<Recorder["forFile"]> } | undefined;
Object.assign(self, {
  /** The program is about to begin, and says each step that it takes to what this gives. */
  __jqDebug(breakpoints: string[]) {
    const all = new Recorder((made) => (recording = made)), program = all.forFile("program");
    all.breakpoints = new Set(breakpoints);
    all.atOnce = breakpoints.length === 0;
    all.printed = () => output.length;
    recorder = { all, program };
    program.enter("the program");
    return program;
  },
});
/** What was recorded, to send along. */
function recorded(error?: { thrown: unknown }): { recording?: Recording } {
  if (error) recorder?.program.fail(error.thrown);
  recorder?.all.finish();
  return recording ? { recording } : {};
}

interface Ended {
  values: Record<string, unknown>;
  /** The questions of a test, asked where the program's variables are. */
  questions: (() => unknown)[];
}

Object.assign(self, {
  /** `before` is how many lines come before the program's first line. `expected` gives the values that a test compares with. */
  __jqRun(before: number, program: (onReady: () => void) => Ended, expected: (() => unknown)[]) {
    linesBefore = before;
    try {
      const { values, questions } = program(() => (ready = true));
      send({
        ...recorded(),
        scenes: [...scenes],
        output: [...output], // what a question prints doesn't count
        values: Object.entries(values).map(([name, value]) => [name, copy(value)]),
        expected: expected.map((value) => copy(value())),
        answers: questions.map((ask) => {
          try {
            const answer = ask();
            return { yes: answer === true, text: describe(answer).text };
          } catch (error) {
            return { yes: false, error: messageOf(error) };
          }
        }),
      });
    } catch (error) {
      const lines = error instanceof Error ? linesIn(error) : [], line = error instanceof Misuse ? lines.find((at) => at > 0) : lines[0];
      send({ ...recorded({ thrown: error }), output, error: { message: messageOf(error), ...(!ready && { above: true }), ...(line !== undefined && { line }) } });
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
