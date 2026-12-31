// Runs notebooks on a page: programs in a hidden sandboxed frame, and the type checker as a download when it is needed.
import { findTypeErrors, runScripts } from "@lasse-engine/studio/src/tools";
import type { Runner } from "./run";

export const pageRunner = (parent: HTMLElement): Runner => ({
  types: findTypeErrors,
  run: (scripts, signal) => new Promise((resolve) => {
    if (scripts.length === 0 || signal?.aborted) return resolve(scripts.map(() => "stopped"));
    const results = new Map<number, unknown>();
    const finish = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve(scripts.map((_, i) => (results.has(i) ? results.get(i) : "stopped")));
    };
    const stop = runScripts(parent, scripts.map((code, i) => ({ id: String(i), code })), (id, data) => {
      results.set(Number(id), data);
      if (results.size === scripts.length) finish();
    });
    const onAbort = () => {
      stop();
      finish();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  }),
});
