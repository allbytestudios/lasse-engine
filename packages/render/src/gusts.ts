import type { Moment, Sway } from "./sway";

/** Light and dark bands that go over a picture, as when wind goes through high grass. */
export interface Gusts {
  kind: "gusts";
  /** How much lighter and darker it gets in the middle of a band. 0 is not at all. */
  light: number;
  dark: number;
  /** How wide a band is, and how far it is from one to the next, in the world. */
  width: number;
  every: number;
  /** In the world per second. Below 0 it goes the other way. */
  speed: number;
  /** Which way the bands go, in degrees: 0 is to the right, 90 is down. */
  angle: number;
  /** From 0 to 1: how wavy the edges are, and how much of a band is missing here and there. */
  rough: number;
  patchy: number;
  /** The color of the light, from 0 to 1 for red, green and blue. */
  color: readonly [number, number, number];
  /** Only what has about this color changes. */
  only?: readonly [number, number, number];
  blades?: Blades;
  always: boolean;
}
/** Small flecks that light up where a light band goes by, like single blades of grass. */
export interface Blades {
  /** How much lighter they get. */
  strength: number;
  /** About how large one is, in the world. */
  size: readonly [number, number];
  /** From 0 to 1: the higher, the fewer there are. */
  threshold: number;
  /** From 0 to 1: how softly they begin, and how uneven they are. */
  soft: number;
  grain: number;
  /** How fast they move to the right, in the world per second. */
  speed: number;
}
/** One or two pictures that go over another one without end: the brighter they are, the lighter or darker it gets. */
export interface Drift {
  kind: "drift";
  lightImage?: string;
  darkImage?: string;
  light: number;
  dark: number;
  /** How far it goes in a second, in the world. */
  speed: readonly [number, number];
  /** How large the pictures are in the world. Without it, as large as they are. */
  size?: readonly [number, number];
  always: boolean;
}
export type Effect = Sway | Gusts | Drift;

/** After this many bands the same ones come again. Numbers stay small that way, which graphics cards of phones need. */
export const BANDS = 64;
const around = (value: number, length: number) => ((value % length) + length) % length;
const timeOf = (effect: { always: boolean }, moment: Moment) => (effect.always ? moment.always : moment.game);

/** How many bands have gone by. */
export const bandsGone = (gusts: Gusts, moment: Moment): number => around((timeOf(gusts, moment) * gusts.speed) / gusts.every, BANDS);
/** After this many blades the same ones come again. */
export const BLADES = 1024;
/** How many blades have gone by. */
export const bladesGone = (gusts: Gusts, blades: Blades, moment: Moment): number => around((timeOf(gusts, moment) * blades.speed) / blades.size[0], BLADES);
/** How far the pictures have gone, as a part of their size, from 0 to 1. */
export function driftGone(drift: Drift, [width, height]: readonly [number, number], moment: Moment): [number, number] {
  const time = timeOf(drift, moment);
  return [around((time * drift.speed[0]) / width, 1), around((time * drift.speed[1]) / height, 1)];
}
