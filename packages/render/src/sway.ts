/** Leans like a plant in the wind: its foot stays, and the higher a part is, the further it moves. */
export interface Sway {
  kind: "sway";
  /** How far its top moves, as a part of its height: least and most. The wind goes back and forth between them. */
  strength: readonly [number, number];
  /** How long it takes the wind to change, in seconds. */
  interval: number;
  /** How often it goes back and forth in a second. */
  speed: number;
  /** From -1 to 1: 0 leans as far to both sides, and 1 only to the right. */
  push: number;
  /** How fast a stronger wind goes through the room, in the world per second. Below 0 it goes to the left. With 0 each plant has its own wind. */
  travel: number;
  /** Whether it goes on while a menu lets the game stand still. */
  always: boolean;
}
export type Effect = Sway;
/** How long it has been going on, in seconds: the game, and everything with what goes on under a menu. */
export interface Moment { game: number; always: number }

/** A number from 0 to 1 for each whole number, always the same. */
function chance(n: number): number {
  let mixed = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 2 ** 32;
}
/** Goes smoothly from one such number to the next. */
function weather(at: number): number {
  const first = Math.floor(at), part = at - first, soft = part * part * (3 - 2 * part);
  return chance(first) * (1 - soft) + chance(first + 1) * soft;
}

/** How far the top of something at a place leans to the right now, as a part of its height. */
export function leanOf({ strength: [least, most], interval, speed, push, travel, always }: Sway, x: number, y: number, moment: Moment): number {
  const time = always ? moment.always : moment.game, own = chance(Math.round(x * 7 + y * 131)), at = travel === 0 ? time + own * 1000 : time - x / travel;
  const wind = least + (most - least) * weather(at / interval), swing = Math.sin((time * speed + own) * 2 * Math.PI);
  return wind * (push + (1 - Math.abs(push)) * swing);
}
