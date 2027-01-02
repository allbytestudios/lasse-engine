// What events are made of. A file describes an event as plain data, and each part of it becomes an object of its own class: a command, a trigger or a condition.
// A part says which fields it has. That one description reads and checks the file, and tells an editor or an AI what can be written.
import { directionOf, stepToward, type Direction, type Point } from "@lasse-engine/core";
import { checkRemember, checkWhen, type Memory, type Remember, type When } from "../facts";
import { FileError, list, named, number, object, only, point, text, yesNo, type NodeFile, type ProjectFile } from "../files";
import type { DialogueLine } from "../dialogue";
import type { Steps } from "../stories";
import type { World } from "../world";
import type { Stage } from "./stage";
import { readText } from "./texts";

/** What is known while an event is read, so that every name in it can be checked. */
export interface About {
  readonly project: ProjectFile;
  readonly facts: Memory["facts"];
  readonly kinds: Kinds;
  /** The names of everything in the event's room. Undefined for what can be said in any room. */
  readonly nodes?: ReadonlySet<string>;
  /** It is a command in a text, so `speaker` is whoever says that. */
  readonly inText?: boolean;
}

/** One setting of a part: what it is, and how to read it from a file. */
export interface Field<T> {
  readonly kind: string;
  readonly optional: boolean;
  read(value: unknown, where: string, about: About): T;
}
export type Fields = Readonly<Record<string, Field<any>>>;
export type ValuesOf<F extends Fields> = { readonly [Key in keyof F]: F[Key] extends Field<infer T> ? T : never };

const field = <T>(kind: string, read: Field<T>["read"]): Field<T> => ({ kind, optional: false, read });
const oneOf = (all: Record<string, unknown> | undefined, what: string) => (value: unknown, where: string) => {
  named(all ?? {}, text(value, where), what, where);
  return value as string;
};
const isDirection = (value: unknown): value is Direction => {
  try {
    return directionOf(stepToward(value as Direction)) === value;
  } catch {
    return false;
  }
};

export const node = field<string>("someone or something in the room", (value, where, { nodes, inText }) => {
  const name = text(value, where), ours = ["player", ...(inText ? ["speaker"] : [])];
  if (nodes && !ours.includes(name) && !nodes.has(name)) throw new FileError(where, `there is no "${name}" in this room. There is ${[...ours, ...nodes].map((one) => `"${one}"`).join(", ")}`);
  return name;
});

