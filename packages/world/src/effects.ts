import type { Blades, Drift, Effect, Gusts } from "@lasse-engine/render/src/gusts";
import type { Sway } from "@lasse-engine/render/src/sway";
import { FileError, list, named, number, object, only, text } from "./files";

type Clock = {
  /** `game`, the default, stands still while a menu lets the game stand still. */
  clock?: "game" | "always";
};
/** Leans like a plant in the wind: its foot stays, and its top moves. */
export type SwayFile = Clock & {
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
};
/** Light and dark bands that go over a picture, as when wind goes through high grass. */
export type GustsFile = Clock & {
  kind: "gusts";
  /** How much lighter it gets in the middle of a light band, from 0 to 4. Default 0.25. */
  light?: number;
  /** How much darker it gets in the dark band that follows, from 0 to 1. Default 0.2. */
  dark?: number;
  /** How wide a band is, in the world. Default 80. */
  width?: number;
  /** How far it is from one light band to the next, at least twice the width. Default 500. */
  every?: number;
  /** How far they go in a second, in the world. Below 0 they go the other way. Default 120. */
  speed?: number;
  /** Which way they go, in degrees: 0, the default, is to the right, and 90 is down. */
  angle?: number;
  /** How wavy their edges are, from 0 to 1. Default 0.5. */
  rough?: number;
  /** How much of them is missing here and there, from 0 to 1. Default 0.5. */
  patchy?: number;
  /** The color of the light. Default "#ffffff". */
  color?: string;
  /** Only what has about this color changes, such as the green in a picture of a whole village. */
  only?: string;
  /** Small flecks that light up where a light band goes by, like single blades of grass. */
  blades?: {
    /** How much lighter they get, from 0 to 10. Default 1. */
    strength?: number;
    /** About how large one is, in the world. Default `[3, 12]`. */
    size?: [width: number, height: number];
    /** From 0 to 1: the higher, the fewer there are. Default 0.75. */
    threshold?: number;
    /** From 0 to 1: how softly they begin. Default 0.1. */
    soft?: number;
    /** From 0 to 1: how uneven they are. Default 0. */
    grain?: number;
    /** How fast they move to the right, in the world per second. Default 0. */
    speed?: number;
  };
};
/** One or two pictures that go over another one without end, such as the shadows of clouds. The brighter they are, the lighter or darker it gets. */
export type DriftFile = Clock & {
  kind: "drift";
  /** Images of the project. At least one. */
  lightImage?: string;
  darkImage?: string;
  /** How much they do, from 0 to 4 and from 0 to 1. Default 0.2. */
  light?: number;
  dark?: number;
  /** How far they go in a second, in the world. */
  speed: [x: number, y: number];
  /** How large they are in the world. Default is their own size. */
  size?: [width: number, height: number];
};
/** How a picture moves or looks beyond what its node says. It changes nothing else in the game. */
export type EffectFile = SwayFile | GustsFile | DriftFile;

function readBlades(file: unknown, where: string): Blades {
  const values = object(file, where);
  only(values, ["strength", "size", "threshold", "soft", "grain", "speed"], where);
  const between = (what: string, usual: number, most: number) => {
    const read = number(values[what] ?? usual, `${where}, ${what}`);
    if (read < 0 || read > most) throw new FileError(`${where}, ${what}`, `it has to be from 0 to ${most}, not ${read}`);
    return read;
  };
  const size = list(values.size ?? [3, 12], `${where}, size`).map((one) => number(one, `${where}, size`));
  if (size.length !== 2 || Math.min(...size) <= 0) throw new FileError(`${where}, size`, "expected two numbers above 0");
  return { strength: between("strength", 1, 10), size: size as [number, number], threshold: between("threshold", 0.75, 1), soft: between("soft", 0.1, 1), grain: between("grain", 0, 1), speed: number(values.speed ?? 0, `${where}, speed`) };
}

