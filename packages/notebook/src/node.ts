// Runs notebooks in Node, for tests and for checking files. It is not a sandbox: only for files that you trust.
import { Worker } from "node:worker_threads";
import { createTypeChecker } from "@lasse-engine/studio/src/types/check";
import libs from "@lasse-engine/studio/src/generated/type-libs";
import type { Runner } from "./run";

/** What a worker in a browser has, and one in Node doesn't. */
const LIKE_A_BROWSER = `const { parentPort } = require("node:worker_threads"); globalThis.self = globalThis; globalThis.postMessage = (data) => parentPort.postMessage(data);`;

export function nodeRunner({ limit = 3000, together = 4 } = {}): Runner {
  let check: ReturnType<typeof createTypeChecker> | undefined;
  let free = together;
  const waiting: (() => void)[] = [];

  async function runOne(script: string, signal?: AbortSignal): Promise<unknown> {
    if (free > 0) free--;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      if (signal?.aborted) return "stopped";
      return await new Promise((resolve) => {
        const worker = new Worker(`${LIKE_A_BROWSER}${script}`, { eval: true });
        let timer: ReturnType<typeof setTimeout> | undefined;
        const end = (value: unknown) => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", stop);
          void worker.terminate();
          resolve(value);
        };
        const stop = () => end("stopped");
        worker.once("online", () => (timer = setTimeout(() => end("timeout"), limit)));
        worker.once("message", end);
        worker.once("error", (error) => end({ error: String(error instanceof Error ? error.message : error) }));
        worker.once("exit", () => end({ error: "The program ended without a result." }));
        signal?.addEventListener("abort", stop, { once: true });
      });
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  }
  return {
    run: (scripts, signal) => Promise.all(scripts.map((script) => runOne(script, signal))),
    types: async (request) => (check ??= createTypeChecker(libs))(request),
  };
}
