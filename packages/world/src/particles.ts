import { Random, type Point } from "@lasse-engine/core";
import { Int, Kind } from "@lasse-engine/wasm";
import { Drawn, type Piece } from "./interface";
import { Sprite, type AnyNode } from "./nodes";
import type { World } from "./world";

/** One number, or two to choose between for each one. */
export type Range = number | readonly [from: number, to: number];
interface One { age: number; life: number; x: number; y: number; right: number; down: number; turn: number; spin: number; orbit: number; slow: number; shade: number; cell: number; sprite: Sprite | undefined }

/** More than this at once is a mistake in its numbers. */
const MOST = 1000;
/** How large a dot is without a sheet. */
const DOT = 8;

/** A value on the way from birth to end: what a list says, evenly spread over the life. */
const along = (values: readonly number[], part: number): number => {
  const at = part * (values.length - 1), i = Math.min(Math.floor(at), values.length - 2);
  return values.length === 1 ? values[0]! : values[i]! + (values[i + 1]! - values[i]!) * (at - i);
};
/**
 * How far something has come that set off with a speed, slows down, is pulled, and is carried around the middle all the while. Worked out at once, so that it is the same however often it is asked.
 * `turn` is in radians per second. A place is written as a number with two parts, where multiplying with `cos + i sin` turns it.
 */
export function flown({ x, y, right, down }: { x: number; y: number; right: number; down: number }, slow: number, pull: Point, turn: number, age: number): Point {
  const speed = Math.hypot(right, down), until = slow > 0 ? Math.min(age, speed / slow) : age, lost = speed > 0 ? slow / speed : 0;
  if (Math.abs(turn) < 1e-6) {
    const way = until - lost * until * until / 2, fall = age * age / 2;
    return { x: x + right * way + pull.x * fall, y: y + down * way + pull.y * fall };
  }
  /** The time that went by, and the time times itself, both seen from what turns. */
  const even = (time: number) => [Math.sin(turn * time) / turn, (Math.cos(turn * time) - 1) / turn] as const;
  const growing = (time: number) => {
    const c = Math.cos(turn * time), s = Math.sin(turn * time), part = turn * time;
    return [(c + part * s - 1) / (turn * turn), (part * c - s) / (turn * turn)] as const;
  };
  const first = even(until), second = growing(until), fall = growing(age), a = first[0] - lost * second[0], b = first[1] - lost * second[1];
  const u = x + right * a - down * b + pull.x * fall[0] - pull.y * fall[1], v = y + right * b + down * a + pull.x * fall[1] + pull.y * fall[0];
  const c = Math.cos(turn * age), s = Math.sin(turn * age);
  return { x: u * c - v * s, y: u * s + v * c };
}

/** The same color with another hue, so many degrees on. */
export function shaded([red, green, blue]: readonly number[], degrees: number): number[] {
  const most = Math.max(red!, green!, blue!), range = most - Math.min(red!, green!, blue!);
  if (range === 0 || degrees === 0) return [red!, green!, blue!];
  const sixth = (most === red ? (green! - blue!) / range : most === green ? (blue! - red!) / range + 2 : (red! - green!) / range + 4) + degrees / 60;
  return [5, 3, 1].map((from) => { const at = (((from + sixth) % 6) + 6) % 6; return most - range * Math.max(0, Math.min(1, at, 4 - at)); });
}

const partsOf = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

/**
 * Many small things that fly for a while, such as sparks, dust, leaves or rain. They only look: nothing notices them, and they have a chance of their own, so a game goes the same way with and without them.
 * They are in front of what comes before this node, and go along when it moves. `end` comes when it was switched off, or only had a burst, and the last one is gone.
 */
export class Particles extends Drawn<{ end: void }> {
  static override readonly kind = Kind.Particles;
  /** Whether new ones come. Those that are there fly on to their end. */
  active = true;
  /** How many seconds of it are over already when it begins, so that the air is full from the start. */
  ahead = 0;
  /** The direction they set off in, such as [0, -1] for up, and how far to each side of it, in degrees: 180 is every way. */
  toward: Point = { x: 0, y: -1 };
  spread = 0;
  /** What pulls at them, in distance per second and second, such as [0, 200] for things that fall. */
  pull: Point = { x: 0, y: 0 };
  /** How many degrees of hue each one can differ from the colors, to both sides. */
  shades = 0;
  private circling: Range = 0;
  private braking: Range = 0;
  private often = 10;
  private lasting: Range = 1;
  private quick: Range = 50;
  private turning: Range = 0;
  private place: { box: Point } | { circle: number } = { circle: 0 };
  private growth: readonly number[] = [1];
  private seen: readonly number[] = [1];
  private paints: readonly string[] = ["#ffffff"];
  private picture: { sheet: string; cells: readonly number[] } | undefined;
  private readonly chance: Random;
  private flying: One[] = [];
  private readonly free: Sprite[] = [];
  private owed = 0;
  private begun = false;

