import worker from "../generated/checker";
import { closedPage } from "../sandbox/closed-page";
import type { CaseResult, CheckResult } from "./run";

/** Time for one function's checks, before it is taken to be stuck in a loop. */
const LIMIT_MS = 3000;

/** Runs scripts one by one, each in its own worker. A worker can be stopped even while it is stuck. */
const SCRIPT = `
addEventListener("message", async (event) => {
  if (event.source !== parent) return;
  for (const { id, code } of event.data) {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const result = await new Promise((resolve) => {
      const worker = new Worker(url);
      const timer = setTimeout(() => { worker.terminate(); resolve("timeout"); }, ${LIMIT_MS});
      const end = (value) => { clearTimeout(timer); worker.terminate(); resolve(value); };
      worker.onmessage = (event) => end(event.data);
      worker.onerror = (event) => { event.preventDefault(); end({ error: String(event.message) }); };
    });
    parent.postMessage({ id, result }, "*");
  }
}, { once: true });
parent.postMessage("ready", "*");`;

export interface CheckJob {
  id: string;
  /** The learner's function as JavaScript (see `isolate`). */
  code: string;
  total: number;
}

/** Runs scripts in a hidden sandboxed frame. Whatever they send back comes one at a time. The returned function stops it. */
export function runScripts(parent: HTMLElement, scripts: { id: string; code: string }[], onResult: (id: string, data: unknown) => void): () => void {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.hidden = true;
  frame.srcdoc = closedPage({ script: SCRIPT });
  const waiting = new Set(scripts.map(({ id }) => id));

  const stop = () => {
    removeEventListener("message", listen);
    frame.remove();
  };
  const listen = (event: MessageEvent) => {
    if (event.source !== frame.contentWindow) return;
    if (event.data === "ready") return frame.contentWindow!.postMessage(scripts, "*");
    const id = event.data?.id;
    if (!waiting.delete(id)) return;
    onResult(id, event.data.result);
    if (waiting.size === 0) stop();
  };
  addEventListener("message", listen);
  parent.append(frame);
  return stop;
}

/** Checks functions in a hidden sandboxed frame. Results come one at a time. The returned function stops it. */
export function checkInFrame(
  parent: HTMLElement,
  gameId: string,
  jobs: CheckJob[],
  onResult: (id: string, result: CheckResult) => void,
): () => void {
  const totals = new Map(jobs.map((job) => [job.id, job.total]));
  const scripts = jobs.map(({ id, code }) => ({
    id,
    code: `${worker}\n__jqCheck(${JSON.stringify(gameId)},${JSON.stringify(id)},function(require,exports,__finished){${code}\n});`,
  }));
  return runScripts(parent, scripts, (id, data) => onResult(id, parseResult(data, totals.get(id)!)));
}

/** The result comes from a place where learner code runs, so it could be anything. */
export function parseResult(data: unknown, total: number): CheckResult {
  const fail = (detail: string): CheckResult => ({ passed: 0, total, failure: { name: "it finishes", detail } });
  if (data === "timeout") return fail("It took too long. Is there an endless loop?");
  if (typeof data !== "object" || data === null) return fail("The checks could not run.");
  const { passed, failure, error } = data as Record<string, any>;
  if (typeof error === "string") return fail(error.slice(0, 300));
  const cases = parseCases((data as Record<string, unknown>).cases, passed, total);
  if (passed === total && failure === undefined) return { passed, total, ...cases };
  if (!Number.isInteger(passed) || passed < 0 || passed >= total) return fail("The checks could not run.");
  if (typeof failure?.name !== "string" || typeof failure.detail !== "string") return fail("The checks could not run.");
  return { passed, total, failure: { name: failure.name.slice(0, 200), detail: failure.detail.slice(0, 300) }, ...cases };
}

/** Leaves the separate results out unless they are complete and agree with the count. */
function parseCases(data: unknown, passed: number, total: number): { cases?: CaseResult[] } {
  if (!Array.isArray(data) || data.length !== total) return {};
  const cases = data.map((item): CaseResult => {
    const detail: unknown = item?.detail;
    const json: unknown = item?.json;
    return {
      ...(detail !== undefined && { detail: String(typeof detail === "string" ? detail : "It failed.").slice(0, 300) }),
      ...(typeof json === "string" && json.length <= 1000 && isJson(json) && { json }),
    };
  });
  return cases.filter(({ detail }) => detail === undefined).length === passed ? { cases } : {};
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
