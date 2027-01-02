import { directionOf, heldDirection, type Direction, type Point } from "@lasse-engine/core";
import { AnimatedSprite, type Character } from "./nodes";
import { Script } from "./script";

export interface WalkOptions {
  /** Distance per second. Default: the `speed` of the script. */
  speed?: number;
  /** It's enough to come this close, such as to a chest that is solid itself. */
  near?: number;
  /** Straight there, and nothing is in the way, such as in a story that begins behind a door. */
  through?: boolean;
  /** Calls when it is over: whether they got there. With `replaced` they were sent somewhere else or removed, and it comes in the next step. Not when it is cancelled. */
  then?(arrived: boolean, replaced?: boolean): void;
}

interface Trip {
  path: Point[];
  speed: number;
  through: boolean;
  then: WalkOptions["then"];
  /** For how many seconds something has been in the way. */
  held: number;
}

/** Whoever is stopped for this many seconds gives up. */
const PATIENCE = 0.5;

/**
 * Lets a character walk, with the keys `up`, `down`, `left` and `right`, or by itself with `to`. It plays `walk-left`, `stand-left` and so on.
 */
export class Walk extends Script<Character> {
  /** Distance per second. */
  speed = 100;
  /** How many times faster while the key `run` is held. With 1 there is no running. */
  run = 1;
  facing: Direction = "down";
  /** The AnimatedSprite among the character's children. */
  sprite = "body";
  /** Whether the player walks with it. It is off for everyone else in a room, who only walks when a script says so. */
  player = true;
  /** While this is true the player can't walk, such as during a conversation. */
  locked = false;
  /** The first words of its animations, such as `ready` for `ready-left` while it stands in a fight. */
  standing = "stand";
  going = "walk";
  private body!: AnimatedSprite;
  private trip: Trip | undefined;

  override ready(): void {
    this.body = this.node.find(this.sprite, AnimatedSprite);
    this.show(false);
  }

  /** Whether it is on its way somewhere by itself. */
  get walking(): boolean { return this.trip !== undefined; }

  /**
   * Walks to a place in the world by itself, around what is in the way. The keys don't move it meanwhile. Someone who can't get there stays where they are, and
   * `then` hears false. On a board only the board moves it, so there it is over at once, as `replaced`. Gives a function that cancels it.
   */
  to(place: Point, { speed = this.speed, near = 0, through = false, then }: WalkOptions = {}): () => void {
    if (!(speed > 0 && speed < Infinity)) throw new Error(`"${this.node.name}" can't walk with a speed of ${speed}`);
    if (![place.x, place.y].every(Number.isFinite)) throw new Error(`"${this.node.name}" can't walk to x ${place.x}, y ${place.y}`);
    const way = through ? { found: true as const, path: [straight(this.node.worldPosition, place, near)] } : this.node.findWay(place, near);
    // Without a way it is over in the next step, so `then` never comes before this function is done.
    const trip: Trip = { path: way.found ? [...way.path] : [], speed, through, then, held: way.found ? 0 : Infinity };
    this.leave();
    this.trip = trip;
    return () => { if (this.trip === trip) this.trip = undefined; };
  }

  /** Whoever waits for the way so far hears that it is over. */
  private leave(): void {
    const then = this.trip?.then;
    this.trip = undefined;
    if (then) this.world.tweens.soon(undefined, () => then(false, true));
  }
  override removed(): void { this.leave(); }

  /** For a board: it takes a step, or stands still again. */
  goes(toward: Direction | undefined): void {
    this.leave();
    this.facing = toward ?? this.facing;
    this.show(toward !== undefined);
  }

  /** Looks somewhere. */
  face(direction: Direction): void {
    this.facing = direction;
    this.show(false);
  }

  override update(dt: number): void {
    // On a board it is the board that moves it, and a fight can show other animations. Whoever is sent somewhere meanwhile stays.
    if (this.world.standsOn.get(this.node)?.squareOf(this.node)) return this.leave();
    if (this.trip) return this.travel(this.trip, dt);
    if (!this.player) return this.show(false);
    const toward: Point = this.locked ? { x: 0, y: 0 } : heldDirection(this.world.keys);
    this.facing = directionOf(toward) ?? this.facing;
    const faster = this.run !== 1 && this.world.keys.isDown("run") ? this.run : 1, speed = this.speed * faster * this.world.paceOf(this.node);
    // Walking diagonally isn't faster.
    const distance = (speed * dt) / (Math.hypot(toward.x, toward.y) || 1);
    const moved = this.node.move(toward.x * distance, toward.y * distance);
    // Someone pushing straight against a wall stands still, instead of walking on the spot.
    const moving = Math.hypot(moved.x, moved.y) > speed * dt * 0.1;
    this.show(moving);
    // The legs keep up. A game without running can choose the speed itself.
    if (this.run !== 1) this.body.speed = moving ? faster : 1;
  }

  private travel(trip: Trip, dt: number): void {
    const { path, through } = trip, whole = trip.speed * this.world.paceOf(this.node) * dt;
    let left = whole, came = 0;
    while (left > 1e-9 && path.length > 0) {
      const from = this.node.worldPosition, goal = path[0]!, x = goal.x - from.x, y = goal.y - from.y, far = Math.hypot(x, y);
      if (far < 1e-6) {
        path.shift();
        continue;
      }
      const part = Math.min(1, left / far), step = { x: x * part, y: y * part };
      this.facing = directionOf(step) ?? this.facing;
      if (through) this.node.worldPosition = part === 1 ? goal : { x: from.x + step.x, y: from.y + step.y };
      else this.node.move(step.x, step.y);
      const now = this.node.worldPosition, moved = Math.hypot(now.x - from.x, now.y - from.y), wanted = far * part;
      came += moved;
      left -= wanted;
      if (Math.hypot(goal.x - now.x, goal.y - now.y) < 1e-3) path.shift();
      else if (moved < wanted * 0.5) break;
    }
    const arrived = path.length === 0 && trip.held < Infinity;
    if (!arrived) trip.held = came < whole * 0.1 ? trip.held + dt : 0;
    this.show(came > whole * 0.1);
    if (!arrived && trip.held < PATIENCE) return;
    this.trip = undefined;
    trip.then?.(arrived);
    // They stand still, unless someone has sent them on.
    if (!this.trip && !this.node.removed) this.show(false);
  }

  private show(moving: boolean): void {
    this.body.play(`${moving ? this.going : this.standing}-${this.facing}`);
  }
}

function straight(from: Point, to: Point, near: number): Point {
  const x = to.x - from.x, y = to.y - from.y, far = Math.hypot(x, y);
  const part = far <= near ? 0 : (far - near) / far;
  return part === 1 ? { x: to.x, y: to.y } : { x: from.x + x * part, y: from.y + y * part };
}
