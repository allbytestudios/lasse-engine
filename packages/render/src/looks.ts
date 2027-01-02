import type { Drift, Gusts } from "./gusts";
import type { Sway } from "./sway";

type Color = readonly [red: number, green: number, blue: number];

/** The whole picture takes one color, such as when someone is hit. What can be seen through stays so. */
export interface Fill { kind: "fill"; color: Color }
/** Every color gets this many times lighter. */
export interface Brighten { kind: "brighten"; light: number }
/** Breaks into pieces that vanish. */
export interface Dissolve {
  kind: "dissolve";
  shape: "dots" | "squares";
  /** How many pieces there are beside and below each other. */
  grid: readonly [number, number];
  /** Where it begins. */
  from: "top" | "bottom" | "all";
  /** While it dissolves, each of red, green and blue is at least as bright as here. */
  glow: Color;
}
/** Other colors for the same picture. */
export interface Recolor {
  kind: "recolor";
  /** How far all hues are turned, in degrees. */
  hue: number;
  /** 0 is gray, 1 is as it was. */
  saturation: number;
  brightness: number;
  /** How much white is mixed in, and then a color to multiply with. */
  pale: number;
  tint: Color;
  /** Only hues around this one change, in degrees: fully within `width`, and less and less for `soft` more. Gray has no hue, so it takes some saturation. */
  only?: { hue: number; width: number; soft: number; saturation: number };
}
/** The picture is added to what is behind it, like light: black can't be seen, and many together get white. */
export interface Light { kind: "light" }
/** What a game works out by itself for each point of a picture, in GLSL. */
export interface Own {
  kind: "own";
  /** The name of its code. */
  code: string;
  values: Readonly<Record<string, number | readonly number[]>>;
  /** Other pictures that the code can read, by the names it has for them. */
  pictures: Readonly<Record<string, string>>;
  /** How much room there is, as a part of the picture. Above 1 it can leave the picture. */
  room: number;
  /** Whether it looks different as time goes by. */
  moves: boolean;
  /** How much a picture has of it without being told. */
  amount: number;
  always: boolean;
}
/** What a picture can have more or less of, from 0 to 1. */
export type Measured = Fill | Brighten | Dissolve | Recolor | Own;
export type Effect = Sway | Gusts | Drift | Light | Measured;
/** An effect on one picture. Without an amount of its own it is always there. */
export interface Worn { effect: Effect; amount: number }

/** Whether it looks different a moment later, without anything being changed. */
export const goesOn = (effect: Effect): boolean => effect.kind === "sway" || effect.kind === "gusts" || effect.kind === "drift" || (effect.kind === "own" && effect.moves);

/** The hue of a color in degrees. */
export function hueOf([red, green, blue]: Color): number {
  const most = Math.max(red, green, blue), range = most - Math.min(red, green, blue);
  if (range === 0) return 0;
  const part = most === red ? (green - blue) / range : most === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return (part * 60 + 360) % 360;
}
