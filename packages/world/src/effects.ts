import type { Effect } from "@lasse-engine/render/src/sway";
import { FileError, list, named, number, object, only, text } from "./files";

/** How a picture moves or looks beyond what its node says. It changes nothing else in the game. */
export type EffectFile = {
  /** Leans like a plant in the wind: its foot stays, and its top moves. */
  kind: "sway";
  /** How far the top moves, as a part of its height. With two numbers the wind goes between them. Default `[0.02, 0.08]`. */
  strength?: number | [least: number, most: number];
  /** How long it takes the wind to change, in seconds. Default 3.5. */
  interval?: number;
  /** How often it goes back and forth in a second. Default 0.4. */
  speed?: number;
  /** From -1 to 1: 0, the default, leans as far to both sides, and 1 only to the right. */
  push?: number;
  /** How fast a stronger wind goes through the room, in the world per second, so that it reaches one plant after the other. Below 0 it goes to the left. With 0, the default, each has its own wind. */
  travel?: number;
  /** `game`, the default, stands still while a menu lets the game stand still. */
  clock?: "game" | "always";
};

/** Reads the effects of a project, with everything filled in. */
export function readEffects(files: Readonly<Record<string, EffectFile>>): Record<string, Effect> {
  return Object.fromEntries(Object.entries(object(files, "effects")).map(([name, file]) => {
    const where = `effect ${name}`, values = object(file, where);
    named({ sway: 1 }, text(values.kind, `${where}, kind`), "kind", where);
    only(values, ["kind", "strength", "interval", "speed", "push", "travel", "clock"], where);
    const { strength = [0.02, 0.08], interval = 3.5, speed = 0.4, push = 0, travel = 0, clock = "game" } = values;
    const between = (value: unknown, what: string, least: number, most: number) => {
      const read = number(value, `${where}, ${what}`);
      if (read < least || read > most) throw new FileError(`${where}, ${what}`, `it has to be from ${least} to ${most}, not ${read}`);
      return read;
    };
    const both = (Array.isArray(strength) ? list(strength, where) : [strength, strength]).map((one) => between(one, "strength", 0, 2)), [least, most] = both as [number, number];
    if (both.length !== 2 || least > most) throw new FileError(`${where}, strength`, "expected one number, or the least and the most");
    named({ game: 1, always: 1 }, text(clock, `${where}, clock`), "clock", where);
    return [name, { kind: "sway", strength: [least, most], interval: between(interval, "interval", 0.05, 600), speed: between(speed, "speed", 0, 20), push: between(push, "push", -1, 1), travel: number(travel, `${where}, travel`), always: clock === "always" }];
  }));
}
export const effectNames = (value: unknown, where: string): string[] => list(value, where).map((name) => text(name, where));
