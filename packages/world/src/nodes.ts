import type { SpriteEffect } from "./effects";
import type { CueHeard } from "./cues";
import { Emitter, type Point } from "@lasse-engine/core";
import { Flag, Found, Int, Kind, Num, numberAt, wholeAt } from "@lasse-engine/wasm";
import type { NodeFile } from "./files";
import type { AnyScript, ScriptClass } from "./script";
import type { World } from "./world";

/** A node of any kind, whatever it can tell its listeners. */
export type AnyNode = Node<any>;

/**
 * A part of the game: a place with other nodes in it, which move, scale, hide and disappear together with it. Its numbers live in the engine's core.
 * A scene file makes them, or your code does: `new Sprite(parent, "name")`.
 */
export class Node<Signals extends object = object> extends Emitter<Signals> {
  static readonly kind: Kind = Kind.Node;
  readonly world: World;
  /** Its row in the core's tables. */
  readonly id: number;
  private inside: AnyNode[] = [];
  private above: AnyNode | undefined;
  private gone = false;
  /** For the world: in which round of noticing this node was new, or began to notice. */
  since: number;
  /** What a scene file says about it, if it comes from one. */
  file: NodeFile | undefined;
  /** The scripts attached to it. */
  readonly scripts: AnyScript[] = [];

  /** Only the first node of a world has no parent. The others get theirs right away, so there are no nodes that are nowhere. */
  constructor(parent: AnyNode | World, readonly name: string) {
    super();
    if (name === "" || name.includes("/")) throw new Error(`a name can't be empty or have a / in it: "${name}"`);
    const above = parent instanceof Node ? parent : undefined;
    if (above?.gone) throw new Error(`"${above.name}" was removed`);
    this.world = above?.world ?? (parent as World);
    this.id = this.world.core.create((this.constructor as typeof Node).kind);
    this.world.remember(this);
    this.since = this.world.round;
    above?.add(this);
  }

  /** Where it is, measured from its parent. y grows downward. */
  get x(): number { return this.number(Num.x); }
  set x(value) { this.setNumber(Num.x, value); }
  get y(): number { return this.number(Num.y); }
  set y(value) { this.setNumber(Num.y, value); }
  get scale(): number { return this.number(Num.scale); }
  set scale(value) {
    if (value < 0) throw new Error(`"${this.name}" can't have a scale below 0`);
    this.setNumber(Num.scale, value);
  }
  /** Turned clockwise, in degrees, with everything in it. */
  get turn(): number { return this.number(Num.turn); }
  set turn(value) { this.setNumber(Num.turn, value); }
  /** How much of it can be seen, with everything in it: 1 is all, 0.5 half see-through, 0 nothing. */
  get alpha(): number { return this.number(Num.alpha); }
  set alpha(value) { this.setNumber(Num.alpha, Math.min(1, Math.max(0, value))); }
  /** Hides it, with everything in it. Something hidden still blocks and notices. */
  get visible(): boolean { return this.flag(Flag.visible); }
  set visible(value) { this.setFlag(Flag.visible, value); }
  /** Draws its children by how far down they stand, so that someone can walk behind a table and in front of it. */
  get sorted(): boolean { return this.flag(Flag.sorted); }
  set sorted(value) { this.setFlag(Flag.sorted, value); }

  /** Where it is in the world. */
  get worldPosition(): Point {
    let { x, y } = this;
    for (let node = this.above; node; node = node.above) {
      const size = node.scale * node.depth, at = turned({ x: x * size, y: y * size }, node.turn + node.leaning);
      x = node.x + at.x;
      y = node.y + at.y;
    }
    return { x, y };
  }
  set worldPosition({ x, y }) {
    const { above } = this, from = above?.worldPosition ?? { x: 0, y: 0 }, size = above?.worldScale ?? 1;
    const at = turned({ x: (x - from.x) / size, y: (y - from.y) / size }, -(above?.worldTurn ?? 0));
    this.x = at.x;
    this.y = at.y;
  }

  /** How many times larger it is than its own size, with the scale of everything it is in. */
  get worldScale(): number { return this.scale * this.depth * (this.above?.worldScale ?? 1); }

  /** How far it is turned in the world, in degrees. */
  get worldTurn(): number { return this.turn + this.leaning + (this.above?.worldTurn ?? 0); }

