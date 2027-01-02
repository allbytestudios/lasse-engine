import type { Recording, Step, Value } from "../debug/steps";

/** Sent by the sandboxed frame. `file` and `line` are in the learner's code, when known. */
export type FrameMessage =
  | { type: "ready" }
  | { type: "log"; message: string }
  | { type: "error"; message: string; file?: string; line?: number }
  | { type: "paused"; recording: Recording };

export interface RunRequest {
  gameId: string;
  /** The learner's files as JavaScript. */
  files: { path: string; code: string }[];
  /** Breakpoints as "file:line". Only has an effect on code compiled for debugging. */
  breakpoints: string[];
}

/** Sent to the sandboxed frame. */
export type StudioMessage =
  | ({ type: "run" } & RunRequest)
  | { type: "breakpoints"; breakpoints: string[] }
  | { type: "resume" };

const MAX_STEPS = 20_000;

/** Checks a message from the frame. The frame runs learner code, so it could send anything. */
export function parseFrameMessage(data: unknown): FrameMessage | undefined {
  if (!isObject(data)) return undefined;
  switch (data.type) {
    case "ready":
      return { type: "ready" };
    case "log":
      return typeof data.message === "string" ? { type: "log", message: data.message.slice(0, 2000) } : undefined;
    case "error": {
      if (typeof data.message !== "string") return undefined;
      return {
        type: "error",
        message: data.message.slice(0, 500),
        ...(typeof data.file === "string" && { file: data.file }),
        ...(isIndex(data.line) && { line: data.line }),
      };
    }
    case "paused": {
      const recording = parseRecording(data.recording);
      return recording && { type: "paused", recording };
    }
    default:
      return undefined;
  }
}

function parseRecording(data: unknown): Recording | undefined {
  if (!isObject(data) || !Array.isArray(data.steps) || data.steps.length > MAX_STEPS) return undefined;
  const steps = data.steps.map(parseStep);
  if (!steps.every((step) => step !== undefined)) return undefined;
  if (!isIndex(data.start) || data.start >= steps.length) return undefined;
  return {
    steps,
    start: data.start,
    truncated: data.truncated === true,
    ...(typeof data.error === "string" && { error: data.error.slice(0, 500) }),
  };
}

function parseStep(data: unknown, index: number): Step | undefined {
  if (!isObject(data)) return undefined;
  const { file, line, column, name, callers } = data;
  const variables = parseEntries(data.variables, 0);
  if (typeof file !== "string" || !isIndex(line) || line < 1 || typeof name !== "string" || !variables) return undefined;
  if (!Array.isArray(callers) || !callers.every((at) => isIndex(at) && at < index)) return undefined;
  const returned = parseValue(data.returned, 0);
  return { file, line, name, variables, callers, ...(returned && { returned }), ...(Number.isInteger(column) && { column: column as number }) };
}

function parseEntries(data: unknown, depth: number): [string, Value][] | undefined {
  if (!Array.isArray(data) || depth > 10) return undefined;
  const entries: [string, Value][] = [];
  for (const entry of data) {
    const value = Array.isArray(entry) ? parseValue(entry[1], depth) : undefined;
    if (!value || typeof entry[0] !== "string") return undefined;
    entries.push([entry[0], value]);
  }
  return entries;
}

function parseValue(data: unknown, depth: number): Value | undefined {
  if (!isObject(data) || typeof data.text !== "string") return undefined;
  const children = parseEntries(data.children, depth + 1);
  return children ? { text: data.text, children } : { text: data.text };
}

function isObject(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null;
}

function isIndex(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}
