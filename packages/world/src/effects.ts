import type { Blades, Drift, Gusts } from "@lasse-engine/render/src/gusts";
import { hueOf, type Brighten, type Dissolve, type Effect, type Fill, type Light, type Own, type Recolor } from "@lasse-engine/render/src/looks";
import type { Sway } from "@lasse-engine/render/src/sway";
import { FileError, list, named, number, object, only, text, yesNo } from "./files";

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
/** The whole picture takes one color, such as white when someone is hit. What can be seen through stays so. */
export type FillFile = { kind: "fill"; /** Default "#ffffff". */ color?: string };
/** Every color gets lighter. */
export type BrightenFile = { kind: "brighten"; /** How many times, from 0 to 10. Default 2. */ light?: number };
/** The picture breaks into pieces that vanish. */
export type DissolveFile = {
  kind: "dissolve";
  /** Default `squares`. Dots shrink away, and squares vanish one by one. */
  shape?: "dots" | "squares";
  /** How many pieces there are beside and below each other. Default `[10, 10]`. */
  grid?: [columns: number, rows: number];
  /** Where it begins. Default `top`. With `all` the pieces go in any order. */
  from?: "top" | "bottom" | "all";
  /** While it dissolves, each of red, green and blue is at least as bright as in this color. Default "#000000", which changes nothing. */
  glow?: string;
};
/** Other colors for the same picture. First the hue, then saturation, brightness, pale and tint. */
export type RecolorFile = {
  kind: "recolor";
  /** How far hues are turned, in degrees. Default 0. */
  hue?: number;
  /** 0 is gray, 1, the default, is as it was. Up to 4. */
  saturation?: number;
  /** From 0 to 10. Default 1. */
  brightness?: number;
  /** How much white is mixed in, from 0 to 1. Default 0. */
  pale?: number;
  /** A color to multiply with. Default "#ffffff". */
  tint?: string;
  /** Only what has about the hue of this color changes. */
  only?: string;
  /** With `only`: how many degrees from that hue still change fully, over how many more it fades out, and how much saturation it takes, from 0 to 1. Default 30, 15 and 0.15. */
  width?: number;
  soft?: number;
  least?: number;
};
/** What the game works out by itself for each point of the picture, in GLSL. `codes` of `showGame` has the text. */
export type OwnFile = Clock & {
  kind: "own";
  /** The name of its text in `codes`. */
  code: string;
  /** What the code knows by these names: a number, two to four numbers, or a color such as "#ff8080", which is three from 0 to 1. */
  values?: Record<string, number | number[] | string>;
  /** Up to four other pictures that the code can read, by the names it has for them. They repeat without end. */
  pictures?: Record<string, string>;
  /** With more than 1, up to 4, it can leave the picture. Default 1. */
  room?: number;
  /** Whether it looks different as time goes by. Default true. With false, a picture that stands still costs nothing more. */
  moves?: boolean;
  /** How much a picture has of it without being told. Default 1. */
  amount?: number;
};
/** How a picture moves or looks beyond what its node says. It changes nothing else in the game. */
export type EffectFile = SwayFile | GustsFile | DriftFile | FillFile | BrightenFile | DissolveFile | RecolorFile | OwnFile | Light;

/** What a picture can have more or less of, and how much it has without being told. */
const usualAmounts: Partial<Record<Effect["kind"], number>> = { fill: 0, brighten: 0, dissolve: 0, recolor: 1, own: 1 };
export const usualAmount = (effect: Effect): number => (effect.kind === "own" ? effect.amount : (usualAmounts[effect.kind] ?? 1));
export const hasAmount = ({ kind }: Effect): boolean => usualAmounts[kind] !== undefined;

/** How much of an effect one picture has, as `sprite.effect("hit")`. */
export class SpriteEffect {
  constructor(readonly name: string, private now: number, private readonly changed: () => void) {}
  /** From 0 to 1. */
  get amount(): number { return this.now; }
  set amount(value) {
    if (!(value >= 0 && value <= 1)) throw new Error(`the amount of "${this.name}" has to be from 0 to 1, not ${value}`);
    if (value === this.now) return;
    this.now = value;
    this.changed();
  }
}

