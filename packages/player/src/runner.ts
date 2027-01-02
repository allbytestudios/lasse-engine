// Runs inside the closed frame: gets a build and plays one of its scenes. It can't reach the page around it, and only talks to it with messages.
import "@lasse-engine/studio/src/sandbox/lock";
import * as core from "@lasse-engine/core";
import { describe } from "@lasse-engine/studio/src/debug/recorder";
import { EndlessLoop, LoopGuard } from "@lasse-engine/studio/src/debug/guard";
import { Modules, type Exports } from "@lasse-engine/studio/src/sandbox/modules";
import * as world from "@lasse-engine/world";
import { Inspector } from "./inspector";
import type { FromFrame, Settings, ToFrame, Went } from "./messages";

const MAX_LOGS = 1000;
const send = (message: FromFrame) => parent.postMessage(message, "*");

let inspector: Inspector | undefined;
/** The file of every script of the project, by its name. */
const scriptFiles = new Map<string, string>();
let view: world.GameView | undefined, folder = "", scenes: Record<string, unknown> = {}, failed = false, catching = false;
const seconds = () => view?.world.time ?? 0;

const guard = new LoopGuard();
const modules = new Modules((path) => guard.forFile(path), { "@lasse-engine/core": core, "@lasse-engine/world": world });

/** After the first mistake nothing goes on, so only that one is told. */
function fail(error: unknown): void {
  if (failed) return;
  failed = true;
  view?.loop.pause();
  const message = error instanceof Error ? error.message : String(error), place = error instanceof EndlessLoop ? error : modules.placeOf(error);
  // A mistake in a scene says which one it is in: "fight › bear, speed: expected a number".
  const scene = error instanceof world.FileError ? error.where.split(/ › |, |: /).find((name) => name in scenes) : undefined;
  const path = place?.file ?? (scene === undefined ? undefined : `${folder}${scene}.scene`);
  send({ type: "error", message, ...(path !== undefined && { path }), ...(place && { line: place.line }), seconds: seconds() });
}
addEventListener("error", (event) => fail(event.error ?? event.message));
addEventListener("unhandledrejection", (event) => fail(event.reason));

let logs = 0;
const log = console.log;
console.log = (...values: unknown[]) => {
  // What was said before is said already.
  if (catching) return;
  log(...values);
  if (++logs > MAX_LOGS) return;
  const text = values.map((value) => (typeof value === "string" ? value : describe(value).text)).join(" ");
  send({ type: "log", message: logs === MAX_LOGS ? `${text}\n(no more messages are shown)` : text, seconds: seconds() });
};

/** Everything the files export that the engine can use, by name: scripts, and the project's own commands, triggers and conditions. */
function partsOf(files: Iterable<[string, Exports]>) {
  const parts: Record<"scripts" | "commands" | "triggers" | "conditions", Record<string, never>> = { scripts: {}, commands: {}, triggers: {}, conditions: {} }, from = new Map<unknown, string>();
  const sorts = [["scripts", world.Script], ["commands", world.Command], ["triggers", world.Trigger], ["conditions", world.Condition]] as const;
  for (const [path, exports] of files) for (const [name, value] of Object.entries(exports)) {
    const sort = typeof value === "function" && sorts.find(([, kind]) => value.prototype instanceof kind)?.[0];
    if (!sort) continue;
    const known = parts[sort][name];
    // A file can pass on what another one has.
    if (known !== undefined && known !== value) throw new Error(`There are two scripts called "${name}", in ${from.get(known)} and ${path}. Give one of them another name.`);
    parts[sort][name] = value as never;
    from.set(value, path);
    if (sort === "scripts") scriptFiles.set(name, path);
  }
  return { ...parts, scripts: { Walk: world.Walk, ...parts.scripts } as world.Scripts };
}

