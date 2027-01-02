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
/** What a picture can have more or less of, from 0 to 1. */
export type Measured = Fill | Brighten | Dissolve | Recolor;
export type Effect = Sway | Gusts | Drift | Measured;
/** An effect on one picture. Without an amount of its own it is always there. */
export interface Worn { effect: Effect; amount: number }

/** The hue of a color in degrees. */
export function hueOf([red, green, blue]: Color): number {
  const most = Math.max(red, green, blue), range = most - Math.min(red, green, blue);
  if (range === 0) return 0;
  const part = most === red ? (green - blue) / range : most === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return (part * 60 + 360) % 360;
}