  constructor(parent: AnyNode | World, name: string) {
    super(parent, name);
    this.chance = new Random(`${name} ${this.id}`);
  }

  /** How many come in a second. */
  get rate(): number { return this.often; }
  set rate(value) { this.often = value === 0 ? 0 : this.size(value, "rate"); }
  /** For how many seconds each one is there. */
  get life(): Range { return this.lasting; }
  set life(value) {
    for (const one of [value].flat() as number[]) this.size(one, "life");
    this.lasting = this.range(value, "life");
  }
  /** Distance per second. */
  get speed(): Range { return this.quick; }
  set speed(value) { this.quick = this.range(value, "speed"); }
  /** How fast they turn, in degrees per second. They begin at any angle if this isn't 0. */
  get spin(): Range { return this.turning; }
  set spin(value) { this.turning = this.range(value, "spin"); }
  /** How fast they are carried around the node, in degrees per second. Each keeps its own direction too, so it goes in circles. */
  get orbit(): Range { return this.circling; }
  set orbit(value) { this.circling = this.range(value, "orbit"); }
  /** How much of their speed they lose in a second, until they stand still. */
  get slow(): Range { return this.braking; }
  set slow(value) {
    const read = this.range(value, "slow");
    if ([read].flat().some((one) => (one as number) < 0)) throw new Error(`"${this.name}" can't have a slow below 0`);
    this.braking = read;
  }
  /** Effects of the project that they have. Dots only know the kind `light`. */
  get effects(): readonly string[] { return this.world.effectSets[this.int(Int.effect)]!; }
  set effects(names) {
    this.world.wear(this as unknown as Sprite, names);
    for (const one of this.children) if (one instanceof Sprite) one.effects = names;
  }
  /** For the world: see `effects`. */
  wears(set: number): void { this.setInt(Int.effect, set); }
  /** Where they come from, around the node: anywhere in a box, or in a circle. */
  get from(): { box: Point } | { circle: number } { return this.place; }
  set from(value) {
    for (const one of "box" in value ? [value.box.x, value.box.y] : [value.circle]) if (!(one >= 0 && one < Infinity)) throw new Error(`"${this.name}" can't come from a place as large as ${one}`);
    this.place = value;
  }
  /** Their size from birth to end, such as [1, 0.2]. 1 is that of the picture, or a dot of 8. */
  get sizes(): readonly number[] { return this.growth; }
  set sizes(value) { this.growth = this.list(value, "sizes"); }
  /** How much of them can be seen from birth to end, such as [0, 1, 0]. */
  get alphas(): readonly number[] { return this.seen; }
  set alphas(value) { this.seen = this.list(value, "alphas"); }
  /** Their color from birth to end. A picture is multiplied with it. */
  get colors(): readonly string[] { return this.paints; }
  set colors(value) {
    if (value.length === 0) throw new Error(`"${this.name}" needs at least one color`);
    for (const one of value) if (!/^#[\da-f]{6}$/i.test(one)) throw new Error(`"${this.name}" can't have the color ${JSON.stringify(one)}. It has to be like "#ff8080"`);
    this.paints = this.changed([...value]);
  }
  /** Gives them a picture: a sheet, and the cells to choose from. Without one they are round dots. */
  show(sheet: string, cells: readonly number[] = [0]): void {
    if (cells.length === 0) throw new Error(`"${this.name}" needs at least one cell`);
    for (const cell of cells) this.world.sheet(sheet, cell);
    this.picture = { sheet, cells: [...cells] };
  }
  get sheet(): string | undefined { return this.picture?.sheet; }
  /** How many are flying now. */
  get count(): number { return this.flying.length; }

  /** So many at once, such as for a hit. It works while it isn't active too. */
  burst(count: number): void {
    if (!Number.isInteger(count) || count < 1) throw new Error(`"${this.name}" can't throw ${count} at once`);
    for (let i = 0; i < count; i++) this.bear(0);
  }

  /** For the world: some time has passed. */
  advance(dt: number): void {
    if (!this.begun) {
      this.begun = true;
      if (this.ahead > 0 && this.active) this.pass(this.ahead);
    }
    const before = this.flying.length;
    this.pass(dt);
    for (const one of this.flying) this.lay(one);
    if (before > 0 || this.flying.length > 0) this.changed(undefined);
    if (before > 0 && this.flying.length === 0 && !this.active) this.emit("end", undefined);
  }

  private pass(dt: number): void {
    for (const one of this.flying) one.age += dt;
    this.flying = this.flying.filter((one) => {
      if (one.age < one.life) return true;
      if (one.sprite) {
        one.sprite.visible = false;
        this.free.push(one.sprite);
      }
      return false;
    });
    if (!this.active) return;
    this.owed += this.often * dt;
    // Each one has the age that it would have if it had come exactly in its moment.
    for (; this.owed >= 1; this.owed--) this.bear((this.owed - 1) / this.often);
  }

  private bear(age: number): void {
    const { chance, toward, place } = this, pick = (range: Range) => (typeof range === "number" ? range : chance.between(range[0], range[1]));
    const angle = Math.atan2(toward.y, toward.x) + chance.between(-this.spread, this.spread) * Math.PI / 180, speed = pick(this.quick), life = pick(this.lasting), spin = pick(this.turning);
    // The root spreads them evenly over a circle.
    const way = chance.between(0, 2 * Math.PI), far = "circle" in place ? place.circle * Math.sqrt(chance.next()) : 0;
    const [x, y] = "box" in place ? [chance.between(-0.5, 0.5) * place.box.x, chance.between(-0.5, 0.5) * place.box.y] : [Math.cos(way) * far, Math.sin(way) * far];
    const turn = this.turning === 0 ? 0 : chance.between(0, 360), cells = this.picture?.cells, cell = cells ? cells[chance.whole(0, cells.length - 1)]! : 0;
    const orbit = pick(this.circling), slow = pick(this.braking), shade = this.shades === 0 ? 0 : chance.between(-this.shades, this.shades);
    if (age >= life) return;
    if (this.flying.length >= MOST) throw new Error(`"${this.name}" has more than ${MOST} particles at once. Lower its rate or its life`);
    let sprite: Sprite | undefined;
    if (this.picture) {
      sprite = this.free.pop();
      if (!sprite) {
        sprite = new Sprite(this, "particle");
        sprite.effects = this.effects;
      }
      sprite.show(this.picture.sheet, cell);
      sprite.visible = true;
    }
    const one = { age, life, x, y, right: Math.cos(angle) * speed, down: Math.sin(angle) * speed, turn, spin, orbit, slow, shade, cell, sprite };
    this.flying.push(one);
    this.lay(one);
    this.changed(undefined);
  }

  private stateOf(one: One) {
    const { age, life, turn, spin, orbit, slow, shade } = one, part = age / life, { paints } = this, same = paints.length === 1 && shade === 0;
    const colors = same ? [] : shaded([0, 1, 2].map((i) => along(paints.map((color) => partsOf(color)[i]!), part)), shade);
    return {
      ...flown(one, slow, this.pull, orbit * Math.PI / 180, age), turn: turn + spin * age, size: along(this.growth, part), alpha: along(this.seen, part),
      color: same ? paints[0]! : `#${colors.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`,
    };
  }
  private lay(one: One): void {
    if (!one.sprite) return;
    const { x, y, turn, size, alpha, color } = this.stateOf(one);
    Object.assign(one.sprite, { x, y, turn, scale: size, alpha, tint: color });
  }

  private range(value: Range, what: string): Range {
    const both = [value].flat() as number[];
    if (!both.every(Number.isFinite) || (Array.isArray(value) && value.length !== 2)) throw new Error(`"${this.name}" needs a number or two as its ${what}, not ${JSON.stringify(value)}`);
    return value;
  }
  private list(value: readonly number[], what: string): readonly number[] {
    if (value.length === 0 || value.some((one) => !(one >= 0 && one < Infinity))) throw new Error(`"${this.name}" needs numbers of 0 or more as its ${what}, not ${JSON.stringify(value)}`);
    return this.changed([...value]);
  }

  override get says(): string { return "particles"; }
  protected override make(): Piece[] {
    return this.flying.filter((one) => !one.sprite).map((one) => {
      const { x, y, size, alpha, color } = this.stateOf(one), wide = DOT * size;
      return { kind: "box" as const, x, y, width: wide, height: wide, round: wide / 2, color: `${color}${Math.round(Math.min(1, alpha) * 255).toString(16).padStart(2, "0")}` };
    }).filter(({ width }) => width > 0);
  }
}
