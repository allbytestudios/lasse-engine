import type { Random } from "@lasse-engine/core";
import { Draw } from "@lasse-engine/wasm";
import { FileError, list, number, object, only, point, text, wholeNumber, yesNo, type Values } from "./files";
import type { AnyNode } from "./nodes";
import type { Made } from "./made";
import type { Note } from "./notes";
import type { TouchFile } from "./touch";
import { checkPlace, type Place, type Saved } from "./saves";

/** A value that can be written to a file. */
export type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain };

/**
 * Something set from outside, by a tool or a test, and not by playing. It is part of the recording, and shows that a player didn't do it.
 * `load` goes on with a saved game, for a menu.
 * `set` takes the same properties as a scene file, and settings of scripts: `{ do: "set", node: "things/player", values: { x: 5, scripts: { Walk: { speed: 200 } } } }`.
 */
export type Change =
  | { do: "set"; node: string; values: { [key: string]: Plain } }
  | { do: "go"; room: string; at?: string }
  | { do: "remember"; key: string; value: Plain }
  /** Other values for what the scene was started with, such as `{ enemy: "bear" }`. */
  | { do: "settings"; values: { [key: string]: Plain } }
  /** One of the game's own preferences. */
  | { do: "prefer"; name: string; value: string | number | boolean }
  /** The game fills the screen now, or doesn't any more. */
  | { do: "fullscreen"; is: boolean }
  /** `kept` is what was remembered of its playthrough besides the saved game, if that is another one. The world fills it in. */
  | { do: "load"; saved: Saved; kept?: { [key: string]: Plain } };

/** What reached the game, and in which step: a key that went down or up, a press, a key that someone chose by its own name, another device, a tap on the screen, a mouse that points at another square or at none, another length of the steps, or a change before that step. */
export type Entry = [step: number, what: "down" | "up" | "press", action: string] | [step: number, what: "code" | "device", name: string] | [step: number, what: "tap", at: [x: number, y: number]] | [step: number, what: "point", at: [x: number, y: number] | []] | [step: number, what: "seconds", length: number] | [step: number, what: "change", change: Change];

/** Everything that is needed to play a game again exactly: how it began, and what reached it since. It is plain data, for a file. */
export interface Recording {
  /** The version of this form. */
  recording: 1;
  /** The room it began in. */
  start: string;
  seed: string | number;
  screen: { width: number; height: number };
  /** What the game already remembered at the start. */
  memory: { [key: string]: Plain };
  /** Which playthrough it is. Only older recordings don't say it. */
  playthrough?: string;
  /** What the scene was started with. */
  settings?: { [key: string]: Plain };
  /** The keys that the player had chosen, where they weren't the usual ones. */
  keys?: { [action: string]: string[] };
  /** What the player had chosen for the controls on a touch screen, and for the game's own preferences. */
  touch?: { controls?: boolean; swapped?: boolean };
  preferences?: { [name: string]: string | number | boolean };
  /** How loud it was at first, where that wasn't the usual. Only a menu shows it. Whoever watches a recording can have their own. */
  volumes?: { [group: string]: number };
  /** Whether the game could fill the screen, so that it could offer that. */
  fullscreen?: boolean;
  /** What there is on a touch screen, if the game said so itself. */
  places?: TouchFile | false;
  /** All it can be told, with the usual keys, if they aren't `defaultKeys`. */
  actions?: { [action: string]: string[] };
  /** Where the player stood, if it began with a saved game. */
  place?: Place;
  /** How many steps it has. */
  steps: number;
  entries: Entry[];
  /** How the game looked after some of the steps, as a number. Playing it again compares them. */
  marks: [step: number, look: number][];
  /** What the game knew after the same steps: what it remembered, the values of its scripts, and where everyone was. Older recordings don't have it. */
  notes?: Note[];
  /** What the game was made from. Older recordings don't say it. */
  made?: Made;
}

