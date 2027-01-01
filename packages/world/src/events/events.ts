import { FileError, list, named, object, only, text, type ProjectFile } from "../files";
import type { Lasts, Remember, When } from "../facts";
import type { Steps } from "../stories";
import type { World } from "../world";
import { commands, Scene } from "./commands";
import { allSo, conditions, factsOf } from "./conditions";
import { fields, namesIn, readTrigger, type About, type Command, type CommandKind, type Condition, type ConditionKind, type Kinds, type Trigger, type TriggerKind } from "./parts";
import type { Stage } from "./stage";
import { Called, triggers } from "./triggers";

/** A part of a file, such as `{ "do": "delay", "seconds": 1 }`. The class with that name decides what else is in it. */
export type PartFile<Key extends string> = { [name in Key]: string } & { [field: string]: unknown };

/** Something that happens in one room, step by step. */
export interface EventFile {
  /** What it is, for whoever works on the game. */
  about?: string;
  room: string;
  /** What sets it off. With several, any of them does. */
  starts: PartFile<"on"> | PartFile<"on">[];
  /** What has to be so as well: facts, and anything else that there is a condition for. All of it has to be so. */
  when?: When;
  conditions?: PartFile<"is">[];
  /** It happens one time, and this is how long that is remembered. */
  once?: Lasts;
  steps: PartFile<"do">[];
  /** What is remembered when it is over. */
  remember?: Remember;
}

/** An event as the engine uses it: made of objects, from its file. */
export class GameEvent {
  private constructor(
    readonly name: string, readonly about: string, readonly room: string, readonly triggers: readonly Trigger[], readonly conditions: readonly Condition[],
    readonly once: Lasts | undefined, readonly commands: readonly Command[], /** The scenes that it puts into the room. */ readonly adds: readonly string[], private readonly remember: Remember,
  ) {}

  static read(name: string, value: unknown, { project, facts, kinds }: About): GameEvent {
    const where = `event ${name}`, file = object(value, where);
    only(file, ["about", "room", "starts", "when", "conditions", "once", "steps", "remember"], where);
    const room = text(file.room, `${where}, room`), scene = named(project.scenes, room, "scene", `${where}, room`), added = scenesIn(file.steps), nodes = namesIn(project, scene), about: About = { project, facts, kinds, nodes };
    for (const one of added) if (project.scenes[one]) namesIn(project, { children: [{ name: project.scenes[one].name ?? one, ...project.scenes[one] }] }, nodes);
    if (file.starts === undefined) throw new FileError(where, `it needs "starts": what sets it off`);
    const starts = [file.starts].flat().map((one, i, { length }) => readTrigger(one, length > 1 ? `${where}, starts, ${i + 1}` : `${where}, starts`, about));
    if (starts.length === 0) throw new FileError(`${where}, starts`, "nothing sets it off");
    const needs = [...(file.when === undefined ? [] : [factsOf(fields.when.read(file.when, `${where}, when`, about))]), ...fields.conditions.read(file.conditions ?? [], `${where}, conditions`, about)];
    if (file.once !== undefined && !["save", "playthrough", "session"].includes(file.once as string)) throw new FileError(`${where}, once`, `expected "save", "playthrough" or "session", not ${JSON.stringify(file.once)}`);
    if (list(file.steps, `${where}, steps`).length === 0) throw new FileError(`${where}, steps`, "nothing happens in it");
    const steps = fields.commands.read(file.steps, `${where}, step`, about);
    checkLast(file.steps, `${where}, step`);
    return new GameEvent(name, file.about === undefined ? "" : text(file.about, `${where}, about`), room, starts, needs, file.once as Lasts | undefined, steps, added, fields.remember.read(file.remember ?? {}, `${where}, remember`, about));
  }

  /** Whether it has happened, if it happens only once. */
  isDone({ memory }: World): boolean { return this.once !== undefined && memory.get(eventKey(this.name)) === true; }
  isSo(world: World): boolean { return !this.isDone(world) && allSo(this.conditions, world); }