/** The kinds of fields. A game's own parts use the same ones, or make more with `make`. */
export const fields = {
  make: field,
  number: field("number", number),
  text: field("text", text),
  yesNo: field("yes or no", yesNo),
  seconds: field("seconds", (value, where) => {
    if (number(value, where) < 0) throw new FileError(where, "it can't be below 0");
    return value as number;
  }),
  /** Someone or something in the room, by name. `player` is whoever the player walks with. */
  node,
  /** `[x, y]`, measured as the `x` and `y` of whoever goes there in the scene file, or the name of a node. */
  place: field<Point | string>("[x, y] or the name of a node", (value, where, about) => (typeof value === "string" ? node.read(value, where, about) : point(value, where))),
  direction: field<Direction>("direction", (value, where) => {
    if (!isDirection(value)) throw new FileError(where, `${JSON.stringify(value)} isn't a direction, such as "left" or "upRight"`);
    return value;
  }),
  room: field<string>("room", (value, where, { project }) => oneOf(project.scenes, "scene")(value, where)),
  sound: field<string>("sound", (value, where, { project }) => oneOf(project.sounds, "sound")(value, where)),
  effect: field<string>("effect", (value, where, { project }) => oneOf(project.effects, "effect")(value, where)),
  dialogue: field<string>("dialogue", (value, where, { project }) => oneOf(project.dialogues, "dialogue")(value, where)),
  person: field<string>("one of the project's people", (value, where, { project }) => oneOf(project.people, "person")(value, where)),
  lines: field<readonly DialogueLine[]>("lines of a conversation", (value, where, about) => {
    const { project } = about;
    if (list(value, where).length === 0) throw new FileError(where, "there has to be a line");
    for (const [i, line] of (value as unknown[]).entries()) {
      const at = `${where}, ${i + 1}`, parts = typeof line === "string" ? { text: line } : object(line, at);
      only(parts, ["text", "who", "mood"], at);
      const said = readText(text(parts.text, `${at}, text`), `${at}, text`, about);
      if (said.text.trim() === "" && said.commands.length === 0) throw new FileError(at, "it is empty");
      if (parts.who !== undefined) oneOf(project.people, "person")(parts.who, `${at}, who`);
      if (parts.mood !== undefined) text(parts.mood, `${at}, mood`);
    }
    return value as DialogueLine[];
  }),
  when: field<When>("tests of facts", (value, where, { facts }) => (checkWhen(value, where, facts), value as When)),
  remember: field<Remember>("changes of facts", (value, where, { facts }) => (checkRemember(value, where, facts), value as Remember)),
  commands: field<readonly Command[]>("commands", (value, where, about) => list(value, where).map((one, i) => readCommand(one, `${where}, ${i + 1}`, about))),
  conditions: field<readonly Condition[]>("conditions", (value, where, about) => list(value, where).map((one, i) => readCondition(one, `${where}, ${i + 1}`, about))),
  /** Numbers of a node, such as `{ "alpha": 0, "y": 20 }`. */
  numbers: field<Readonly<Record<string, number>>>("numbers of a node", (value, where) => {
    const all = object(value, where);
    only(all, ["x", "y", "scale", "turn", "alpha", "stretchX", "stretchY"], where);
    for (const [name, one] of Object.entries(all)) number(one, `${where}, ${name}`);
    return all as Record<string, number>;
  }),
  color: field<string>("color", (value, where) => {
    if (!/^#[\da-f]{6}$/i.test(text(value, where))) throw new FileError(where, `expected a color like "#ff8080", not ${JSON.stringify(value)}`);
    return value as string;
  }),
  choice: <T extends string>(...all: T[]): Field<T> => field<T>(all.map((one) => `"${one}"`).join(" or "), (value, where) => {
    if (!all.includes(value as T)) throw new FileError(where, `expected ${all.map((one) => `"${one}"`).join(" or ")}, not ${JSON.stringify(value)}`);
    return value as T;
  }),
  optional: <T>(one: Field<T>): Field<T | undefined> => ({ ...one, optional: true }),
} as const;

/** One thing that happens in an event. Every command is a class that extends this, usually through `commandWith`. */
export abstract class Command {
  static readonly fields: Fields = {};
  /** With this it can also be in a text, such as `@sound{bell}`: what the value in the braces means, as fields. Its `who` is the speaker. */
  static readonly inText?: (value: string) => Record<string, unknown>;
  /** Whether the event waits for it before the next one. If not, it goes on next to it, and the event waits for it at its end. */
  readonly sync: boolean = true;
  /** What it does. Each `yield` waits, as in a story. Everything it starts through the stage ends with the room. */
  abstract run(stage: Stage): Steps;
}

/** What sets an event off. It listens for that while the player is in the room. */
export abstract class Trigger {
  static readonly fields: Fields = {};
  /** Calls `start` each time it happens. That says whether the event begins: its conditions may not be so, or something else is going on. */
  /** `start` begins the event if everything it needs is so, and `can` says whether it is. */
  abstract listen(stage: Stage, start: () => boolean, can: () => boolean): void;
}

/** Something that has to be so for an event to begin. */
export abstract class Condition {
  static readonly fields: Fields = {};
  abstract isSo(world: World): boolean;
}

type Kind<Part> = (new () => Part) & { readonly fields: Fields };
export type CommandKind = Kind<Command> & { readonly inText?: (value: string) => Record<string, unknown> };
export type TriggerKind = Kind<Trigger>;
export type ConditionKind = Kind<Condition>;
/** All parts that can be in a file, by the name that files use. */
export interface Kinds {
  readonly commands: Readonly<Record<string, CommandKind>>;
  readonly triggers: Readonly<Record<string, TriggerKind>>;
  readonly conditions: Readonly<Record<string, ConditionKind>>;
}

type With<Part, F extends Fields> = (abstract new () => Part & ValuesOf<F>) & { readonly fields: F };
/**
 * A command with these fields: `class Shake extends commandWith({ seconds: fields.seconds }) { *run(stage) { … yield this.seconds; } }`.
 * In a file it is `{ "do": "shake", "seconds": 1 }`, once the game gives it to the world as one of its `commands`.
 */
export function commandWith<const F extends Fields>(own: F): With<Command, F> & { readonly inText?: (value: string) => Record<string, unknown> } {
  abstract class Own extends Command { static override readonly fields = own; }
  return Own as unknown as With<Command, F>;
}
export function triggerWith<const F extends Fields>(own: F): With<Trigger, F> {
  abstract class Own extends Trigger { static override readonly fields = own; }
  return Own as unknown as With<Trigger, F>;
}
export function conditionWith<const F extends Fields>(own: F): With<Condition, F> {
  abstract class Own extends Condition { static override readonly fields = own; }
  return Own as unknown as With<Condition, F>;
}

/** Makes the object that a part of a file describes. */
function read<Part extends object>(kinds: Readonly<Record<string, Kind<Part>>>, key: string, what: string, value: unknown, where: string, about: About, shared: Fields = {}): Part {
  const file = object(value, where);
  if (file[key] === undefined) throw new FileError(where, `it needs "${key}": which ${what} it is`);
  const name = text(file[key], `${where}, ${key}`), kind = named(kinds, name, what, where), all: Fields = { ...kind.fields, ...shared }, at = `${where} (${name})`;
  only(file, [key, ...Object.keys(all)], at);
  const values = Object.entries(all).flatMap(([own, { kind: expected, optional, read }]) => {
    if (file[own] !== undefined) return [[own, read(file[own], `${at}, ${own}`, about)]];
    if (!optional) throw new FileError(at, `it needs "${own}": ${expected}`);
    return [];
  });
  return Object.assign(new kind(), Object.fromEntries(values) as object);
}
export const readCommand = (value: unknown, where: string, about: About): Command => read(about.kinds.commands, "do", "command", value, where, about, { sync: fields.optional(fields.yesNo) });
export const readTrigger = (value: unknown, where: string, about: About): Trigger => read(about.kinds.triggers, "on", "trigger", value, where, about);
export const readCondition = (value: unknown, where: string, about: About): Condition => read(about.kinds.conditions, "is", "condition", value, where, about);

/** What can be written in a file, for an editor or an AI: each part with its fields. */
export function describe(kinds: Kinds): Record<keyof Kinds, Record<string, Record<string, { kind: string; optional: boolean }>>> {
  const all = (parts: Readonly<Record<string, { readonly fields: Fields }>>) => Object.fromEntries(Object.entries(parts).map(([name, { fields }]) =>
    [name, Object.fromEntries(Object.entries(fields).map(([own, { kind, optional }]) => [own, { kind, optional }]))]));
  return { commands: all(kinds.commands), triggers: all(kinds.triggers), conditions: all(kinds.conditions) };
}

/** The names of everything in a scene, also in the scenes it uses. */
export function namesIn(project: ProjectFile, file: NodeFile, found = new Set<string>(), scenes: readonly string[] = []): Set<string> {
  for (const child of Array.isArray(file?.children) ? file.children : []) {
    const name = child?.name ?? child?.scene ?? child?.kind;
    if (typeof name === "string") found.add(name);
    namesIn(project, child, found, scenes);
  }
  if (typeof file?.scene === "string" && !scenes.includes(file.scene)) namesIn(project, project.scenes[file.scene] ?? {}, found, [...scenes, file.scene]);
  return found;
}