export const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Reads a recording from a file, and says what is wrong with it. */
export function readRecording(source: string): Recording {
  let read: unknown;
  try {
    read = JSON.parse(source);
  } catch {
    throw new FileError("recording", "this isn't JSON");
  }
  const file = object(read, "recording");
  if (file.recording !== 1) throw new FileError("recording", `this is version ${JSON.stringify(file.recording)}, and only version 1 can be read`);
  only(file, ["recording", "start", "seed", "screen", "memory", "playthrough", "place", "settings", "keys", "touch", "preferences", "volumes", "fullscreen", "places", "actions", "steps", "entries", "marks", "notes", "made"], "recording");
  text(file.start, "recording, start");
  if (typeof file.seed !== "string") number(file.seed, "recording, seed");
  const screen = object(file.screen, "recording, screen");
  number(screen.width, "recording, screen"), number(screen.height, "recording, screen");
  object(file.memory, "recording, memory");
  if (file.playthrough !== undefined) text(file.playthrough, "recording, playthrough");
  if (file.settings !== undefined) object(file.settings, "recording, settings");
  if (file.keys !== undefined) for (const codes of Object.values(object(file.keys, "recording, keys"))) for (const code of list(codes, "recording, keys")) text(code, "recording, keys");
  if (file.actions !== undefined) for (const codes of Object.values(object(file.actions, "recording, actions"))) for (const code of list(codes, "recording, actions")) text(code, "recording, actions");
  if (file.places !== undefined && file.places !== false) {
    const { move = [], buttons = [] } = object(file.places, "recording, places");
    list(move, "recording, places"), list(buttons, "recording, places").forEach((button) => object(button, "recording, places"));
  }
  if (file.touch !== undefined) object(file.touch, "recording, touch");
  if (file.preferences !== undefined) object(file.preferences, "recording, preferences");
  if (file.volumes !== undefined) for (const volume of Object.values(object(file.volumes, "recording, volumes"))) number(volume, "recording, volumes");
  if (file.fullscreen !== undefined) yesNo(file.fullscreen, "recording, fullscreen");
  if (file.place !== undefined) checkPlace(file.place, "recording, place");
  const steps = wholeNumber(file.steps, "recording, steps", 0);
  let last = 0;
  for (const [i, value] of list(file.entries, "recording, entries").entries()) {
    const where = `recording, entry ${i + 1}`, [step, what, data, ...more] = list(value, where);
    if (wholeNumber(step, where, 0) < last || (step as number) > steps + 1 || more.length > 0) throw new FileError(where, "it is out of order, or too long");
    last = step as number;
    if (what === "down" || what === "up" || what === "press" || what === "code" || what === "device") text(data, where);
    else if (what === "seconds") number(data, where);
    else if (what === "tap") point(data, where);
    else if (what === "point") { if (list(data, where).length > 0) point(data, where); }
    else if (what === "change") checkChange(object(data, where), where);
    else throw new FileError(where, `there is no kind ${JSON.stringify(what)}`);
  }
  for (const [i, mark] of list(file.marks, "recording, marks").entries()) for (const value of list(mark, `recording, mark ${i + 1}`)) number(value, `recording, mark ${i + 1}`);
  for (const [i, note] of list(file.notes ?? [], "recording, notes").entries()) {
    const where = `recording, note ${i + 1}`, [step, changes, ...more] = list(note, where);
    wholeNumber(step, where, 0);
    if (more.length > 0) throw new FileError(where, "it is too long");
    for (const [what, value] of Object.entries(object(changes, where))) if (value !== null && !["string", "number", "boolean"].includes(typeof value)) throw new FileError(`${where}, ${what}`, "expected a text, a number, true, false or null");
  }
  if (file.made !== undefined) {
    const made = object(file.made, "recording, made");
    only(made, ["build", "parts"], "recording, made");
    for (const part of [made.build ?? {}, made.parts]) for (const value of Object.values(object(part, "recording, made"))) text(value, "recording, made");
  }
  return file as unknown as Recording;
}

function checkChange(change: Values, where: string): void {
  if (change.do === "set") text(change.node, where), object(change.values, where);
  else if (change.do === "go") text(change.room, where), change.at !== undefined && text(change.at, where);
  else if (change.do === "remember") text(change.key, where);
  else if (change.do === "prefer") text(change.name, where);
  else if (change.do === "fullscreen") yesNo(change.is, where);
  else if (change.do === "settings") object(change.values, where);
  else if (change.do === "load") {
    object(change.saved, where);
    if (change.kept !== undefined) object(change.kept, where);
  }
  else throw new FileError(where, `there is no change ${JSON.stringify(change.do)}`);
}

/** One number for how the game looks now: the room, all that is drawn, where the characters are, and where chance is. Another number means that something is different. */
export function lookOf(room: string, { rows, count }: { rows: Float64Array; count: number }, characters: Iterable<AnyNode>, random: Random): number {
  let hash = 2166136261;
  const mix = (value: number) => void (hash = Math.imul(hash ^ value, 16777619));
  for (const sign of room) mix(sign.codePointAt(0)!);
  for (const value of random.state) mix(value);
  // Without the last column: effects only change looks, and older recordings don't know them.
  const numbers = new Float64Array(count * Draw.effect + 1);
  for (let i = 0; i < count; i++) numbers.set(rows.subarray(i * Draw.size, i * Draw.size + Draw.effect), i * Draw.effect);
  for (const value of new Int32Array(numbers.buffer)) mix(value);
  for (const { x, y } of characters) for (const value of new Int32Array(Float64Array.of(x, y).buffer)) mix(value);
  return hash >>> 0;
}
