// The files of a project, as plain JSON. They come from people and from the editor, so everything is checked when it is read.
import type { Point } from "@lasse-engine/core";
import type { DialogueFile, PersonFile } from "./dialogue";
import type { EventFile } from "./events/events";
import type { EffectFile } from "./effects";
import type { FactFile } from "./facts";
import type { StateFile } from "./states";
import type { TalkFile } from "./talk";

/** A picture with one cell or a grid of them. */
export interface SheetFile {
  image: string;
  /** How many cells are next to each other and below each other. Default 1. */
  columns?: number;
  rows?: number;
  /** Pixels around all cells, and between them. Default 0. */
  margin?: number;
  gap?: number;
  /** The point of a cell that stands on the floor, in pixels from its top left corner. Default is the middle. */
  feet?: [number, number];
  /** Whether enlarged pixels flow into each other. Default is what the game chose for its screen. */
  smooth?: boolean;
}

export interface AnimationFile {
  sheet: string;
  /** Which cells, in order. Default is all of them. A frame can have its own time in seconds, and an offset: how far its picture is moved, in pixels of the sheet. The node itself stays. */
  frames?: (number | { cell: number; seconds?: number; offset?: [x: number, y: number] })[];
  /**
   * What happens on the way: a name that scripts hear, a sound, or both. Its place is either `at`, in seconds from the start at normal speed, or the start of a `frame`, which is the place in
   * `frames`, counted from 0, and not the cell. `shift` makes it earlier or later, in seconds of the game, whatever the speed.
   */
  cues?: { at?: number; frame?: number; name?: string; sound?: string; /** 1 is as loud as the project says. */ volume?: number; shift?: number }[];
  framesPerSecond?: number;
  /** Default `loop`. */
  repeat?: "loop" | "once" | "back-and-forth";
  mirrored?: boolean;
}

export interface SoundFile {
  /** Which sound, by its name among those that the game was given. */
  file: string;
  /** Which of the player's volumes counts for it. Default `effects`. */
  group?: "music" | "effects" | "surroundings";
  /** 1 is as loud as it was recorded. */
  volume?: number;
  /** 2 is twice as fast and an octave higher, 0.5 half as fast and an octave lower. Default 1. Music always has its own speed. */
  speed?: number;
}

export type Values = Record<string, unknown>;

/** A node, with everything in it. With `scene` it is another file, used as a part of this one. */
export interface NodeFile {
  kind?: string;
  scene?: string;
  name?: string;
  children?: NodeFile[];
  /** Scripts by name, each with its settings. */
  scripts?: Record<string, Values>;
  /** Sheets that only its scripts show, so that their pictures are loaded with the room. */
  uses?: string[];
  /** How it is while the game remembers certain things. The first that fits counts. */
  states?: StateFile[];
  [property: string]: unknown;
}

export interface ProjectFile {
  /** Everything the files can test and remember, each with its first value. With this list, a name that isn't in it is a mistake. */
  facts?: Record<string, FactFile>;
  /** Names for what blocks and notices what. Default `walls` and `people`. At most 32. */
  layers?: string[];
  sheets: Record<string, SheetFile>;
  /** Sets of animations, usually one for each character. */
  animations?: Record<string, Record<string, AnimationFile>>;
  sounds?: Record<string, SoundFile>;
  /** How conversations look and sound. */
  talk?: TalkFile;
  /** Who speaks, and what they say. A script starts a dialogue by its name, with `Script.speak`. */
  people?: Record<string, PersonFile>;
  dialogues?: Record<string, DialogueFile>;
  /** How pictures can move or look beyond what their nodes say, such as plants in the wind. A Sprite wears them with `effects`. */
  effects?: Record<string, EffectFile>;
  /** What the player can choose about the game besides volumes and controls, each with its first value: `world.preferences`. */
  preferences?: Record<string, number | string | boolean>;
  /** What happens in the rooms, step by step. */
  events?: Record<string, EventFile>;
  scenes: Record<string, NodeFile>;
}

/** Something is wrong in a file. The message starts with where. */
export class FileError extends Error {
  constructor(readonly where: string, problem: string) {
    super(`${where}: ${problem}`);
  }
}

export function object(value: unknown, where: string): Values {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new FileError(where, "expected { }");
  return value as Values;
}

export function list(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) throw new FileError(where, "expected a list [ ]");
  return value;
}

export function text(value: unknown, where: string): string {
  if (typeof value !== "string") throw new FileError(where, `expected a text, not ${JSON.stringify(value)}`);
  return value;
}

export function number(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new FileError(where, `expected a number, not ${JSON.stringify(value)}`);
  return value;
}

export function wholeNumber(value: unknown, where: string, least: number): number {
  const read = number(value, where);
  if (!Number.isInteger(read) || read < least) throw new FileError(where, `expected a whole number from ${least}, not ${read}`);
  return read;
}

export function yesNo(value: unknown, where: string): boolean {
  if (typeof value !== "boolean") throw new FileError(where, `expected true or false, not ${JSON.stringify(value)}`);
  return value;
}

/** `[x, y]` */
export function point(value: unknown, where: string): Point {
  const [x, y, ...more] = list(value, where);
  if (more.length > 0) throw new FileError(where, "expected two numbers, [x, y]");
  return { x: number(x, where), y: number(y, where) };
}

/** Finds something by its name, or says which names there are. */
export function named<T>(all: Readonly<Record<string, T>>, name: string, what: string, where: string): T {
  if (Object.hasOwn(all, name)) return all[name]!;
  throw new FileError(where, `there is no ${what} "${name}". There is ${Object.keys(all).map((known) => `"${known}"`).join(", ") || "none"}`);
}

/** Refuses names that mean nothing, which are usually typing mistakes. */
export function only(values: Values, known: readonly string[], where: string): void {
  for (const name of Object.keys(values)) {
    if (!known.includes(name)) throw new FileError(where, `"${name}" is not something it has. It has ${known.join(", ")}`);
  }
}
