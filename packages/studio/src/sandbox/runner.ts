// Runs inside the sandboxed frame: receives the learner's code and starts the game with it.
import { games } from "@lasse-engine/games";
import { describe, Recorder } from "../debug/recorder";
import type { FrameMessage, RunRequest, StudioMessage } from "./messages";

type Exports = Record<string, unknown>;
type Module = (require: (path: string) => Exports, exports: Exports, recorder: object) => void;

const MAX_LOGS = 1000;

const send = (message: FrameMessage) => parent.postMessage(message, "*");

/** The learner's files, by the blob: address they were loaded from. */
const paths = new Map<string, string>();

function report(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const place = error instanceof Error ? error.stack?.match(/(blob:[^\s)]*?):(\d+):\d+/) : undefined;
  const file = place && paths.get(place[1]!);
  send({ type: "error", message, ...(file && { file, line: Number(place[2]) }) });
}

addEventListener("error", (event) => report(event.error ?? event.message));
addEventListener("unhandledrejection", (event) => report(event.reason));

let logs = 0;
const log = console.log;
console.log = (...values: unknown[]) => {
  log(...values);
  if (++logs > MAX_LOGS) return;
  const text = values.map((value) => (typeof value === "string" ? value : describe(value).text)).join(" ");
  send({ type: "log", message: logs === MAX_LOGS ? `${text}\n(no more messages are shown)` : text });
};

let game: { setPaused(paused: boolean): void } | undefined;
let paused = false;
function setPaused(value: boolean): void {
  paused = value;
  game?.setPaused(value);
}

const recorder = new Recorder((recording) => {
  setPaused(true);
  send({ type: "paused", recording });
});

/** Loads the files and returns everything they export. */
async function load(files: RunRequest["files"]): Promise<Exports> {
  const modules = new Map<string, Module>();
  // Each file is a script that hands over one function. Adding nothing before its first line keeps line numbers.
  Object.assign(window, { __jqDefine: (path: string, module: Module) => void modules.set(path, module) });
  for (const { path, code } of files) {
    const text = `__jqDefine(${JSON.stringify(path)},function(require,exports,__jq){${code}\n});`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    paths.set(url, path);
    const script = document.createElement("script");
    script.src = url;
    await new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Could not load ${path}`));
      document.head.append(script);
    });
  }

  const loaded = new Map<string, Exports>();
  const get = (path: string): Exports => {
    let exports = loaded.get(path);
    if (!exports) {
      loaded.set(path, (exports = {}));
      const require = (to: string) => {
        const target = new URL(to, `file:///${path}`).pathname.slice(1);
        const found = [target, `${target}.ts`, `${target}/index.ts`].find((name) => modules.has(name));
        if (!found) throw new Error(`${path} imports "${to}", which can't be found`);
        return get(found);
      };
      modules.get(path)!(require, exports, recorder.forFile(path));
    }
    return exports;
  };
  return Object.assign({}, ...[...modules.keys()].map(get)) as Exports;
}

async function run({ gameId, files, breakpoints }: RunRequest): Promise<void> {
  const chosen = games.find((item) => item.id === gameId);
  if (!chosen) throw new Error(`No game named "${gameId}"`);
  recorder.breakpoints = new Set(breakpoints);
  const functions = await load(files);
  const missing = chosen.functionIds.filter((id) => typeof functions[id] !== "function");
  if (missing.length > 0) throw new Error(`Missing function: ${missing.join(", ")}`);
  game = await chosen.start(document.body, functions);
  if (paused) game.setPaused(true); // stopped at a breakpoint while starting
}

addEventListener("message", (event) => {
  if (event.source !== parent) return;
  const message = event.data as StudioMessage;
  if (message.type === "run") run(message).catch(report);
  if (message.type === "breakpoints") recorder.breakpoints = new Set(message.breakpoints);
  if (message.type === "resume") setPaused(false);
});
send({ type: "ready" });