  /** Whether it stands on the ground of a room with depth (`Ground`), and so gets smaller far away. Every character does. */
  get onGround(): boolean { return this.world.standing.has(this); }
  set onGround(value) {
    if (value && !this.gone) this.world.standing.add(this);
    else if (this.world.standing.delete(this)) this.stands(1, 0);
  }
  /** How much smaller it looks because of the ground, and how far it leans. `scale` and `turn` are its own. */
  get depth(): number { return this.number(Num.depth); }
  get leaning(): number { return this.number(Num.lean); }
  /** For the world. */
  stands(depth: number, lean: number): void {
    this.setNumber(Num.depth, depth);
    this.setNumber(Num.lean, lean);
  }

  /** What kind of node it is, such as "Sprite". */
  get kind(): string { return Kind[(this.constructor as typeof Node).kind]!; }
  get parent(): AnyNode | undefined { return this.above; }
  get children(): readonly AnyNode[] { return this.inside; }
  get removed(): boolean { return this.gone; }

  /** Moves a node into this one, as the last child or in front of `before`. */
  add<Child extends AnyNode>(child: Child, before?: AnyNode): Child {
    if (this.gone || child.removed) throw new Error(`"${(this.gone ? this : child).name}" was removed`);
    if (before && before.above !== this) throw new Error(`"${before.name}" isn't in "${this.name}"`);
    if (child as AnyNode === before) return child;
    for (let node: AnyNode | undefined = this; node; node = node.above) {
      if (node === child) throw new Error(`"${child.name}" can't be inside itself`);
    }
    if (child.above) child.above.inside = child.above.inside.filter((other) => other !== child);
    child.above = this;
    this.inside.splice(before ? this.inside.indexOf(before) : this.inside.length, 0, child);
    this.world.core.attach(child.id, this.id, before?.id);
    return child;
  }

  /** Finds a node inside this one by name, such as `"chest"` or `"chest/lid"`. */
  find(path: string): AnyNode;
  /** The same, and checks that it is the kind you expect: `find("door", Area)`. */
  find<Found extends AnyNode>(path: string, kind: new (parent: AnyNode, name: string) => Found): Found;
  find(path: string, kind?: new (parent: AnyNode, name: string) => AnyNode): AnyNode {
    let node: AnyNode = this;
    for (const name of path.split("/")) {
      const next = node.inside.find((child) => child.name === name);
      if (!next) {
        const names = node.inside.map((child) => `"${child.name}"`).join(", ");
        throw new Error(`"${node.name}" has no "${name}" in it. It has ${names || "nothing"}`);
      }
      node = next;
    }
    if (!kind || node instanceof kind) return node;
    throw new Error(`"${path}" is a ${(node as AnyNode).kind}, not a ${Kind[(kind as unknown as typeof Node).kind]}`);
  }

  /** The script of this kind that is attached to it. */
  script<Found extends AnyScript>(kind: ScriptClass<Found>): Found {
    const found = this.scripts.find((script) => script instanceof kind);
    if (!found) throw new Error(`"${this.name}" has no script ${kind.name}`);
    return found as Found;
  }

  /** Takes it out of the game for good, with everything in it. */
  remove(): void {
    if (this.gone) return;
    if (this === (this.world.root as AnyNode)) throw new Error("The root can't be removed");
    for (const child of [...this.inside]) child.remove();
    this.world.detachScripts(this);
    if (this.above) this.above.inside = this.above.inside.filter((other) => other !== this);
    this.above = undefined;
    this.gone = true;
    this.world.forget(this);
    this.world.core.remove(this.id);
    this.clear();
  }

  // After a node is removed, its row can belong to another one.
  protected number(column: Num): number { return this.gone ? 0 : this.world.core.numbers[numberAt(this.id, column)]!; }
  protected setNumber(column: Num, value: number): void {
    if (!Number.isFinite(value)) throw new Error(`"${this.name}" can't have ${value} as its ${Num[column]}`);
    if (!this.gone) this.world.core.numbers[numberAt(this.id, column)] = value;
  }
  protected int(column: Int): number { return this.gone ? 0 : this.world.core.whole[wholeAt(this.id, column)]!; }
  protected setInt(column: Int, value: number): void {
    if (!this.gone) this.world.core.whole[wholeAt(this.id, column)] = value;
  }
  protected flag(flag: Flag): boolean { return (this.int(Int.flags) & flag) !== 0; }
  protected setFlag(flag: Flag, on: boolean): void {
    this.setInt(Int.flags, on ? this.int(Int.flags) | flag : this.int(Int.flags) & ~flag);
  }
}