  /** What happens in it. `at` hears which command it has got to. */
  *play(stage: Stage, at: (step: number) => void): Steps {
    for (const [i, command] of this.commands.entries()) {
      at(i);
      try {
        yield* stage.play([command]);
      } catch (error) {
        throw new Error(`event ${this.name}, step ${i + 1}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    }
    yield* stage.rest();
  }

  /** It is over: everything about that is remembered together, so it has never half happened. */
  finish({ memory }: World): void {
    memory.remember(this.remember);
    if (this.once !== undefined) memory.set(eventKey(this.name), true);
  }
}

/** Changing the room can only be the end of an event. */
function checkLast(steps: unknown, where: string, isEnd = true): void {
  for (const [i, step] of (steps as Record<string, unknown>[]).entries()) {
    const last = isEnd && i === (steps as unknown[]).length - 1, at = `${where}, ${i + 1}`;
    if (step.do === "scene" && !last) throw new FileError(at, "changing the room has to be the last step, because an event belongs to one room");
    for (const inner of ["steps", "then", "else"]) if (Array.isArray(step[inner])) checkLast(step[inner], `${at}, ${inner}`, last && inner !== "steps");
  }
}

/** The scenes that an event puts into the room. */
function scenesIn(steps: unknown): string[] {
  if (!Array.isArray(steps)) return [];
  return (steps as Record<string, unknown>[]).flatMap((step) => [...(step?.do === "add" && typeof step.scene === "string" ? [step.scene] : []), ...["steps", "then", "else"].flatMap((inner) => scenesIn(step?.[inner]))]);
}

/** In what the game remembers: that an event has happened. */
export const eventKey = (name: string) => `event/${name}`;

/** What is known about an event of this room: for an editor, a test or a program that plays. */
export interface EventHere { name: string; about: string; /** It has happened, and only happens once. */ done: boolean; /** Everything that it needs is so. It begins as soon as something sets it off. */ ready: boolean }

/** The engine's parts, and those of the game. */
export function kindsWith(own: Partial<Kinds>): Kinds {
  const more = <T>(ours: Readonly<Record<string, T>>, theirs: Readonly<Record<string, T>> = {}, what: string) => {
    for (const name of Object.keys(theirs)) if (Object.hasOwn(ours, name)) throw new Error(`there already is a ${what} "${name}" in the engine`);
    return { ...ours, ...theirs };
  };
  return { commands: more<CommandKind>(commands, own.commands, "command"), triggers: more<TriggerKind>(triggers, own.triggers, "trigger"), conditions: more<ConditionKind>(conditions, own.conditions, "condition") };
}

/** The events of a game. One at a time happens, in the order of the file: the first whose conditions are so. */
export class Events {
  private readonly all: readonly GameEvent[];
  private running: { event: GameEvent; step: number } | undefined;

  constructor(private readonly world: World, { project, ...about }: About) {
    this.all = Object.entries(object(project.events ?? {}, "events")).map(([name, file]) => GameEvent.read(name, file, { project, ...about }));
  }

  /** The scenes that the events of a room put into it, so that their pictures are there in time. */
  addedIn(room: string): string[] { return this.all.filter((event) => event.room === room).flatMap(({ adds }) => adds); }

  /** What happens now, and which of its steps, counted from 1. */
  get now(): { name: string; step: number } | undefined { return this.running && this.world.stories.open ? { name: this.running.event.name, step: this.running.step + 1 } : undefined; }

  /** The events of this room, in their order. */
  get here(): EventHere[] {
    return this.inRoom().map((event) => ({ name: event.name, about: event.about, done: event.isDone(this.world), ready: event.isSo(this.world) }));
  }

  /** Begins an event that starts with `called`, if everything it needs is so. Gives whether it does. */
  call(name: string): boolean {
    const event = this.inRoom().find((one) => one.name === name);
    if (!event) throw new Error(`there is no event "${name}" in ${this.world.room}`);
    if (!event.triggers.some((one) => one instanceof Called)) throw new Error(`the event "${name}" doesn't start with "called"`);
    return this.start(event, this.world.stage);
  }

  /** For the stage: the room is there, and from now on its events can happen. */
  listen(stage: Stage): void {
    this.running = undefined;
    for (const event of this.inRoom()) for (const trigger of event.triggers) trigger.listen(stage, () => this.start(event, stage), () => event.isSo(this.world));
  }

  private inRoom(): readonly GameEvent[] { return this.all.filter(({ room }) => room === this.world.room); }

  private start(event: GameEvent, stage: Stage): boolean {
    const { world } = this;
    if (world.stage !== stage || !world.ready || world.stories.open || !["player", "talk"].includes(world.keysOf) || !event.isSo(world)) return false;
    const running = { event, step: 0 };
    this.running = running;
    stage.story(function* () {
      world.emit("event", { name: event.name, what: "begins" });
      yield* event.play(stage, (step) => (running.step = step));
    }, { then: () => {
      const { leadsTo } = stage;
      stage.clean();
      event.finish(world);
      this.running = undefined;
      // Before anyone hears of it, so that nobody has the keys in between.
      if (leadsTo) world.go(leadsTo.room, { at: leadsTo.at, ...(world.player && { who: world.player }) });
      world.emit("event", { name: event.name, what: "ends" });
    } });
    return true;
  }
}
