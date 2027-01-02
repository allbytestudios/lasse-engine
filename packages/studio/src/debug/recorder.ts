import { isStop, type Breakpoints, type Recording, type Step, type Value } from "./steps";

/** Steps kept before the first stop (at most twice this) and after it. */
const KEEP = 3000;
/** Steps allowed while handling one event, before the code is taken to be stuck in a loop. */
const LIMIT = 100_000;

/** The `this` of a method, and its private fields. */
class Self {
  constructor(readonly value: unknown, readonly hidden: object) {}
}
/** One function that is running, with its latest step and what that was made from. */
interface Frame { name: string; step: number; last?: { file: string; line: number; variables: object } }

/**
 * Records instrumented code (see instrument.ts) while it handles one event, such as a click. When the event has been
 * handled, `onStop` gets the recording if a breakpoint was reached or the code failed.
 */
export class Recorder {
  breakpoints: Breakpoints = new Set();
  /** Stops at the very first step, or where an error came from, whatever the breakpoints say. */
  atOnce = false;
  /** Says how many lines have been printed. */
  printed: (() => number) | undefined;
  private steps: Step[] = [];
  /** How many old steps were dropped. Frames hold positions counted from the very first step. */
  private dropped = 0;
  private count = 0;
  private frames: Frame[] = [];
  /** The first steps, when there are more than can be kept and nothing has stopped yet. */
  private first: Step[] | undefined;
  private stop: number | undefined;
  private failure: { error: unknown; step: number; /** The line again, when it had called other functions since. */ again?: Step | undefined; escaped: boolean } | undefined;
  private truncated = false;
  private active = false;
  private describing = false;

  constructor(private readonly onStop: (recording: Recording) => void) {}

  /** The `__jq` object for one file. */
  forFile(file: string) {
    return {
      enter: (name: string) => this.enter(name),
      exit: () => void this.frames.pop(),
      fail: (error: unknown) => this.fail(error),
      self: (value: () => unknown, hidden?: () => object): Self | undefined => {
        try {
          return new Self(value(), hidden?.() ?? {});
        } catch {
          return undefined; // before `super()`, or before its fields are there
        }
      },
      step: (line: number, variables: object, column: number) => this.step(file, line, variables, column),
      ret: <T>(line: number, variables: object, value: T): T => {
        this.record(file, line, variables, { value });
        return value;
      },
    };
  }

  private enter(name: string): void {
    if (!this.active) {
      this.active = true;
      // Runs once the event has been handled, before the next frame is drawn.
      queueMicrotask(() => this.finish());
    }
    this.frames.push({ name, step: -1 });
  }

  private step(file: string, line: number, variables: object, column: number): void {
    this.record(file, line, variables, { column });
    if (++this.count > LIMIT) throw new Error("Stopped after 100,000 steps. Is there an endless loop?");
  }

  private fail(error: unknown): void {
    if (this.failure?.error !== error) {
      const { last, step } = this.frames[this.frames.length - 1]!, latest = this.dropped + this.steps.length - 1;
      this.failure = { error, step: latest, again: last && step !== latest && !this.truncated && !this.describing ? this.make(last.file, last.line, last.variables, {}) : undefined, escaped: false };
    }
    if (this.frames.length === 1) this.failure!.escaped = true;
  }

  private record(file: string, line: number, variables: object, { column, ...returned }: { column?: number; value?: unknown }): void {
    if (this.truncated || this.describing) return;
    if (this.stop === undefined && this.steps.length >= 2 * KEEP) {
      const gone = this.steps.splice(0, KEEP);
      this.first ??= gone;
      this.dropped += KEEP;
    } else if (this.stop !== undefined && this.dropped + this.steps.length > this.stop + KEEP) {
      this.truncated = true;
      return;
    }
    const frame = this.frames[this.frames.length - 1]!;
    this.steps.push(this.make(file, line, variables, { ...(column !== undefined && { column }), ...returned }));
    frame.step = this.dropped + this.steps.length - 1;
    frame.last = { file, line, variables };
    if (this.stop === undefined && isStop(this.steps, this.steps.length - 1, this.breakpoints)) this.stop = frame.step;
  }