/** A picture, or one cell of a sheet. The feet of the picture are where the node is. */
export class Sprite<Signals extends object = object> extends Node<Signals> {
  static override readonly kind: Kind = Kind.Sprite;

  /** Mirrored left to right. */
  get flipped(): boolean { return this.flag(Flag.flipped); }
  set flipped(value) { this.setFlag(Flag.flipped, value); }

  /** The sheet it shows, by its name in the project, and which cell of it. */
  get sheet(): string | undefined { return this.world.sheets[this.removed ? -1 : this.int(Int.sheet)]; }
  get cell(): number { return this.int(Int.cell); }

  /** Its own width and height, on top of the scale. 1 is as it was drawn, 2 is twice as wide. Below 0 it is mirrored. What is inside it isn't stretched. */
  get stretchX(): number { return this.number(Num.stretchX); }
  set stretchX(value) { this.setNumber(Num.stretchX, value); }
  get stretchY(): number { return this.number(Num.stretchY); }
  set stretchY(value) { this.setNumber(Num.stretchY, value); }
  /** A color that the picture is multiplied with, such as "#ff8080". White changes nothing. */
  get tint(): string { return `#${this.int(Int.tint).toString(16).padStart(6, "0")}`; }
  set tint(color) {
    if (!/^#[\da-f]{6}$/i.test(color)) throw new Error(`"${this.name}" can't have the tint ${JSON.stringify(color)}. It has to be like "#ff8080"`);
    this.setInt(Int.tint, parseInt(color.slice(1), 16));
  }

  /** Effects of the project that the picture has, by their names, such as `["breeze"]`. They only change how it looks. */
  get effects(): readonly string[] { return this.world.effectSets[this.int(Int.effect)]!; }
  set effects(names) { this.world.wear(this as unknown as Sprite, names); }
  /** How much it has of one of them, to change: `this.tween(sprite.effect("hit"), { amount: 0 }, 0.5)`. Only kinds such as `fill` and `dissolve` have an amount. */
  effect(name: string): SpriteEffect { return this.world.effectOf(this as unknown as Sprite, name); }
  /** For the world: the number of what it has now. */
  wears(set: number): void { this.setInt(Int.effect, set); }

  /** Shows a sheet, by its name in the project. */
  show(sheet: string, cell = 0): void {
    this.setInt(Int.sheet, this.world.sheet(sheet, cell));
    this.setInt(Int.cell, cell);
  }
}

/** A sprite that plays animations. `end` comes when one that doesn't repeat is over. */
export class AnimatedSprite extends Sprite<{ end: string; /** The animation came to a cue that has a name. */ cue: CueHeard }> {
  static override readonly kind = Kind.AnimatedSprite;
  /** The set of animations it chooses from, by its name in the project. */
  animations = "";
  private current = "";

  /** Which animation it shows. */
  get animation(): string { return this.current; }
  get playing(): boolean { return this.flag(Flag.playing); }
  set playing(value) { this.setFlag(Flag.playing, value && this.current !== ""); }
  /** 1 is normal, 2 is twice as fast. */
  get speed(): number { return this.number(Num.speed); }
  set speed(value) {
    if (value < 0) throw new Error(`"${this.name}" can't play backward`);
    this.setNumber(Num.speed, value);
  }

  /** Which frame it shows, counted from 0. On the way back of a back-and-forth it counts on. Set it to go to the start of a frame. */
  get frame(): number { return this.int(Int.frame); }
  set frame(value) {
    if (this.removed) return;
    this.world.core.showFrame(this.id, value);
    this.world.cued.get(this)?.jump(this.seconds, this.speed);
  }
  /** For the world: how far it is in this round. */
  get seconds(): number { return this.number(Num.seconds); }