async function run({ build, scene, settings, title, replay }: ToFrame & { type: "run" }): Promise<void> {
  ({ folder, scenes } = build);
  const { start: _, images = {}, recordings = {}, screen = { width: 800, height: 600, background: "#10151f" }, keys, touch, sheets = {}, ...project } = build.game;
  const parts = partsOf(await modules.load(build.scripts));
  document.documentElement.style.setProperty("--ratio", String(screen.width / screen.height));
  const options: world.GameOptions = {
    project: { ...project, sheets, scenes: build.scenes }, images, sounds: recordings, screen, label: title, start: scene, settings, ...parts, ...(keys && { keys }), ...(touch !== undefined && { touch }),
    // It goes on behind another tab of the project. While nobody can see the browser's own tab, it stands still.
    background: !document.hidden, onError: fail,
  };
  let went: Went | undefined;
  if (replay !== undefined) {
    catching = true;
    try {
      const recording = world.readRecording(replay);
      view = await world.showGame(document.body, { ...options, replay: recording, ahead: true });
      const other = view.world.otherAtEnd?.find(({ what }) => what === "room");
      went = other ? { to: "elsewhere", room: view.world.room } : { to: "here" };
    } catch (error) {
      // From the beginning it may still work.
      went = { to: "start", why: error instanceof Error ? error.message : String(error) };
    } finally {
      catching = false;
    }
  }
  view ??= await world.showGame(document.body, options);
  const { world: game, loop, audio } = view;
  inspector = new Inspector(view, (script) => scriptFiles.get(script), send);
  if (failed) return loop.pause(); // something that it started went wrong already
  document.addEventListener("visibilitychange", () => (loop.background = !document.hidden));
  game.on("report", ({ name, value }) => send({ type: "report", name, ...(value !== undefined && { value: typeof value === "string" ? value : describe(value).text }), seconds: seconds() }));
  const active = () => {
    // Only the scene that has the keys is heard.
    audio.muted = !document.hasFocus();
    send({ type: "active", active: document.hasFocus() });
  };
  addEventListener("focus", active);
  addEventListener("blur", active);
  document.addEventListener("pointerup", ({ pointerType }) => { if (pointerType !== "mouse") send({ type: "tapped" }); }, true);
  active();
  send({ type: "running", settings: Object.fromEntries([...world.settingsOf(game, game.root)].map(([name, { value }]) => [name, value])) as Settings, ...(went && { went }) });
}

window.addEventListener("keydown", (event) => {
  const again = event.key === "Enter" && (event.ctrlKey || event.metaKey);
  if (event.key !== "Escape" && !again) return;
  event.preventDefault();
  send({ type: again ? "again" : "leave" });
});
addEventListener("message", (event) => {
  if (event.source !== parent) return;
  const message = event.data as ToFrame;
  try {
    if (message.type === "run") run(message).catch(fail);
    else if (message.type === "beat") send({ type: "beat" });
    else if (message.type === "focus") window.focus();
    else if (message.type === "close") {
      failed = true;
      view?.loop.stop();
      // Otherwise the browser keeps it for a while, and it only has about 16 of them for all pages together.
      (document.querySelector("canvas")?.getContext("webgl2") as WebGL2RenderingContext | null | undefined)?.getExtension("WEBGL_lose_context")?.loseContext();
      send({ type: "closed" });
    }
    // Also after a mistake, which is when someone wants to know how things are.
    else if (message.type === "inspect" || message.type === "choose" || message.type === "pick" || message.type === "value") inspector?.hear(message);
    else if (message.type === "recall") send({ type: "recording", text: view ? JSON.stringify(view.world.recording) : "" });
    else if (!view || failed) return;
    else if (message.type === "pause") message.paused ? view.loop.pause() : view.loop.resume();
    else if (message.type === "step") view.loop.stepOnce();
    else if (message.type === "settings") view.world.prepare({ do: "settings", values: message.values });
  } catch (error) {
    fail(error);
  }
});
send({ type: "ready" });
