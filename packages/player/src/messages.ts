import type { Plain } from "@lasse-engine/world";
import type { Build } from "./build";

export type Settings = Record<string, Plain>;

/** Sent by the closed frame. All but `ready` belong to one run. */
export type FromFrame =
  | { type: "ready" }
  /** The scene is there. `settings` are those of the whole scene, as they are now. */
  | { type: "running"; settings: Settings }
  | { type: "log"; message: string; seconds: number }
  | { type: "report"; name: string; value?: string; seconds: number }
  /** It stands still at a mistake. `path` and `line` are in the project, when they are known. */
  | { type: "error"; message: string; path?: string; line?: number; seconds: number }
  /** Whether it has the keys now. */
  | { type: "active"; active: boolean }
  /** Someone pressed Escape, which gives the keys back to the page. */
  | { type: "leave" }
  /** Someone pressed Ctrl+Enter in the scene. */
  | { type: "again" }
  /** It has let go of everything and can be removed. */
  | { type: "closed" };

/** Sent to the frame. */
export type ToFrame =
  | { type: "run"; build: Omit<Build, "texts">; scene: string; settings: Settings; title: string }
  | { type: "pause"; paused: boolean }
  | { type: "step" }
  | { type: "settings"; values: Settings }
  | { type: "focus" }
  /** It is about to be removed, and lets go of the graphics card. */
  | { type: "close" };

const isObject = (data: unknown): data is Record<string, unknown> => typeof data === "object" && data !== null && !Array.isArray(data);

/** Checks a message from the frame. It runs code that anyone can have written, so it could send anything. */
export function readFromFrame(data: unknown): FromFrame | undefined {
  if (!isObject(data)) return undefined;
  const seconds = typeof data.seconds === "number" && Number.isFinite(data.seconds) ? data.seconds : 0;
  switch (data.type) {
    case "ready": case "leave": case "again": case "closed": return { type: data.type };
    case "active": return { type: "active", active: data.active === true };
    case "running": return isObject(data.settings) ? { type: "running", settings: plainSettings(data.settings) } : undefined;
    case "log": return typeof data.message === "string" ? { type: "log", message: data.message.slice(0, 2000), seconds } : undefined;
    case "report":
      return typeof data.name === "string" ? { type: "report", name: data.name.slice(0, 200), ...(typeof data.value === "string" && { value: data.value.slice(0, 2000) }), seconds } : undefined;
    case "error":
      return typeof data.message !== "string" ? undefined : {
        type: "error", message: data.message.slice(0, 1000), seconds,
        ...(typeof data.path === "string" && { path: data.path }), ...(Number.isInteger(data.line) && (data.line as number) > 0 && { line: data.line as number }),
      };
    default: return undefined;
  }
}

/** Only what a control could show: numbers, texts, yes or no, and lists of them. */
function plainSettings(data: Record<string, unknown>): Settings {
  const simple = (value: unknown): value is string | number | boolean => ["string", "number", "boolean"].includes(typeof value);
  return Object.fromEntries(Object.entries(data).slice(0, 200).filter(([, value]) => simple(value) || (Array.isArray(value) && value.every(simple)))) as Settings;
}
