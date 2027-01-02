import { Random, type Point } from "@lasse-engine/core";
import { Kind } from "@lasse-engine/wasm";
import { Drawn, type Piece } from "./interface";
import { Sprite, type AnyNode } from "./nodes";
import type { World } from "./world";

/** One number, or two to choose between for each one. */
export type Range = number | readonly [from: number, to: number];
interface One { age: number; life: number; x: number; y: number; right: number; down: number; turn: number; spin: number; cell: number; sprite: Sprite | undefined }

/** More than this at once is a mistake in its numbers. */
const MOST = 1000;
/** How large a dot is without a sheet. */
const DOT = 8;

/** A value on the way from birth to end: what a list says, evenly spread over the life. */
const along = (values: readonly number[], part: number): number => {
  const at = part * (values.length - 1), i = Math.min(Math.floor(at), values.length - 2);
  return values.length === 1 ? values[0]! : values[i]! + (values[i + 1]! - values[i]!) * (at - i);
};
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
    if (age >= life) return;
    if (this.flying.length >= MOST) throw new Error(`"${this.name}" has more than ${MOST} particles at once. Lower its rate or its life`);
    let sprite: Sprite | undefined;
    if (this.picture) {
      sprite = this.free.pop() ?? new Sprite(this, "particle");
      sprite.show(this.picture.sheet, cell);
      sprite.visible = true;
    }
    const one = { age, life, x, y, right: Math.cos(angle) * speed, down: Math.sin(angle) * speed, turn, spin, cell, sprite };
    this.flying.push(one);
    this.lay(one);
    this.changed(undefined);
  }

  private stateOf({ age, life, x, y, right, down, turn, spin }: One) {
    const part = age / life, { paints } = this, colors = paints.length === 1 ? paints : [0, 1, 2].map((i) => along(paints.map((color) => partsOf(color)[i]!), part));
    return {
      x: x + right * age + this.pull.x * age * age / 2, y: y + down * age + this.pull.y * age * age / 2, turn: turn + spin * age, size: along(this.growth, part), alpha: along(this.seen, part),
      color: paints.length === 1 ? paints[0]! : `#${colors.map((value) => Math.round(value as number).toString(16).padStart(2, "0")).join("")}`,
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
