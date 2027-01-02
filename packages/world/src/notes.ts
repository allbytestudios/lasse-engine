// What a recording notes about the inside of a game, in words that can be read: what it remembers, the values of its scripts, and where everyone is.
import { fieldsOf } from "./build";
import { pathOf } from "./look";
import { Character, type AnyNode } from "./nodes";
import type { World } from "./world";

export type Noted = string | number | boolean;
/** What has changed since the note before: `{ "memory, coins": 5, "foe, Bear.health": 7 }`. Null is something that isn't there any more. */
export type Note = [step: number, changes: { [what: string]: Noted | null }];

/** One value that isn't as it was in the recording. Without `expected` it is new, and without `came` it is missing. */
export interface OtherValue { what: string; expected?: Noted; came?: Noted }

/** So many values are noted, which is about 3 MB. After that, a recording only has its marks. */
const MOST = 100_000;
/** Longer texts are cut. */
const LONGEST = 200;

function short(value: unknown): Noted | undefined {
  if (typeof value === "boolean") return value;
  // Files know neither of these, and no -0.
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value * 1000) / 1000 + 0 : String(value);
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text === undefined || text.length <= LONGEST ? text : `${text.slice(0, LONGEST)}…`;
}

/** Everything that is noted, as it is now. */
export function stateOf(world: World, nodes: Iterable<AnyNode>): Map<string, Noted> {
  const state = new Map<string, Noted>([["room", world.room], ["keys", world.keysOf]]), names = new Set<string>();
  const add = (what: string, value: unknown) => {
    const noted = short(value);
    if (noted !== undefined) state.set(what, noted);
  };
  add("says", world.talk.now?.line.text);
  for (const [name, value] of world.memory) add(`memory, ${name}`, value);
  for (const node of nodes) {
    const scripts = node.scripts.filter((script) => script !== world.stage), stands = node instanceof Character;
    if (scripts.length === 0 && !stands) continue;
    const path = pathOf(node);
    let name = path;
    // Two nodes may have the same name.
    for (let i = 2; names.has(name); i++) name = `${path} (${i})`;
    names.add(name);
    if (stands) add(`${name}, x`, node.x), add(`${name}, y`, node.y);
    for (const script of scripts) for (const field of fieldsOf(script)) add(`${name}, ${world.scriptName(script)}.${field}`, (script as unknown as Record<string, unknown>)[field]);
  }
  return state;
}

/** Keeps the notes of a game while it runs. */
export class Notes {
  private readonly all: Note[] = [];
  private last: ReadonlyMap<string, Noted> = new Map();
  private count = 0;

  add(step: number, state: ReadonlyMap<string, Noted>): void {
    if (this.count > MOST) return;
    const note = this.next(step, state);
    this.all.push(note);
    this.count += Object.keys(note[1]).length;
    this.last = state;
  }

  /** All of them, and one for now that isn't kept. */
  upTo(now?: { step: number; state: ReadonlyMap<string, Noted> }): Note[] {
    return now && this.count <= MOST ? [...this.all, this.next(now.step, now.state)] : this.all;
  }

  private next(step: number, state: ReadonlyMap<string, Noted>): Note {
    const changes: Note[1] = {};
    for (const [what, value] of state) if (this.last.get(what) !== value) changes[what] = value;
    for (const what of this.last.keys()) if (!state.has(what)) changes[what] = null;
    return [step, changes];
  }
}

/** Reads notes one after the other, and compares them with a game. */
export class Expected {
  private readonly notes: ReadonlyMap<number, Note[1]>;
  private readonly state = new Map<string, Noted>();

  constructor(notes: readonly Note[] = []) { this.notes = new Map(notes); }

  /** What is different after this step, or nothing when the recording has no note there. Every step that has one must be asked for, in order. */
  compare(step: number, now: () => ReadonlyMap<string, Noted>): OtherValue[] | undefined {
    const changes = this.notes.get(step);
    if (!changes) return undefined;
    for (const [what, value] of Object.entries(changes)) {
      if (value === null) this.state.delete(what);
      else this.state.set(what, value);
    }
    const came = now(), { state } = this;
    return [...new Set([...state.keys(), ...came.keys()])].filter((what) => state.get(what) !== came.get(what))
      .map((what) => ({ what, ...(state.has(what) && { expected: state.get(what)! }), ...(came.has(what) && { came: came.get(what)! }) }));
  }
}