/** Reads the effects of a project, with everything filled in. */
export function readEffects(files: Readonly<Record<string, EffectFile>>): Record<string, Effect> {
  return Object.fromEntries(Object.entries(object(files, "effects")).map(([name, file]) => {
    const where = `effect ${name}`, values = object(file, where);
    const between = (what: string, usual: number, least: number, most: number, value: unknown = values[what] ?? usual) => {
      const read = number(value, `${where}, ${what}`);
      if (read < least || read > most) throw new FileError(`${where}, ${what}`, `it has to be from ${least} to ${most}, not ${read}`);
      return read;
    };
    const any = (what: string, usual: number) => number(values[what] ?? usual, `${where}, ${what}`);
    const two = (what: string): [number, number] => {
      const read = list(values[what], `${where}, ${what}`).map((one) => number(one, `${where}, ${what}`));
      if (read.length !== 2) throw new FileError(`${where}, ${what}`, `expected two numbers, not ${read.length}`);
      return read as [number, number];
    };
    const color = (what: string): [number, number, number] => {
      const read = text(values[what], `${where}, ${what}`);
      if (!/^#[\da-f]{6}$/i.test(read)) throw new FileError(`${where}, ${what}`, `it has to be like "#ff8080", not ${JSON.stringify(read)}`);
      return [1, 3, 5].map((at) => parseInt(read.slice(at, at + 2), 16) / 255) as [number, number, number];
    };
    const always = () => named({ game: false, always: true }, text(values.clock ?? "game", `${where}, clock`), "clock", where);
    const kinds = {
      sway: (): Sway => {
        only(values, ["kind", "strength", "interval", "speed", "push", "travel", "clock"], where);
        const { strength = [0.02, 0.08] } = values;
        const both = (Array.isArray(strength) ? strength : [strength, strength]).map((one) => between("strength", 0, 0, 2, one)), [least, most] = both as [number, number];
        if (both.length !== 2 || least > most) throw new FileError(`${where}, strength`, "expected one number, or the least and the most");
        return { kind: "sway", strength: [least, most], interval: between("interval", 3.5, 0.05, 600), speed: between("speed", 0.4, 0, 20), push: between("push", 0, -1, 1), travel: any("travel", 0), always: always() };
      },
      gusts: (): Gusts => {
        only(values, ["kind", "light", "dark", "width", "every", "speed", "angle", "rough", "patchy", "color", "only", "blades", "clock"], where);
        const width = between("width", 80, 1, 100000), every = any("every", 500);
        if (every < 2 * width) throw new FileError(`${where}, every`, `it has to be at least twice the width, which is ${2 * width}, not ${every}`);
        return {
          kind: "gusts", light: between("light", 0.25, 0, 4), dark: between("dark", 0.2, 0, 1), width, every, speed: any("speed", 120), angle: any("angle", 0), rough: between("rough", 0.5, 0, 1), patchy: between("patchy", 0.5, 0, 1),
          color: values.color === undefined ? [1, 1, 1] : color("color"), ...(values.only !== undefined && { only: color("only") }), ...(values.blades !== undefined && { blades: readBlades(values.blades, `${where}, blades`) }), always: always(),
        };
      },
      drift: (): Drift => {
        only(values, ["kind", "lightImage", "darkImage", "light", "dark", "speed", "size", "clock"], where);
        const image = (what: "lightImage" | "darkImage") => values[what] !== undefined && { [what]: text(values[what], `${where}, ${what}`) };
        if (values.lightImage === undefined && values.darkImage === undefined) throw new FileError(where, "it needs a lightImage or a darkImage");
        const size = values.size === undefined ? undefined : two("size");
        if (size && Math.min(...size) <= 0) throw new FileError(`${where}, size`, "both have to be above 0");
        return { kind: "drift", ...image("lightImage"), ...image("darkImage"), light: between("light", 0.2, 0, 4), dark: between("dark", 0.2, 0, 1), speed: two("speed"), ...(size && { size }), always: always() };
      },
    };
    return [name, named(kinds, text(values.kind, `${where}, kind`), "kind", where)()];
  }));
}
