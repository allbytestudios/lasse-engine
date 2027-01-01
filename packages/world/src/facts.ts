// What the game remembers, by name: what a project says about it, and the tests and changes that its files use.
import { FileError, number, object, only, text, type NodeFile, type ProjectFile } from "./files";
import type { Plain } from "./recording";

/**
 * How long something is remembered:
 * - `save`: it is part of a saved game, so loading an older one brings back how it was then.
 * - `playthrough`: from a new game on, through all its saved games. Loading doesn't change it, such as which scenes were already seen.
 * - `session`: until the tab of the browser is closed, also through a new game.
 */
export type Lasts = "save" | "playthrough" | "session";
export type Value = string | number | boolean;
/** Something that the game can remember, with its value at first. A value alone lasts as long as `save`. */
export type FactFile = Value | { value: Value; lasts?: Lasts };

/** Tests for what the game remembers: `{ "story": 3 }`, `{ "story": { "from": 6, "to": 8 } }`, `{ "met": { "not": true } }`. All of them have to be so. */
export type When = Record<string, Test>;
export type Test = Value | { from?: number; to?: number } | { not: Value };
/** What the game remembers from now on: `{ "met": true }`, or `{ "coins": { "add": 5 } }`. */
export type Remember = Record<string, Value | { add: number }>;

/** Keeps what lasts longer than a saved game, such as in the browser. */
export interface Keeper {
  read(lasts: "playthrough", playthrough: string): Record<string, unknown> | undefined;
  read(lasts: "session"): Record<string, unknown> | undefined;
  write(lasts: "playthrough" | "session", values: Record<string, Plain>, playthrough: string): void;
}

const isValue = (value: unknown): value is Value => ["string", "boolean"].includes(typeof value) || Number.isFinite(value);
type Facts = ReadonlyMap<string, { value: Value; lasts: Lasts }>;

function readFacts(project: Pick<ProjectFile, "facts">): Facts | undefined {
  if (project.facts === undefined) return undefined;
  return new Map(Object.entries(object(project.facts, "facts")).map(([name, file]) => {
    const where = `facts, ${name}`;
    if (name.includes("/")) throw new FileError(where, "a name can't have a / in it, because the engine and scripts use those for themselves");
    const { value, lasts = "save", ...more } = isValue(file) ? { value: file } : object(file, where);
    only(more, ["value", "lasts"], where);
    if (!isValue(value)) throw new FileError(where, `it needs a first value: a text, a number, true or false`);
    if (!["save", "playthrough", "session"].includes(lasts as string)) throw new FileError(`${where}, lasts`, `expected "save", "playthrough" or "session", not ${JSON.stringify(lasts)}`);
    return [name, { value, lasts: lasts as Lasts }] as const;
  }));
}

/** Finds a fact that the project has. Without a list of them in the project, any name will do. */
function known(facts: Facts | undefined, name: string, where: string): { value: Value } | undefined {
  if (!facts) return undefined;
  const fact = facts.get(name);
  if (!fact) throw new FileError(where, `there is no fact "${name}". There is ${[...facts.keys()].map((one) => `"${one}"`).join(", ") || "none"}`);
  return fact;
}
function sameKind(fact: { value: Value } | undefined, value: unknown, where: string): void {
  if (fact && typeof fact.value !== typeof value) throw new FileError(where, `expected something like ${JSON.stringify(fact.value)}, not ${JSON.stringify(value)}`);
}

export function checkWhen(when: unknown, where: string, facts?: Facts): void {
  for (const [key, value] of Object.entries(object(when ?? {}, where))) {
    const at = `${where}, ${key}`, fact = known(facts, key, where);
    if (isValue(value)) {
      sameKind(fact, value, at);
      continue;
    }
    const test = object(value, at);
    only(test, ["from", "to", "not"], at);
    if ("not" in test ? Object.keys(test).length > 1 || !isValue(test.not) : Object.keys(test).length === 0) throw new FileError(at, 'expected a value, { "from": 1, "to": 3 } or { "not": 1 }');
    if ("not" in test) sameKind(fact, test.not, at);
    for (const end of ["from", "to"]) {
      if (test[end] === undefined) continue;
      number(test[end], `${at}, ${end}`);
      sameKind(fact, test[end], at);
    }
  }
}

export function checkRemember(remember: unknown, where: string, facts?: Facts): void {
  for (const [key, value] of Object.entries(object(remember ?? {}, where))) {
    const at = `${where}, ${key}`, fact = known(facts, key, where);
    if (isValue(value)) {
      sameKind(fact, value, at);
      continue;
    }
    const change = object(value, at);
    only(change, ["add"], at);
    sameKind(fact, number(change.add, at), at);
  }
}