  /** Starts an animation. One that is already playing goes on, so this can be called in every update. */
  play(name: string): void {
    if (name === this.current && this.playing) return;
    if (this.removed) return;
    this.world.core.play(this.id, this.world.animation(this.animations, name));
    this.current = name;
    this.world.startCues(this, this.animations, name);
  }
}

/** The form of what it is in: a circle, a capsule, or an outline with any number of corners. */
export class Shape extends Node {
  static override readonly kind = Kind.Shape;

  /** Whether it is a circle. */
  get round(): boolean { return this.number(Num.radius) > 0 && this.int(Int.count) === 0; }

  /** Its corners in order, and how far it reaches around them. A circle has no corners, and a capsule has the two ends of its line. */
  get form(): { radius: number; corners: Point[] } {
    return { radius: this.number(Num.radius), corners: this.removed ? [] : this.world.core.outlineOf(this.id) };
  }

  setCircle(radius: number): void {
    if (!(radius > 0)) throw new Error(`The circle "${this.name}" needs a radius above 0`);
    if (this.removed) return;
    this.world.core.setOutline(this.id, []);
    this.setNumber(Num.radius, radius);
  }

  /** A line with round ends, as wide and high as this. The longer way is the way it points. */
  setCapsule(width: number, height: number): void {
    if (!(width > 0 && height > 0)) throw new Error(`The capsule "${this.name}" needs a width and a height above 0`);
    if (this.removed) return;
    const radius = Math.min(width, height) / 2;
    if (width === height) return this.setCircle(radius);
    const x = width / 2 - radius, y = height / 2 - radius;
    this.world.core.setOutline(this.id, [-x, -y, x, y]);
    this.setNumber(Num.radius, radius);
  }

  /** The corners in order. The last one connects back to the first. */
  setOutline(corners: readonly Point[]): void {
    if (corners.length < 3) throw new Error(`The outline "${this.name}" needs at least three corners`);
    if (this.removed) return;
    this.setNumber(Num.radius, 0);
    this.world.core.setOutline(this.id, corners.flatMap(({ x, y }) => [x, y]));
  }
}

/** Something that blocks characters. Its shapes are its children. */
export class Solid extends Node {
  static override readonly kind = Kind.Solid;

  constructor(parent: AnyNode | World, name: string) {
    super(parent, name);
    this.layer = "walls";
  }

  /** Whether it blocks right now. */
  get active(): boolean { return this.flag(Flag.active); }
  set active(value) { this.setFlag(Flag.active, value); }
  /** The layer it is in. Only characters that are blocked by this layer stop at it. */
  set layer(name: string) { this.setInt(Int.layer, this.world.layers([name])); }
}

/**
 * How looking for a way went. `path` has the places to go to in a straight line, one after the other, without the one to start from.
 * Without a way, `why` says what is wrong, and `nearest` is the place nearest to the goal that can be reached:
 * `stuck` when the character already stands in something solid, `occupied` when it can't stand at the goal, `closed` when nothing leads there,
 * and `too large` when the goal is too far for someone so small, or when only the part around them could be looked through and there is no way in it.
 */
export type Way = { found: true; path: Point[] } | { found: false; why: "stuck" | "occupied" | "closed" | "too large"; nearest: Point };
const reasons = { [Found.stuck]: "stuck", [Found.occupied]: "occupied", [Found.closed]: "closed", [Found.large]: "too large" } as const;

/** Someone who moves and is stopped by solids. Its round shape is what touches them. */
export class Character extends Node {
  static override readonly kind = Kind.Character;

  constructor(parent: AnyNode | World, name: string) {
    super(parent, name);
    this.layer = "people";
    this.blockedBy = ["walls"];
  }

  /** The layer it is in, or several. Only areas that notice one of them see it. */
  set layer(names: string | readonly string[]) { this.setInt(Int.layer, this.world.layers([names].flat())); }
  /** The layers with solids that stop it. */
  set blockedBy(names: readonly string[]) { this.setInt(Int.mask, this.world.layers(names)); }

  /** Moves by a distance in the world, and slides along what is in the way. Returns how far it came. */
  move(x: number, y: number): Point {
    if (this.removed) return { x: 0, y: 0 };
    const size = this.parent?.worldScale ?? 1;
    const from = { x: this.x, y: this.y };
    this.world.core.move(this.id, x, y);
    return turned({ x: (this.x - from.x) * size, y: (this.y - from.y) * size }, this.parent?.worldTurn ?? 0);
  }

