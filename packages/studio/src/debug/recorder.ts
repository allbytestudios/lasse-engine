import { isStop, type Breakpoints, type Recording, type Step, type Value } from "./steps";

/** Steps kept before the first stop (at most twice this) and after it. */
const KEEP = 3000;
/** Steps allowed while handling one event, before the code is taken to be stuck in a loop. */
const LIMIT = 100_000;

/**
 * Records instrumented code (see instrument.ts) while it handles one event, such as a click. When the event has been
 * handled, `onStop` gets the recording if a breakpoint was reached or the code failed.
 */
export class Recorder {
  breakpoints: Breakpoints = new Set();
  /** Stops at the very first step, whatever the breakpoints say. */
  atOnce = false;
  /** Says how many lines have been printed. */
  printed: (() => number) | undefined;
  private steps: Step[] = [];
  /** How many old steps were dropped. Frames hold positions counted from the very first step. */
  private dropped = 0;
  private count = 0;
  private frames: { name: string; step: number }[] = [];
  private stop: number | undefined;
  private failure: { error: unknown; step: number; escaped: boolean } | undefined;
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
      this.failure = { error, step: this.dropped + this.steps.length - 1, escaped: false };
    }
    if (this.frames.length === 1) this.failure!.escaped = true;
  }

  private record(file: string, line: number, variables: object, { column, ...returned }: { column?: number; value?: unknown }): void {
    if (this.truncated || this.describing) return;
    if (this.stop === undefined && this.steps.length >= 2 * KEEP) {
      this.steps.splice(0, KEEP);
      this.dropped += KEEP;
    } else if (this.stop !== undefined && this.dropped + this.steps.length > this.stop + KEEP) {
      this.truncated = true;
      return;
    }
    const frame = this.frames[this.frames.length - 1]!;
    // Reading a value can run the learner's own getters, which must not be recorded.
    this.describing = true;
    try {
      this.steps.push({
        file,
        line,
        name: frame.name,
        variables: Object.entries(variables).map(([name, value]) => [name, describe(value)]),
        callers: this.frames.slice(0, -1).reverse().map((caller) => caller.step),
        ...(column !== undefined && { column }),
        ...("value" in returned && { returned: describe(returned.value) }),
        ...(this.printed && { printed: this.printed() }),
      });
    } finally {
      this.describing = false;
    }
    frame.step = this.dropped + this.steps.length - 1;
    if (this.stop === undefined && (this.atOnce || isStop(this.steps, this.steps.length - 1, this.breakpoints))) this.stop = frame.step;
  }

  /** It is over. For code that runs in one go, whoever runs it can say so. */
  finish(): void {
    const { steps, dropped, failure, truncated } = this;
    const error = failure?.escaped ? failure.error : undefined;
    const start = this.stop ?? (failure?.escaped ? failure.step : undefined);
    this.steps = [];
    this.frames = [];
    this.dropped = this.count = 0;
    this.stop = this.failure = undefined;
    this.active = this.truncated = false;
    if (start === undefined || start < dropped) return;
    for (const step of steps) step.callers = step.callers.map((at) => at - dropped).filter((at) => at >= 0);
    this.onStop({
      steps,
      start: start - dropped,
      truncated,
      ...(failure?.escaped && { error: error instanceof Error ? error.message : String(error) }),
    });
  }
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