  private make(file: string, line: number, variables: object, { column, ...returned }: { column?: number; value?: unknown }): Step {
    // Reading a value can run the learner's own getters, which must not be recorded.
    this.describing = true;
    try {
      return {
        file,
        line,
        name: this.frames[this.frames.length - 1]!.name,
        variables: Object.entries(variables).flatMap(([name, value]): [string, Value][] => (name === "this" ? (value instanceof Self ? [[name, describeSelf(value)]] : []) : [[name, describe(value)]])),
        callers: this.frames.slice(0, -1).reverse().map((caller) => caller.step),
        ...(column !== undefined && { column }),
        ...("value" in returned && { returned: describe(returned.value) }),
        ...(this.printed && { printed: this.printed() }),
      };
    } finally {
      this.describing = false;
    }
  }

  /** It is over. For code that runs in one go, whoever runs it can say so. */
  finish(): void {
    const { failure, atOnce, first } = this, { escaped = false, error, again } = failure ?? {};
    let { steps, dropped, truncated } = this, failed: number | undefined;
    if (escaped && !truncated) {
      if (again) steps.push(again);
      failed = again ? dropped + steps.length - 1 : failure!.step;
    }
    let start = this.stop ?? failed;
    if (start === undefined && atOnce && steps.length > 0) {
      start = 0;
      if (first) [steps, dropped, truncated] = [first, 0, true];
    }
    this.steps = [];
    this.frames = [];
    this.dropped = this.count = 0;
    this.stop = this.failure = this.first = undefined;
    this.active = this.truncated = false;
    if (start === undefined || start < dropped) return;
    for (const step of steps) step.callers = step.callers.map((at) => at - dropped).filter((at) => at >= 0);
    this.onStop({
      steps,
      start: start - dropped,
      truncated,
      ...(failed !== undefined && { failed: failed - dropped }),
      ...(escaped && { error: error instanceof Error ? error.message : String(error) }),
    });
  }
}

/** An object from the inside: with the private fields, which nothing else can see. */
function describeSelf({ value, hidden }: Self): Value {
  const seen = describe(value), more = Object.entries(hidden).map(([name, item]): [string, Value] => [name, describe(item, 1)]);
  if (more.length === 0) return seen;
  const children = [...more, ...(seen.children ?? [])];
  return { text: shorten(`{${children.map(([name, item]) => `${name}: ${item.text}`).join(", ")}}`), children };
}

const MAX_CHILDREN = 100;
const MAX_TEXT = 80;

/** Copies a value into a form that can be shown, as it is right now. */
export function describe(value: unknown, depth = 0): Value {
  if (typeof value === "string") return { text: shorten(JSON.stringify(value)) };
  if (typeof value === "function") return { text: `function ${value.name || "(anonymous)"}` };
  if (typeof value !== "object" || value === null) return { text: Object.is(value, -0) ? "-0" : String(value) };
  if (depth >= 4) return { text: "…" };
  try {
    if (value instanceof Error) return { text: shorten(`${value.name}: ${value.message}`) };
    const entries: [string, unknown][] = value instanceof Map
      ? [...value].map(([key, item]) => [describe(key, 4).text, item])
      : value instanceof Set
        ? [...value].map((item, i) => [String(i), item])
        : Object.entries(value);
    const children = entries.slice(0, MAX_CHILDREN)
      .map(([name, item]): [string, Value] => [name, describe(item, depth + 1)]);
    const text = Array.isArray(value)
      ? `[${children.map(([, item]) => item.text).join(", ")}]`
      : `{${children.map(([name, item]) => `${name}: ${item.text}`).join(", ")}}`;
    return children.length > 0 ? { text: shorten(text), children } : { text };
  } catch {
    return { text: "(can't be read)" };
  }
}

function shorten(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}