  /**
   * Looks for a way to a place in the world, around the solids that stop it and as wide as it is. With `near` it's enough to come that close, such as to a chest that is solid itself.
   * It doesn't walk, and it doesn't know about areas or other characters.
   */
  findWay({ x, y }: Point, near = 0, { avoid = [] as readonly Area[] } = {}): Way {
    if (![x, y, near].every(Number.isFinite) || near < 0) throw new Error(`"${this.name}" can't look for a way to x ${x}, y ${y}, near ${near}`);
    if (this.removed) return { found: false, why: "stuck", nearest: this.worldPosition };
    const { found, corners } = this.world.core.findWay(this.id, x, y, near, avoid.filter((area) => !area.removed).map((area) => area.id));
    const path = Array.from({ length: corners.length / 2 }, (_, i) => ({ x: corners[i * 2]!, y: corners[i * 2 + 1]! }));
    return found === Found.way ? { found: true, path } : { found: false, why: reasons[found as keyof typeof reasons], nearest: path[0] ?? this.worldPosition };
  }
}

/**
 * A place that notices who comes in and goes out. Its shapes are its children. It notices characters by their feet (`enter`, `leave`, `visitors`), and other areas
 * by their shapes (`areaEnter`, `areaLeave`, `areas`), but never the character that it belongs to.
 *
 * It looks once in every update, after the scripts, and then says what changed. First it says who left and then who came in, so a script that remembers "the one I am at" ends with
 * the right one. Someone who is removed also counts as leaving, and when the area is switched off or removed, everyone in it leaves.
 */
export class Area extends Node<{ enter: Character; leave: Character; areaEnter: Area; areaLeave: Area }> {
  static override readonly kind = Kind.Area;
  /** Who is in it now. */
  readonly visitors: ReadonlySet<Character> = new Set();
  /** The areas that overlap it now. */
  readonly areas: ReadonlySet<Area> = new Set();
  /** For the world: who was in it from the start. */
  readonly fromStart = new Set<Character | Area>();

  constructor(parent: AnyNode | World, name: string) {
    super(parent, name);
    this.notices = ["people"];
  }

  /** Whether it notices anything right now. Others can still notice it. */
  get active(): boolean { return this.flag(Flag.active); }
  set active(value) {
    if (value && !this.active) this.since = this.world.round;
    this.setFlag(Flag.active, value);
  }
  /** The layers with characters and areas that it notices. */
  set notices(names: readonly string[]) { this.setInt(Int.mask, this.world.layers(names)); }
  /** The layer it is in, or several. Without one, which is how it starts, no other area notices it. */
  set layer(names: string | readonly string[]) { this.setInt(Int.layer, this.world.layers([names].flat())); }

  /** The character that this area belongs to, such as the one whose reach it is. */
  get owner(): Character | undefined {
    let node: AnyNode | undefined = this.parent;
    while (node && !(node instanceof Character)) node = node.parent;
    return node;
  }

  /** Whether someone who is in it came in from outside. It is false for who was there from the start: when the room began, when one of them was made, or when the area was switched on. */
  walkedIn(who: Character | Area): boolean {
    return (who instanceof Area ? this.areas.has(who) : this.visitors.has(who)) && !this.fromStart.has(who);
  }

  /** Says that everyone in it left, while its listeners are still there. */
  override remove(): void {
    if (!this.removed && this !== (this.world.root as AnyNode)) this.world.empty(this);
    super.remove();
  }

