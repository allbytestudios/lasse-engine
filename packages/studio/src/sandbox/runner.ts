// Runs inside the sandboxed frame: receives the learner's code and starts the game with it.
import "./lock";
import { games } from "@lasse-engine/games";
import { describe, Recorder } from "../debug/recorder";
import type { FrameMessage, RunRequest, StudioMessage } from "./messages";
import { Modules } from "./modules";

const MAX_LOGS = 1000;

const send = (message: FrameMessage) => parent.postMessage(message, "*");

function report(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  send({ type: "error", message, ...modules.placeOf(error) });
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

const modules = new Modules((path) => recorder.forFile(path));

async function run({ gameId, files, breakpoints }: RunRequest): Promise<void> {
  const chosen = games.find((item) => item.id === gameId);
  if (!chosen) throw new Error(`No game named "${gameId}"`);
  recorder.breakpoints = new Set(breakpoints);
  const functions = Object.assign({}, ...(await modules.load(files)).values()) as Record<string, unknown>;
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
