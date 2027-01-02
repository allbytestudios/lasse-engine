import type { Point } from "@lasse-engine/core";
import { Kind } from "@lasse-engine/wasm";
import { Node } from "./nodes";

/** A corner of a piece of ground, measured from the node: how large things are there, where 1 is their own size, and how fast people walk. Without `pace` that is as much as the size. */
export interface GroundCorner { x: number; y: number; size: number; pace?: number }
export interface Footing { size: number; pace: number }

/**
 * How large things look at each place of a room that is drawn with depth. Places stay points of the picture, so walls, areas and the camera know nothing about it.
 * On flat ground in true perspective the size changes evenly over the picture, so a triangle or a parallelogram with a size at each corner is exact. A slope is more of them.
 */
export class Ground extends Node {
  static override readonly kind = Kind.Ground;
  private pieces: readonly (readonly GroundCorner[])[] = [];
  /** The point that everyone leans toward, such as where the walls of a tower would meet. Measured from the node. */
  vantage: Point | undefined;
  /** How much they lean: 1 is exactly toward it, 0 not at all. */
  lean = 0;

  /** Pieces with three or four corners in order around them. Those beside each other share corners, so that nobody jumps. */
  get shapes(): readonly (readonly GroundCorner[])[] { return this.pieces; }
  set shapes(value) {
    for (const piece of value) {
      if (piece.length !== 3 && piece.length !== 4) throw new Error(`"${this.name}" has a piece with ${piece.length} corners. It needs 3 or 4`);
      for (const { x, y, size, pace = size } of piece) if (![x, y].every(Number.isFinite) || !(size > 0 && size < Infinity) || !(pace > 0 && pace < Infinity)) throw new Error(`"${this.name}" needs a size and a pace above 0 at each corner, not ${size} and ${pace} at ${x}, ${y}`);
      for (const [a, b, c] of triangles(piece)) if (Math.abs(twice(a, b, c)) < 1e-6) throw new Error(`"${this.name}" has a piece whose corners are on one line`);
    }
    this.pieces = value.map((piece) => piece.map((corner) => ({ ...corner })));
  }

  /** What it is like at a place in the world. Beside all pieces, the nearest edge counts. */
  at(place: Point): Footing {
    const from = this.worldPosition, x = place.x - from.x, y = place.y - from.y;
    let best: Footing = { size: 1, pace: 1 }, least = Infinity;
    for (const piece of this.pieces) for (const [a, b, c] of triangles(piece)) {
      const all = twice(a, b, c), here = { x, y }, parts = [twice(here, b, c) / all, twice(a, here, c) / all, twice(a, b, here) / all] as const;
      const mix = ([i, j, k]: readonly number[]): Footing => ({ size: a.size * i! + b.size * j! + c.size * k!, pace: paceOf(a) * i! + paceOf(b) * j! + paceOf(c) * k! });
      if (parts.every((part) => part >= -1e-9)) return mix(parts);
      for (const [one, other, shares] of [[a, b, (t: number) => [1 - t, t, 0]], [b, c, (t: number) => [0, 1 - t, t]], [c, a, (t: number) => [t, 0, 1 - t]]] as const) {
        const right = other.x - one.x, down = other.y - one.y, t = Math.min(1, Math.max(0, ((x - one.x) * right + (y - one.y) * down) / (right * right + down * down)));
        const far = Math.hypot(one.x + right * t - x, one.y + down * t - y);
        if (far < least - 1e-9) [least, best] = [far, mix(shares(t))];
      }
    }
    return best;
  }

  /** How far someone at a place leans, in degrees clockwise. Never more than 30. */
  leanAt({ x, y }: Point): number {
    if (!this.vantage || this.lean === 0) return 0;
    const from = this.worldPosition, angle = Math.atan2(from.x + this.vantage.x - x, Math.max(1, y - from.y - this.vantage.y)) * 180 / Math.PI;
    return Math.min(30, Math.max(-30, angle * this.lean));
  }
}

const paceOf = ({ size, pace = size }: GroundCorner) => pace;
const twice = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
function triangles([a, b, c, d]: readonly GroundCorner[]): [GroundCorner, GroundCorner, GroundCorner][] { return d ? [[a!, b!, c!], [a!, c!, d]] : [[a!, b!, c!]]; }
