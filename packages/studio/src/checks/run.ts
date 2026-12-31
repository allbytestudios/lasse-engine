import type { Check } from "@lasse-engine/games/guides";
import { describe } from "../debug/recorder";

/** How one check went. */
export interface CaseResult {
  /** What went wrong. Missing when it passed. */
  detail?: string;
  /** What the function returned, as JSON, if it can be written that way. */
  json?: string;
}

export interface CheckResult {
  passed: number;
  total: number;
  /** The first check that failed, and what happened instead. */
  failure?: { name: string; detail: string };
  /** One for each check, in order. Missing when they could not run. */
  cases?: CaseResult[];
}

/** Tries a function against its checks. */
export function runChecks(id: string, target: unknown, checks: Check[]): CheckResult {
  let passed = 0;
  let failure: CheckResult["failure"];
  const cases: CaseResult[] = [];
  for (const check of checks) {
    const result = typeof target === "function" ? tryCheck(id, target, check) : { detail: `${id} is missing, or not exported` };
    const { detail } = result;
    cases.push(result);
    if (detail === undefined) passed++;
    else failure ??= { name: check.name, detail };
  }
  return { passed, total: checks.length, ...(failure && { failure }), cases };
}

function tryCheck(id: string, target: Function, check: Check): CaseResult {
  const args = structuredClone(check.args);
  try {
    const result: unknown = target(...args);
    if (!isSame(result, check.returns)) return { detail: `${id} returned ${describe(result).text}`, ...asJson(result) };
    if (!isSame(args, check.args)) return { detail: `${id} changed a value it was given. Make a copy and change that instead.` };
    if (check.fresh && target(...args) === result) return { detail: `${id} returned the same list twice. Make a new one each time.` };
    return {};
  } catch (error) {
    return { detail: error instanceof Error ? error.message : `${id} threw ${describe(error).text}` };
  }
}

/** Only for values that JSON keeps exactly: it would turn a missing cell into null, for example. */
function asJson(value: unknown): { json?: string } {
  try {
    const json = JSON.stringify(value);
    return isSame(JSON.parse(json), value) ? { json } : {};
  } catch {
    return {};
  }
}

/** Compares plain values, lists, objects, maps and sets by what they hold. The order in a map or a set doesn't count. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true; // so 0 and -0 are the same
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return Object.is(a, b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Map || b instanceof Map) {
    return a instanceof Map && b instanceof Map && a.size === b.size && [...a].every(([key, value]) => b.has(key) && isSame(value, b.get(key)));
  }
  if (a instanceof Set || b instanceof Set) return a instanceof Set && b instanceof Set && a.size === b.size && [...a].every((value) => b.has(value));
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  // Not Object.keys for lists: gaps, as in `new Array(9)`, must not count as values.
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length
    && (!Array.isArray(a) || a.length === (b as unknown[]).length)
    && keys.every((key) => Object.hasOwn(b, key) && isSame((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}
