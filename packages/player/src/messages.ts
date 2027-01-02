import type { Listed, Plain, Simple, Value } from "@lasse-engine/world";
import type { Build } from "./build";

export type Settings = Record<string, Plain>;

/** How it went to play up to the moment before: to the same room, to another one, or not at all, and why. Then the scene is at its beginning. */
export type Went = { to: "here" } | { to: "elsewhere"; room: string } | { to: "start"; why: string };

/** Sent by the closed frame. All but `ready` belong to one run. */
export type FromFrame =
  | { type: "ready" }
  /** The scene is there. `settings` are those of the whole scene, as they are now. */
  | { type: "running"; settings: Settings; went?: Went }
  /** What was played so far, for `run` with `replay`. */
  | { type: "recording"; text: string }
  | { type: "log"; message: string; seconds: number }
  | { type: "report"; name: string; value?: string; seconds: number }
  /** It stands still at a mistake. `path` and `line` are in the project, when they are known. */
  | { type: "error"; message: string; path?: string; line?: number; seconds: number }
  /** Whether it has the keys now. */
  | { type: "active"; active: boolean }
  /** Someone tapped it. The browser then lets the page do what it only may after a tap, such as filling the screen. */
  | { type: "tapped" }
  /** Someone pressed Escape, which gives the keys back to the page. */
  | { type: "leave" }
  /** Someone pressed Ctrl+Enter in the scene. */
  | { type: "again" }
  /** All nodes of the scene, and the files of their scripts. It comes when someone looks, and again when it is different. */
  | { type: "nodes"; nodes: Listed[]; files: Record<string, string> }
  /** The chosen node. Without `id` there is none, or it is gone. */
  | { type: "node"; id?: number; values: Value[] }
  /** Someone chose a node in the picture. */
  | { type: "picked"; id: number }
  /** A value couldn't be set. */
  | { type: "refused"; message: string }
  /** The answer to a `beat`. */
  | { type: "beat" }
  /** It has let go of everything and can be removed. */
  | { type: "closed" };

/** Sent to the frame. */
export type ToFrame =
  | { type: "run"; build: Omit<Build, "texts">; scene: string; settings: Settings; title: string; replay?: string }
  /** Asks for what was played so far. */
  | { type: "recall" }
  | { type: "pause"; paused: boolean }
  | { type: "step" }
  | { type: "settings"; values: Settings }
  | { type: "focus" }
  /** Asks whether it still answers. Code that never ends keeps it from doing so. */
  | { type: "beat" }
  /** Whether someone looks at the nodes of the scene. */
  | { type: "inspect"; open: boolean }
  | { type: "choose"; id?: number }
  /** While this is on, a click in the picture chooses a node, and the game doesn't hear it. */
  | { type: "pick"; on: boolean }
  | { type: "value"; id: number; name: string; value: Simple; script?: string }
  /** It is about to be removed, and lets go of the graphics card. */
  | { type: "close" };

/** No room is nearly as large, and a page can still show this many. */
const MAX_NODES = 20_000;

/** A recording of hours is smaller. */
const MOST_LETTERS = 20_000_000;

const isObject = (data: unknown): data is Record<string, unknown> => typeof data === "object" && data !== null && !Array.isArray(data);

/** Checks a message from the frame. It runs code that anyone can have written, so it could send anything. */
export function readFromFrame(data: unknown): FromFrame | undefined {
  if (!isObject(data)) return undefined;
  const seconds = typeof data.seconds === "number" && Number.isFinite(data.seconds) ? data.seconds : 0;
  switch (data.type) {
    case "ready": case "tapped": case "leave": case "again": case "beat": case "closed": return { type: data.type };
    case "active": return { type: "active", active: data.active === true };
    case "running": return isObject(data.settings) ? { type: "running", settings: plainSettings(data.settings), ...wentIn(data.went) } : undefined;
    case "recording": return typeof data.text === "string" && data.text.length <= MOST_LETTERS ? { type: "recording", text: data.text } : undefined;
    case "log": return typeof data.message === "string" ? { type: "log", message: data.message.slice(0, 2000), seconds } : undefined;
    case "report":
      return typeof data.name === "string" ? { type: "report", name: data.name.slice(0, 200), ...(typeof data.value === "string" && { value: data.value.slice(0, 2000) }), seconds } : undefined;
    case "error":
      return typeof data.message !== "string" ? undefined : {
        type: "error", message: data.message.slice(0, 1000), seconds,
        ...(typeof data.path === "string" && { path: data.path }), ...(Number.isInteger(data.line) && (data.line as number) > 0 && { line: data.line as number }),
      };
    case "nodes": return Array.isArray(data.nodes) ? { type: "nodes", nodes: data.nodes.slice(0, MAX_NODES).map(listed).filter((one) => one !== undefined), files: textsIn(data.files) } : undefined;
    case "node": return Array.isArray(data.values) ? { type: "node", ...(whole(data.id) && { id: data.id }), values: data.values.slice(0, 500).map(valueIn).filter((one) => one !== undefined) } : undefined;
    case "picked": return whole(data.id) ? { type: "picked", id: data.id } : undefined;
    case "refused": return typeof data.message === "string" ? { type: "refused", message: data.message.slice(0, 1000) } : undefined;
    default: return undefined;
  }
}

function wentIn(data: unknown): { went?: Went } {
  if (!isObject(data)) return {};
  if (data.to === "here") return { went: { to: "here" } };
  if (data.to === "elsewhere" && short(data.room)) return { went: { to: "elsewhere", room: data.room } };
  return data.to === "start" && typeof data.why === "string" ? { went: { to: "start", why: data.why.slice(0, 1000) } } : {};
}

const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const short = (value: unknown): value is string => typeof value === "string" && value.length <= 300;
const textsIn = (data: unknown): Record<string, string> => (isObject(data) ? Object.fromEntries(Object.entries(data).filter((one): one is [string, string] => short(one[1]))) : {});

function listed(data: unknown): Listed | undefined {
  if (!isObject(data) || !whole(data.id) || !whole(data.depth) || !short(data.name) || !short(data.kind)) return undefined;
  const { id, depth, name, kind, scene, visible, scripts } = data;
  return { id, depth, name, kind, ...(short(scene) && { scene }), visible: visible === true, scripts: Array.isArray(scripts) ? scripts.filter(short) : [] };
}

function valueIn(data: unknown): Value | undefined {
  if (!isObject(data) || !short(data.name)) return undefined;
  const { name, value, script, open } = data;
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return undefined;
  return { name, value: typeof value === "string" ? value.slice(0, 2000) : value, ...(short(script) && { script }), open: open === true };
}

/** Only what a control could show: numbers, texts, yes or no, and lists of them. */
function plainSettings(data: Record<string, unknown>): Settings {
  const simple = (value: unknown): value is string | number | boolean => ["string", "number", "boolean"].includes(typeof value);
  return Object.fromEntries(Object.entries(data).slice(0, 200).filter(([, value]) => simple(value) || (Array.isArray(value) && value.every(simple)))) as Settings;
}