  /** Whether a place in the world is in it, also while it isn't active. */
  contains({ x, y }: Point): boolean {
    return !this.removed && this.world.core.contains(this.id, x, y);
  }
}

/** The edges of a part of the world. */
export interface Limits { left: number; top: number; right: number; bottom: number }

/** What the screen shows: this place in the middle, enlarged by `zoom`. It can follow the player instead. */
export class Camera extends Node {
  static override readonly kind = Kind.Camera;
  zoom = 1;
  /** Follows whoever the player walks with. */
  follow = false;
  /** Follows this node instead, such as the one whose turn it is. */
  target: AnyNode | undefined;
  /** In this part of the screen, around its middle, whoever it follows can move without it: 0.6 is the middle 60%. When they leave it, the camera brings them back to the middle. 0 is none. */
  free = 0;
  /** How quickly it follows: 5 is calm, 20 is quick. With 0 it is always exactly there. */
  smooth = 0;
  /** It shows nothing beyond these. A room that is smaller than the screen stays in the middle. */
  limits: Limits | undefined;
  /** Moves only the picture, such as when the ground shakes. */
  shift: Point = { x: 0, y: 0 };
  private middle: Point | undefined;
  /** On the way to someone who left the free part. */
  private going = false;

  /** The place that is in the middle of the screen now. */
  get center(): Point {
    const { x, y } = this.middle ?? this.worldPosition;
    return { x: x + this.shift.x, y: y + this.shift.y };
  }

  /** Goes to where it should be. The world calls this after every update. */
  look(dt: number, player: Point | undefined, screen: { width: number; height: number }): void {
    const target = this.target && !this.target.removed ? this.target.worldPosition : this.follow ? player : undefined;
    const to = target ?? this.worldPosition, { limits, zoom, middle, free } = this;
    if (limits) {
      to.x = stay(to.x, limits.left, limits.right, screen.width / zoom);
      to.y = stay(to.y, limits.top, limits.bottom, screen.height / zoom);
    }
    if (target && middle && free > 0) {
      // Measured to where it can go, so that it rests at the edge of the room.
      const across = Math.abs(to.x - middle.x) * zoom, down = Math.abs(to.y - middle.y) * zoom;
      if (across > (screen.width * free) / 2 || down > (screen.height * free) / 2) this.going = true;
      else if (across < 0.5 && down < 0.5) this.going = false;
      if (!this.going) return;
    }
    // The part of the way that is left after some time is the same at any number of updates.
    const left = target && middle && this.smooth > 0 ? Math.exp(-this.smooth * dt) : 0;
    this.middle = middle ? { x: to.x + (middle.x - to.x) * left, y: to.y + (middle.y - to.y) * left } : to;
  }
}

function stay(at: number, from: number, to: number, size: number): number {
  return to - from <= size ? (from + to) / 2 : Math.min(to - size / 2, Math.max(from + size / 2, at));
}

/** Far away things behind a room, or near ones in front of it, that move less or more than the room when the camera does. It only changes where its pictures are drawn. */
export class Backdrop extends Node {
  static override readonly kind = Kind.Backdrop;

  /** How much it moves on the screen: 1 is like the room, 0.5 is half as much and looks further away, 0 always stays, and 2 looks nearer. */
  get paceX(): number { return this.number(Num.paceX); }
  set paceX(value) { this.setNumber(Num.paceX, value); }
  get paceY(): number { return this.number(Num.paceY); }
  set paceY(value) { this.setNumber(Num.paceY, value); }
  /** After how much it begins again, so that it never ends, such as clouds. 0 is not at all. */
  get repeatX(): number { return this.number(Num.repeatX); }
  set repeatX(value) { this.setRepeat(Num.repeatX, value); }
  get repeatY(): number { return this.number(Num.repeatY); }
  set repeatY(value) { this.setRepeat(Num.repeatY, value); }

  private setRepeat(column: Num, value: number): void {
    if (value < 0) throw new Error(`"${this.name}" can't repeat after ${value}`);
    this.setNumber(column, value);
  }
}

/** A sound that goes on while the room is there, such as wind, a brook, or the music of the room. */
export class Sound extends Node {
  static override readonly kind = Kind.Sound;
  /** Which one, by its name in the project. */
  sound = "";
  /** 1 is as loud as the project says. */
  volume = 1;
  /** How far away it can be heard. It is loudest where the node is. With 0 it is the same everywhere. */
  reach = 0;
  playing = true;
  /** It is the music of this room. It goes on in the next room, until that has other music. */
  music = false;
}

export function turned({ x, y }: Point, degrees: number): Point {
  if (degrees === 0) return { x, y };
  const angle = (degrees * Math.PI) / 180, across = Math.cos(angle), down = Math.sin(angle);
  return { x: x * across - y * down, y: x * down + y * across };
}

