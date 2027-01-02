/** A value as shown in the debugger: a short text, plus its parts if it has any. */
export interface Value {
  text: string;
  children?: [name: string, value: Value][];
}

/** One recorded moment: a line about to run, or a function about to return. */
export interface Step {
  file: string;
  line: number;
  /** Where the statement begins on its line. */
  column?: number;
  /** Name of the function being run. */
  name: string;
  variables: [name: string, value: Value][];
  /** The latest step of each function waiting for this one, nearest caller first, as positions in the recording. */
  callers: number[];
  /** Present when the function is about to return. */
  returned?: Value;
  /** How many lines had been printed by then, when that is known. */
  printed?: number;
}

export interface Recording {
  steps: Step[];
  /** The step to show first. */
  start: number;
  /** The error that stopped the code, if one did. */
  error?: string;
  /** The step that the error came from, if it was recorded. */
  failed?: number;
  /** True when the code ran on after the last recorded step. */
  truncated: boolean;
}

/** Breakpoints, written as "file:line". */
export type Breakpoints = ReadonlySet<string>;

/** Does the code stop here? Several statements on one line count as one stop, unless a loop came back to it. */
export function isStop(steps: Step[], index: number, breakpoints: Breakpoints): boolean {
  const step = steps[index]!;
  if (step.returned || !breakpoints.has(`${step.file}:${step.line}`)) return false;
  const previous = steps[index - 1];
  return !(previous && previous.file === step.file && previous.line === step.line && !previous.returned
    && previous.callers.length === step.callers.length && (step.column ?? 0) > (previous.column ?? -1));
}

export type Move = "continue" | "over" | "into" | "out" | "back";

/** Where a debugger button leads, or undefined when the recording has nothing further. */
export function nextStep(steps: Step[], from: number, move: Move, breakpoints: Breakpoints): number | undefined {
  if (move === "back") return from > 0 ? from - 1 : undefined;
  const depth = steps[from]!.callers.length;
  for (let i = from + 1; i < steps.length; i++) {
    const to = steps[i]!.callers.length;
    if (move === "into" || (move === "over" && to <= depth) || (move === "out" && to < depth)) return i;
    if (isStop(steps, i, breakpoints)) return i;
  }
  return undefined;
}