function colorAt(value: unknown, where: string): [number, number, number] {
  const read = text(value, where);
  if (!/^#[\da-f]{6}$/i.test(read)) throw new FileError(where, `it has to be like "#ff8080", not ${JSON.stringify(read)}`);
  return [1, 3, 5].map((at) => parseInt(read.slice(at, at + 2), 16) / 255) as [number, number, number];
}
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
    const color = (what: string) => colorAt(values[what], `${where}, ${what}`);
    const shade = (what: string, usual: [number, number, number]) => (values[what] === undefined ? usual : color(what));
    const choice = <T extends string>(what: string, usual: T, ...all: T[]) => named(Object.fromEntries(all.map((one) => [one, one])) as Record<string, T>, text(values[what] ?? usual, `${where}, ${what}`), what, where);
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
      fill: (): Fill => {
        only(values, ["kind", "color"], where);
        return { kind: "fill", color: shade("color", [1, 1, 1]) };
      },
      brighten: (): Brighten => {
        only(values, ["kind", "light"], where);
        return { kind: "brighten", light: between("light", 2, 0, 10) };
      },
      light: (): Light => {
        only(values, ["kind"], where);
        return { kind: "light" };
      },
      dissolve: (): Dissolve => {
        only(values, ["kind", "shape", "grid", "from", "glow"], where);
        const grid = values.grid === undefined ? [10, 10] as [number, number] : two("grid");
        if (!grid.every((one) => Number.isInteger(one) && one > 0)) throw new FileError(`${where}, grid`, "both have to be whole numbers above 0");
        return { kind: "dissolve", shape: choice("shape", "squares", "dots", "squares"), grid, from: choice("from", "top", "top", "bottom", "all"), glow: shade("glow", [0, 0, 0]) };
      },
      recolor: (): Recolor => {
        only(values, ["kind", "hue", "saturation", "brightness", "pale", "tint", "only", "width", "soft", "least"], where);
        if (values.only === undefined) for (const what of ["width", "soft", "least"]) if (values[what] !== undefined) throw new FileError(`${where}, ${what}`, "it needs `only`, a color");
        const around = values.only !== undefined && { only: { hue: hueOf(color("only")), width: between("width", 30, 0, 180), soft: between("soft", 15, 0, 180), saturation: between("least", 0.15, 0, 1) } };
        return { kind: "recolor", hue: any("hue", 0), saturation: between("saturation", 1, 0, 4), brightness: between("brightness", 1, 0, 10), pale: between("pale", 0, 0, 1), tint: shade("tint", [1, 1, 1]), ...around };
      },
      own: (): Own => {
        only(values, ["kind", "code", "values", "pictures", "room", "moves", "amount", "clock"], where);
        const checkName = (key: string, at: string) => {
          if (!/^[a-z][a-zA-Z\d]*$/.test(key) || /^(time|amount|place|effect|pictureAt|onePoint|onePixel|texture|chance|cloudy|brightness|main|finalColor|engine[A-Z].*|u[A-Z].*|v[A-Z].*|gl.*)$/.test(key)) throw new FileError(at, "its code can't use this name. It has to begin with a small letter, and can't be one that is there already");
        };
        const given = Object.fromEntries(Object.entries(object(values.values ?? {}, `${where}, values`)).map(([key, value]) => {
          const at = `${where}, values, ${key}`;
          checkName(key, at);
          if (typeof value === "string") return [key, colorAt(value, at)];
          if (!Array.isArray(value)) return [key, number(value, at)];
          if (value.length < 2 || value.length > 4) throw new FileError(at, `expected two to four numbers, not ${value.length}`);
          return [key, value.map((one) => number(one, at))];
        }));
        const pictures = Object.fromEntries(Object.entries(object(values.pictures ?? {}, `${where}, pictures`)).map(([key, image]) => {
          const at = `${where}, pictures, ${key}`;
          checkName(key, at);
          if (key in given) throw new FileError(at, "one of its values has this name already");
          return [key, text(image, at)];
        }));
        if (Object.keys(pictures).length > 4) throw new FileError(`${where}, pictures`, "there can be four at most");
        return { kind: "own", code: text(values.code, `${where}, code`), values: given, pictures, room: between("room", 1, 1, 4), moves: values.moves === undefined ? true : yesNo(values.moves, `${where}, moves`), amount: between("amount", 1, 0, 1), always: always() };
      },
    };
    return [name, named<() => Effect>(kinds, text(values.kind, `${where}, kind`), "kind", where)()];
  }));
}
