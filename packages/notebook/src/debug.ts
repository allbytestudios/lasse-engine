// What a debugged program sends back. Anyone's code runs where it comes from, so it could be anything.
import type { Recording } from "@lasse-engine/studio/src/tools";

type Step = Recording["steps"][number];
type Value = NonNullable<Step["returned"]>;
const MOST_STEPS = 10_000;

/** Where a debugged program stops. A breakpoint on a line without a statement counts for the next one that has one. */
export const stopsAt = (breakpoints: readonly number[], lines: ReadonlySet<number>): string[] => {
  const sorted = [...lines].sort((a, b) => a - b);
  return [...new Set(breakpoints.flatMap((line) => { const stop = sorted.find((one) => one >= line); return stop === undefined ? [] : [`program:${stop}`]; }))];
};

export function readRecording(data: unknown): Recording | undefined {
  const { steps, start, error, failed, truncated } = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > MOST_STEPS || !isPlace(start, steps.length)) return undefined;
  const read = steps.map((step) => readStep(step, steps.length));
  if (!read.every((step) => step !== undefined)) return undefined;
  return { steps: read as Step[], start: start as number, truncated: truncated === true, ...(typeof error === "string" && { error: error.slice(0, 300) }), ...(isPlace(failed, steps.length) && { failed: failed as number }) };
}

const isPlace = (value: unknown, most: number) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < most;

function readStep(data: any, most: number): Step | undefined {
  if (!Number.isInteger(data?.line) || data.line < 1 || !Array.isArray(data.variables) || !Array.isArray(data.callers) || !data.callers.every((at: unknown) => isPlace(at, most))) return undefined;
  const { returned, printed, column } = data;
  return { file: "program", line: data.line, name: String(data.name).slice(0, 100), callers: data.callers, variables: readPairs(data.variables), ...(returned !== undefined && { returned: readValue(returned) }), ...(Number.isInteger(printed) && { printed }), ...(Number.isInteger(column) && { column }) };
}
const readPairs = (data: unknown[], depth = 0): [string, Value][] => data.slice(0, 200).flatMap((pair): [string, Value][] => (Array.isArray(pair) ? [[String(pair[0]).slice(0, 100), readValue(pair[1], depth)]] : []));
function readValue(data: any, depth = 0): Value {
  const children = Array.isArray(data?.children) && depth < 6 ? readPairs(data.children, depth + 1) : [];
  return { text: String(data?.text).slice(0, 200), ...(children.length > 0 && { children }) };
}