/** Whether something is so in what the game remembers. What was never set counts as 0 for numbers, and as false. */
export function isSo(when: When | undefined, memory: ReadonlyMap<string, unknown>): boolean {
  const same = (known: unknown, value: unknown) => known === value || (known === undefined && (value === 0 || value === false));
  return Object.entries(when ?? {}).every(([key, test]) => {
    const known = memory.get(key);
    if (typeof test !== "object") return same(known, test);
    if ("not" in test) return !same(known, test.not);
    const amount = known === undefined ? 0 : known;
    return typeof amount === "number" && amount >= (test.from ?? -Infinity) && amount <= (test.to ?? Infinity);
  });
}

/** Everything the game remembers. Scripts can use names of their own too; those last as long as `save`. */
export class Memory extends Map<string, unknown> {
  /** From the project. Without a list there, it is undefined and nothing is checked. */
  readonly facts: Facts | undefined;
  /** Something was set since someone last put this back to false. */
  changed = false;
  private readonly unkept = new Set<Lasts>();
  /** What the engine itself remembers for longer than a save: which events have happened. */
  private readonly events = new Map<string, Lasts>();

  constructor(project: Pick<ProjectFile, "facts" | "scenes" | "events">) {
    super();
    this.facts = readFacts(project);
    for (const [name, scene] of Object.entries(project.scenes)) checkStates(scene, name, this.facts);
    for (const [name, event] of Object.entries(project.events ?? {})) if (event?.once !== undefined) this.events.set(`event/${name}`, event.once);
    this.begin();
  }

  override set(name: string, value: unknown): this {
    const fact = this.facts?.get(name);
    sameKind(fact, value, `memory, ${name}`);
    if (this.get(name) !== value) {
      this.changed = true;
      if (this.lasts(name) !== "save") this.unkept.add(this.lasts(name));
    }
    return super.set(name, value);
  }

  remember(changes: Remember = {}): void {
    for (const [key, value] of Object.entries(changes)) this.set(key, typeof value === "object" ? (Number(this.get(key)) || 0) + value.add : value);
  }

  /** How long this is remembered. */
  lasts(name: string): Lasts { return this.facts?.get(name)?.lasts ?? this.events.get(name) ?? "save"; }

  /** Everything that lasts this long. */
  part(lasts: Lasts): Record<string, unknown> {
    return Object.fromEntries([...this].filter(([name]) => this.lasts(name) === lasts));
  }

  /** Forgets everything and begins with these values, one after the other. What is in none of them gets its first value. */
  begin(...values: Readonly<Record<string, unknown>>[]): void {
    this.clear();
    this.changed = true;
    for (const [name, { value }] of this.facts ?? []) super.set(name, value);
    for (const part of values) for (const [name, value] of Object.entries(part)) this.set(name, value);
  }

  /** What was kept earlier, without anything that the project has changed since. */
  fitting(values: Readonly<Record<string, unknown>> = {}, lasts: Lasts): Record<string, Plain> {
    return Object.fromEntries(Object.entries(values).filter(([name, value]) => {
      if (this.lasts(name) !== lasts) return false;
      return lasts === "save" || typeof value === typeof (this.facts?.get(name)?.value ?? true);
    })) as Record<string, Plain>;
  }

  /** Gives what has changed and lasts longer than a saved game to whoever keeps it. */
  keep(keeper: Keeper | undefined, playthrough: string): void {
    for (const lasts of this.unkept) if (lasts !== "save") keeper?.write(lasts, this.part(lasts) as Record<string, Plain>, playthrough);
    this.unkept.clear();
  }
}

/** Looks through a scene before anyone is in it, so that a wrong name is found when the game starts. Everything else about it is checked when it is built. */
function checkStates(file: NodeFile, where: string, facts: Facts | undefined): void {
  const label = typeof file?.name === "string" ? `${where} › ${file.name}` : where;
  if (Array.isArray(file?.states)) for (const [i, state] of file.states.entries()) checkWhen(object(state, `${label}, state ${i + 1}`).when, `${label}, state ${i + 1}, when`, facts);
  if (Array.isArray(file?.children)) for (const child of file.children) checkStates(child, label, facts);
}

/** Keeps it in this browser: a playthrough for good, and a session until the tab is closed. `game` is a name that no other game on this site has. */
export function browserKeeper(game: string, forGood: Storage = localStorage, forNow: Storage = sessionStorage): Keeper {
  const place = (lasts: "playthrough" | "session", playthrough = "") => lasts === "session" ? [forNow, `lasse:${game}:session`] as const : [forGood, `lasse:${game}:playthrough:${playthrough}`] as const;
  return {
    read(lasts: "playthrough" | "session", playthrough?: string) {
      const [storage, name] = place(lasts, playthrough);
      try {
        return object(JSON.parse(storage.getItem(name) ?? "{}"), name);
      } catch {
        return undefined; // Something broken is the same as nothing: the game can still be played.
      }
    },
    write(lasts, values, playthrough) {
      const [storage, name] = place(lasts, playthrough);
      try {
        storage.setItem(name, JSON.stringify(values));
      } catch {
        console.warn(`The browser has no room to keep what lasts for the ${text(lasts, name)}`);
      }
    },
  };
}
