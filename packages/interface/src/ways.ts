// How a program moves the player: with the same eight directions as someone at the keys.
import type { Point } from "@lasse-engine/core";
import { edgesOf, Shape, Walk, type Area, type Character, type World } from "@lasse-engine/world";

const KEYS = [["right"], ["right", "down"], ["down"], ["left", "down"], ["left"], ["left", "up"], ["up"], ["right", "up"]] as const;
const EIGHTH = Math.PI / 4;
/** This far beside the straight line, it turns to the other side. */
const ASIDE = 1.5;

/** The keys for a direction. */
export const keysToward = ({ x, y }: Point): readonly string[] => KEYS[(Math.round(Math.atan2(y, x) / EIGHTH) + 8) % 8]!;

/** Keeps to a straight line, although there are only eight directions: a little to one side of it, and then to the other. */
export class Line {
  private way: number | undefined;
  constructor(private readonly from: Point, readonly to: Point) {}

  /** The keys to hold next. Nothing when it is there, which is as close as one step gets. */
  keys({ x, y }: Point, step: number): readonly string[] | undefined {
    const { from, to } = this, left = { x: to.x - x, y: to.y - y }, whole = { x: to.x - from.x, y: to.y - from.y }, length = Math.hypot(whole.x, whole.y);
    const far = Math.hypot(left.x, left.y), ahead = length === 0 ? 0 : (left.x * whole.x + left.y * whole.y) / length;
    if (far <= Math.max(step * 0.75, 0.5) || (ahead <= 0 && far <= step * 3)) return undefined;
    const angle = Math.atan2(left.y, left.x) / EIGHTH, low = Math.floor(angle), part = angle - low;
    // Almost one of the eight directions, or so close that only the nearest one helps.
    if (part < 0.08 || part > 0.92 || far < step * 6) this.way = Math.round(angle);
    else {
      // How far it is to the right of the line, seen along it.
      const aside = length === 0 ? 0 : (whole.x * (y - from.y) - whole.y * (x - from.x)) / length;
      if (aside > ASIDE) this.way = low;
      else if (aside < -ASIDE) this.way = low + 1;
      else if (this.way === undefined || ((this.way - low + 8) % 8 > 1)) this.way = Math.round(angle);
    }
    return KEYS[((this.way % 8) + 8) % 8]!;
  }
}

export const facingOf = (player: Character) => player.script(Walk).facing;

/** How close the middle of the feet has to come to a place, so that they touch it. Measured in the room, because someone can be drawn larger there. */
function touching(player: Character): number {
  const { view: { x, y, zoom }, screen: { width, height } } = player.world, { worldPosition: at } = player;
  const middle = { x: width / 2 + (at.x - x) * zoom, y: height / 2 + (at.y - y) * zoom };
  const far = player.children.flatMap((child) => (child instanceof Shape ? edgesOf(child, () => undefined).flat() : [])).map((corner) => Math.hypot(corner.x - middle.x, corner.y - middle.y) / zoom);
  return far.length === 0 ? 0 : Math.min(...far);
}

/** Places in an area and on its edges, the ones nearest to the player first. */
export function placesIn(world: World, area: Area, from: Point): Point[] {
  const { view: { x, y, zoom }, screen: { width, height } } = world;
  const edges = edgesOf(area, () => undefined).map((edge) => edge.map((at) => ({ x: x + (at.x - width / 2) / zoom, y: y + (at.y - height / 2) / zoom }))), corners = edges.flat();
  if (corners.length === 0) return [];
  const xs = corners.map((at) => at.x), ys = corners.map((at) => at.y), left = Math.min(...xs), top = Math.min(...ys), wide = Math.max(...xs) - left, high = Math.max(...ys) - top;
  const columns = Math.min(15, Math.max(3, Math.ceil(wide / 6))), rows = Math.min(15, Math.max(3, Math.ceil(high / 6))), found: Point[] = [];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const at = { x: left + ((column + 0.5) * wide) / columns, y: top + ((row + 0.5) * high) / rows };
    if (area.contains(at)) found.push(at);
  }
  for (const edge of edges) edge.forEach((a, i) => {
    const b = edge[(i + 1) % edge.length]!, parts = Math.min(15, Math.max(1, Math.ceil(apart(a, b) / 6)));
    for (let part = 0; part < parts; part++) found.push({ x: a.x + ((b.x - a.x) * part) / parts, y: a.y + ((b.y - a.y) * part) / parts });
  });
  return found.sort((a, b) => apart(a, from) - apart(b, from));
}

/** A way that goes around the places where something happens to whoever walks in, unless there is no other. `into` is the one to walk into. */
export function wayAround(player: Character, to: Point, near = 0, into?: Area) {
  const avoid = player.world.offers.here.filter((offer) => offer.by === "enter" && offer.seen && offer.area !== into && offer.now() === true).map(({ area }) => area);
  const way = player.findWay(to, near, { avoid });
  return way.found || avoid.length === 0 ? way : player.findWay(to, near);
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The first of these places that someone can walk to, or why there is none. With `touch` it's enough to touch one of them with the feet, such as a door with a wall close
 * behind its edge. It tries only some, spread over all of them, because a large room takes long.
 */
export function firstWay(player: Character, places: readonly Point[], { tries = 8, touch = false, into = undefined as Area | undefined } = {}): { to: Point; path: Point[] } | string {
  let why = "there is no place to stand for it";
  const every = Math.max(1, Math.floor(places.length / tries)), reach = touch ? touching(player) : 0;
  for (let i = 0; i < places.length; i += every) {
    const to = places[i]!, way = wayAround(player, to, 0, into);
    if (way.found) return { to, path: way.path };
    if (way.why === "stuck") return way.why;
    const touched = touch ? places.reduce((best, place) => (apart(place, way.nearest) < apart(best, way.nearest) ? place : best)) : undefined;
    if (touched && apart(touched, way.nearest) <= reach * 2) {
      // `nearest` is a little short of it. This is where the feet just touch.
      const { nearest } = way;
      for (const much of [0.9, 1]) {
        const part = Math.min(1, (reach * much) / apart(touched, nearest));
        const close = wayAround(player, { x: touched.x + (nearest.x - touched.x) * part, y: touched.y + (nearest.y - touched.y) * part }, 0, into);
        if (close.found) return { to: touched, path: close.path };
      }
    }
    if (why !== "closed") why = way.why;
  }
  return why;
}

/** Places around someone where they surely don't touch an area any more. */
export function placesOut(world: World, area: Area, player: Character): Point[] {
  const from = player.worldPosition, inside = placesIn(world, area, from), reach = touching(player) * 1.2 + 2;
  return [20, 40, 70, 110].flatMap((far) => Array.from({ length: 8 }, (_, i) => ({ x: from.x + Math.cos((i * Math.PI) / 4) * far, y: from.y + Math.sin((i * Math.PI) / 4) * far })))
    .filter((place) => !area.contains(place) && inside.every((one) => apart(one, place) > reach));
}
