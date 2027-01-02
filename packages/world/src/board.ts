// A board of squares, and two small drawings that go with it and with other things: an arrow and a dial. What may move where, and whose turn it is, belongs to the game.
import { directionOf, type Direction, type Point } from "@lasse-engine/core";
import { Kind } from "@lasse-engine/wasm";
import { between, placesFrom, squaresIn, wayTo, type Ground, type Pose, type Size, type Spot, type Square, type StepsFrom } from "./board-ways";
import { Drawn, type Piece } from "./interface";
import { Character, turned, type AnyNode } from "./nodes";
import type { Wait } from "./stories";
import type { Curve, TweenOptions } from "./tweens";

export type { Pose, Size, Spot, Square, Step, StepsFrom } from "./board-ways";

/** What a square is like. Each kind has a sign of its own in `squares`, and "." is an empty one. */
export interface SquareKind {
  name?: string;
  /** Nobody can go there. */
  blocks?: boolean;
  /** Nobody can see past it. */
  hides?: boolean;
  /** What a step onto it costs. Default 1. */
  cost?: number;
  /** The color of such a square. */
  fill?: string;
}
export interface WayOptions {
  /** Instead of what the kinds say. `usual` is that: 1, the cost of its kind, or Infinity where nobody can go. */
  cost?: (square: Square, usual: number) => number;
  /** Who isn't in the way: true for a thing to stand on, and "pass" for one to walk through but not to stay with. Without it, everything that is on the board is in the way. */
  through?: (thing: AnyNode) => boolean | "pass";
  /** Which steps it can take from a place, for something that turns, jumps, or walks in other ways than up, down, left and right. The squares have to be free, which the board looks after. */
  steps?: StepsFrom;
  /** Which way it looks now, if `steps` asks for that. */
  facing?: string;
}

/** What the squares of a mark look like. */
export interface MarkLook {
  /** The color of the squares. Where several marks are on one square, their colors mix. */
  fill?: string;
  /** The color of a line inside each square. Several lines on one square are inside each other, so that all can be seen. */
  edge?: string;
  /** Draws that line around the squares together, and not around each one. Default false. */
  around?: boolean;
  /** A word or two at the bottom of each square. */
  text?: string;
  /** The color of the text. Default white. */
  color?: string;
  /** The name of an image, in the middle of each square. */
  picture?: string;
}
export interface BoardWalkOptions {
  /** How long a step takes. Default 0.2. */
  seconds?: number;
  /** Default `even`, so that the steps go over into each other. */
  curve?: Curve;
  /** Ahead of each step. It stands still until what this gives is over, such as someone's answer to it. With `false` it goes no further. */
  before?(from: Spot, to: Spot): Wait | false | void;
  /** On each square that it comes to, the last one too, in the same way. */
  after?(at: Spot): Wait | false | void;
  /** Calls when it is over, and says whether it got to the end. Not when it is cancelled. */
  then?(arrived: boolean): void;
}
/** A script that shows how its node goes over a board. `Walk` is one. */
export interface Stepper {
  /** It sets off in a direction, or goes on in another one. Undefined when it stands still again. */
  goes(toward: Direction | undefined): void;
}
const isStepper = (script: object): script is Stepper => typeof (script as Partial<Stepper>).goes === "function";
interface Mark { squares: Square[]; look: MarkLook }

/** From one line inside a square to the next one, and how wide a line is. */
const EDGE = 3, LINE = 2, CLEAR = "#00000000";
const same = (a: Square | undefined, b: Square | undefined) => a?.[0] === b?.[0] && a?.[1] === b?.[1];
const copy = ([column, row]: Square): Square => [column, row];
const ARROWS: Record<string, Square> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/**
 * A board of squares. Nodes are put on a square and move to others, marks color squares, and `choices` says which ones can be chosen now. `choose` tells of one that was
 * chosen, in any way: a tap, a click, the keys, or a program. The middle of the board is where the node is.
 */
export class Grid extends Drawn<{ choose: Square; tap: Square; point: Square | undefined }> {
  static override readonly kind = Kind.Grid;
  private wide = 8;
  private high = 8;
  private unit = 48;
  /** How high a square is drawn for its width. Less than 1 is a board seen at a slant from in front. */
  private slant = 1;
  /** How wide and high the drawing of a square is, on a board of diamonds. */
  private diamond: Size | undefined;
  /** For a board whose corners are given: how places on it, where the whole is 1 by 1, go to the picture and back. */
  private tilted: { corners: readonly Point[]; there: Lens; back: Lens } | undefined;
  /** The signs of all squares, for a board that isn't simply full. */
  private ground: string[][] | undefined;
  private sorts: Readonly<Record<string, SquareKind>> = {};
  private paints = { line: "#ffffff40", back: "#1c2436" };
  private readonly stand = new Map<AnyNode, { square: Square; size: Size }>();
  /** Ends the walks that are going on, as not arrived. */
  private readonly walks = new Map<AnyNode, () => void>();
  /** Who stands on it without being inside it, and where they came from. */
  private readonly guests = new Map<AnyNode, Point>();
  private readonly slides = new Map<AnyNode, () => void>();
  private readonly marked = new Map<string, Mark>();
  private can: Square[] = [];
  private cursor: Square | undefined;
  private under: Square | undefined;
  private deaf: (() => void) | undefined;

  get columns(): number { return this.wide; }
  set columns(value) { this.wide = this.count(value, "columns"); this.ground = undefined; this.fit(); }
  get rows(): number { return this.high; }
  set rows(value) { this.high = this.count(value, "rows"); this.ground = undefined; this.fit(); }
  /** How wide and high a square is. On a board of diamonds it is how wide one is drawn. */
  get side(): number { return this.cell[0]; }
  set side(value) {
    this.unit = this.size(value, "side");
    this.slant = 1;
    if (this.diamond) this.diamond = [value, value / 2];
    this.fit();
  }
  /** `diamond` draws the board as if seen from a corner: columns go down to the right, and rows down to the left. The rules are the same. */
  get form(): "square" | "diamond" { return this.diamond ? "diamond" : "square"; }
  set form(value) {
    if (value !== "square" && value !== "diamond") throw new Error(`the form of "${this.name}" can be "square" or "diamond", not "${String(value)}"`);
    if (value !== this.form) this.diamond = value === "diamond" ? [this.unit, this.unit / 2] : undefined;
    this.fit();
  }
  /**
   * Where the four corners of the board are in the picture, measured from the node, for a room with depth: the corner of the first square, then on along its row, and around. The squares get narrower and shorter as they should.
   * It takes the place of `side` and `form`. Undefined is a board without it.
   */
  get corners(): readonly Point[] | undefined { return this.tilted?.corners; }
  set corners(value) {
    if (value) {
      const turn = value.map((at, i) => { const next = value[(i + 1) % 4]!, after = value[(i + 2) % 4]!; return (next.x - at.x) * (after.y - next.y) - (next.y - at.y) * (after.x - next.x); });
      if (value.length !== 4 || !(turn.every((one) => one > 1e-6) || turn.every((one) => one < -1e-6))) throw new Error(`"${this.name}" needs four corners in order around it, with none of them pointing inward`);
      const there = lensTo(value);
      this.tilted = { corners: value.map(({ x, y }) => ({ x, y })), there, back: backOf(there) };
    } else this.tilted = undefined;
    this.changed(undefined);
    this.fit();
  }
  /** How wide and high a square is drawn. One that is less high than wide lies as flat as the ground in a picture that is seen from in front and above. */
  get cell(): Size { return this.diamond ?? [this.unit, this.unit * this.slant]; }
  set cell([width, height]) {
    this.size(width, "width of a cell");
    this.size(height, "height of a cell");
    if (this.diamond) this.diamond = [width, height];
    else [this.unit, this.slant] = [width, height / width];
    this.fit();
  }

  /** The kinds of squares, by their signs. */
  get kinds(): Readonly<Record<string, SquareKind>> { return this.sorts; }
  set kinds(value) {
    for (const [sign, { cost = 1, fill }] of Object.entries(value)) {
      if ([...sign].length !== 1 || sign === " ") throw new Error(`a kind of square has one sign, and not "${sign}"`);
      if (!(cost >= 0)) throw new Error(`a square "${sign}" can't cost ${cost}`);
      if (fill !== undefined) this.paint(fill, `fill of the squares "${sign}"`);
    }
    for (const sign of new Set(this.ground?.flat())) if (sign !== " " && sign !== "." && !value[sign]) throw new Error(`"${this.name}" has squares "${sign}", so it needs that kind`);
    this.sorts = this.changed({ ...value });
  }
  /** The board as text, one line for each row: "." is an empty square, a space is none, and the other signs are in `kinds`. */
  get squares(): string[] { return this.ground?.map((row) => row.join("")) ?? Array.from({ length: this.high }, () => ".".repeat(this.wide)); }
  set squares(rows) {
    const ground = rows.map((row) => [...row]), wide = this.count(Math.max(0, ...ground.map((row) => row.length)), "columns"), high = this.count(rows.length, "rows");
    for (const row of ground) {
      for (const sign of row) this.known(sign);
      while (row.length < wide) row.push(" ");
    }
    Object.assign(this, { wide, high, ground });
    this.fit();
  }
  /** What kind of square it is. An empty one has nothing in it. */
  kindAt(square: Square): SquareKind & { sign: string } {
    const [column, row] = this.check(square), sign = this.ground?.[row]![column] ?? ".";
    return { ...this.sorts[sign], sign };
  }
  /** Makes it a square of another kind, such as a wall that appears. What stands there stays. */
  setKind(square: Square, sign: string): void {
    const [column, row] = this.check(square);
    if (sign === " ") throw new Error("a square can't be taken away like this. Use `squares`");
    this.known(sign);
    this.ground ??= this.squares.map((line) => [...line]);
    this.ground[row]![column] = sign;
    this.changed(undefined);
  }
  private known(sign: string): void {
    if (sign !== " " && sign !== "." && !this.sorts[sign]) throw new Error(`"${this.name}" has no kind of square "${sign}". There is ${[".", ...Object.keys(this.sorts)].map((one) => `"${one}"`).join(", ")}`);
  }
  /** The color of the lines. */
  get color(): string { return this.paints.line; }
  set color(value) { this.paints.line = this.paint(value); }
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }

  // ---- Squares and places ----

  /** Whether the board has this square. */
  has([column, row]: Square): boolean {
    return Number.isInteger(column) && Number.isInteger(row) && column >= 0 && row >= 0 && column < this.wide && row < this.high && this.ground?.[row]![column] !== " ";
  }
  /** The middle of a square, measured from the middle of the board, as the nodes on it are. */
  placeOf(square: Square): Point {
    this.check(square);
    return this.middleOf(square, [1, 1]);
  }
  private middleOf([column, row]: Square, [columns, rows]: Size): Point {
    const right = column + (columns - this.wide) / 2, down = row + (rows - this.high) / 2, { unit, diamond, tilted } = this;
    if (tilted) return through(tilted.there, right / this.wide + 0.5, down / this.high + 0.5);
    return diamond ? { x: ((right - down) * diamond[0]) / 2, y: ((right + down) * diamond[1]) / 2 } : { x: right * unit, y: down * unit * this.slant };
  }
  /** The square at a place, measured from the middle of the board. Undefined beside the board. */
  squareAt({ x, y }: Point): Square | undefined {
    const { unit, diamond, tilted } = this, flat = tilted && through(tilted.back, x, y);
    const [right, down] = flat ? [(flat.x - 0.5) * this.wide, (flat.y - 0.5) * this.high] : diamond ? [y / diamond[1] + x / diamond[0], y / diamond[1] - x / diamond[0]] : [x / unit, y / unit / this.slant];
    const square: Square = [Math.floor(right + this.wide / 2), Math.floor(down + this.high / 2)];
    return this.has(square) ? square : undefined;
  }

  // ---- What is on them ----

  /** Puts a node on a square at once. It becomes a child of the board if it isn't one. With `size` it covers more squares, and this one is the upper left of them. It keeps its size until it gets another. */
  put(node: AnyNode, square: Square, { size }: { size?: Size } = {}): void {
    this.walks.get(node)?.();
    // It takes over from a move that is still going on, and is there already.
    this.glide(node, square, { seconds: 0, ...(size && { size }) })();
    Object.assign(node, this.goalOf(node));
    this.step(node, undefined);
  }

  /**
   * Takes someone from the room onto the board, such as for a fight: it glides to the square, and from then on `move`, `walk`, `reach` and everything else work with it as with a piece of the board.
   * It stays the same node, where it is in the room, so it keeps its scripts and its size, and furniture is still in front of it or behind it. The player's keys don't move it meanwhile.
   */
  take(node: AnyNode, square: Square, options: TweenOptions & { seconds?: number; size?: Size } = {}): void {
    this.check(square);
    if (node.removed) throw new Error(`"${node.name}" was removed, so it can't come onto "${this.name}"`);
    if (node.parent !== this && !this.guests.has(node)) {
      this.world.standsOn.get(node)?.leave(node);
      this.guests.set(node, node.worldPosition);
      // Whatever way they were on is over.
      this.step(node, undefined);
    }
    this.move(node, square, options);
  }
  /** Lets someone go who was taken: they stand where they are now, and can walk in the room again. If there is no way back from there, such as behind a wall, they are put where they came from. */
  leave(node: AnyNode): void {
    const from = this.guests.get(node);
    if (!from) return;
    this.walks.get(node)?.();
    this.drop(node);
    this.step(node, undefined);
    if (node instanceof Character && !node.removed && !node.findWay(from, 1).found) node.worldPosition = from;
  }
  private drop(node: AnyNode): void {
    this.slides.get(node)?.();
    this.slides.delete(node);
    this.guests.delete(node);
    this.stand.delete(node);
    if (this.world.standsOn.get(node) === this) this.world.standsOn.delete(node);
  }
  private step(node: AnyNode, toward: Direction | undefined): void {
    if (!node.removed) for (const script of node.scripts) if (isStepper(script)) script.goes(toward);
  }

  /** Lets a node glide to a square. It counts as being there from now on, so rules never have to wait for the picture. `then` calls when it has arrived. */
  move(node: AnyNode, square: Square, options: TweenOptions & { seconds?: number; size?: Size } = {}): void {
    this.walks.get(node)?.();
    const { then } = options;
    this.glide(node, square, { ...options, then: (arrived, replaced) => {
      if (arrived) this.step(node, undefined);
      then?.(arrived, replaced);
    } });
  }

  /**
   * Walks along a way that `way` gave, step by step. In `before` and `after` the game can let it wait, or end it. It also ends when it is moved or removed by something else.
   * Gives a function that cancels it: then it stops on the square it is going to. In a story it is `yield (then) => board.walk(node, way, { then })`.
   */
  walk(node: AnyNode, way: readonly Spot[], { seconds = 0.2, curve = "even", before, after, then }: BoardWalkOptions = {}): () => void {
    this.walks.get(node)?.();
    let at: Spot = { ...this.standOf(node), cost: 0 }, over = false, cancel: (() => void) | undefined;
    const end = (arrived: boolean | undefined) => {
      if (over) return;
      over = true;
      cancel?.();
      if (this.walks.get(node) === broken) this.walks.delete(node);
      // Someone who is cancelled still comes to the next square.
      if (arrived !== undefined) this.step(node, undefined);
      if (arrived !== undefined) then?.(arrived);
    };
    const broken = () => end(false);
    this.walks.set(node, broken);
    /** Goes on when the game has done what it wants to do here. */
    const ask = (wanted: Wait | false | void, go: () => void) => {
      if (over) return;
      if (wanted === false) return end(false);
      if (wanted === undefined) return go();
      let inside = true;
      this.step(node, undefined);
      const stop = this.world.stories.wait(wanted, () => {
        cancel = undefined;
        if (!over) go();
        inside = false;
      });
      if (inside && !over) cancel = stop;
    };
    const step = (i: number) => {
      const to = way[i];
      if (!to) return end(true);
      ask(before?.(at, to), () => {
        this.glide(node, to.square, { seconds, curve, size: to.size, then: (arrived) => {
          if (over) return arrived ? this.step(node, undefined) : undefined;
          if (!arrived) return end(false);
          at = to;
          ask(after?.(to), () => step(i + 1));
        } });
      });
    };
    try {
      step(0);
    } catch (error) {
      end(undefined);
      throw error;
    }
    return () => end(undefined);
  }
  /** For the world: a node is gone. */
  lost(node: AnyNode): void {
    this.walks.get(node)?.();
    if (this.stand.has(node)) this.drop(node);
  }

  private glide(node: AnyNode, square: Square, { seconds = 0.2, size = this.stand.get(node)?.size ?? [1, 1], ...more }: TweenOptions & { seconds?: number; size?: Size }): () => void {
    for (const one of size) if (!Number.isInteger(one) || one < 1) throw new Error(`"${node.name}" can't cover ${size.join(" by ")} squares`);
    for (const one of squaresIn(square, size)) this.check(one);
    if (node.parent !== this && !this.guests.has(node)) {
      const { worldPosition } = node;
      this.add(node);
      node.worldPosition = worldPosition;
    }
    this.stand.set(node, { square: copy(square), size: copy(size) });
    this.world.standsOn.set(node, this);
    const goal = this.goalOf(node), toward = directionOf({ x: goal.x - node.x, y: goal.y - node.y });
    if (toward && seconds > 0) this.step(node, toward);
    const stop = this.world.tweens.add(node, node, goal, seconds, more);
    this.slides.set(node, stop);
    return stop;
  }
  /** Where it has to be for its square, in what it is in. */
  private goalOf(node: AnyNode): Point {
    const { square, size } = this.stand.get(node)!, at = this.middleOf(square, size), { parent } = node;
    if (parent === this) return at;
    const goal = this.inWorld(at), room = parent?.worldPosition ?? { x: 0, y: 0 }, scale = parent?.worldScale ?? 1;
    return turned({ x: (goal.x - room.x) / scale, y: (goal.y - room.y) / scale }, -(parent?.worldTurn ?? 0));
  }
  /** How it stands, if it is on this board. */
  private at(node: AnyNode): { square: Square; size: Size } | undefined { return node.parent === this || this.guests.has(node) ? this.stand.get(node) : undefined; }

  /** The square that a node was put on or moves to. Of a large one it is the upper left. */
  squareOf(node: AnyNode): Square | undefined { return this.at(node)?.square; }
  /** Every square that a node covers. */
  squaresOf(node: AnyNode): Square[] {
    const at = this.at(node);
    return at ? squaresIn(at.square, at.size) : [];
  }
  /** Everything that is on a square. */
  nodesOn(square: Square): AnyNode[] { return this.things.filter(({ node }) => this.squaresOf(node).some((one) => same(one, square))).map(({ node }) => node); }
  /** Every node that is on a square. `size` is only there when it covers more than one. */
  get things(): { node: AnyNode; square: Square; size?: Size }[] {
    return [...this.children, ...this.guests.keys()].flatMap((node) => {
      const at = this.stand.get(node);
      return at ? [{ node, square: at.square, ...(at.size[0] * at.size[1] > 1 && { size: at.size }) }] : [];
    });
  }

  // ---- Ways, distances and sight. They only answer, and change nothing ----

  /** Everywhere that a node can get to for at most so much, cheapest first. Each place has its cost, and the size that the node has there. */
  reach(node: AnyNode, most: number, { steps, facing, ...options }: WayOptions = {}): Spot[] { return placesFrom(this.walkable(node, options), { ...this.standOf(node), ...(facing !== undefined && { facing }) }, most, steps); }
  /** The cheapest way to a square, or to one of the places that `reach` gives, step by step, without the one where it is. Undefined when there is none. */
  way(node: AnyNode, to: Square | (Partial<Pose> & { square: Square }), { steps, facing, ...options }: WayOptions = {}): Spot[] | undefined {
    const goal = "square" in to ? to : { square: to };
    this.check(goal.square);
    return wayTo(this.walkable(node, options), { ...this.standOf(node), ...(facing !== undefined && { facing }) }, goal, steps);
  }
  /**
   * The nearest place for something in the room, such as for someone who joins a fight, measured in the world to the middle of the squares it covers. Those have to be free of blocks and of everyone else.
   * `free` can ask for more of each square. With `size` it is the upper left of them. Undefined when there is none.
   */
  nearest({ x, y }: Point, { size = [1, 1], free }: { size?: Size; free?: (square: Square) => boolean } = {}): Square | undefined {
    const taken = new Set(this.things.flatMap(({ node }) => this.squaresOf(node)).map((square) => square.join()));
    let best: Square | undefined, least = Infinity;
    for (let row = 0; row < this.high; row++) for (let column = 0; column < this.wide; column++) {
      const square: Square = [column, row], covered = squaresIn(square, size);
      if (!covered.every((one) => this.has(one) && !this.kindAt(one).blocks && !taken.has(one.join()) && (!free || free(copy(one))))) continue;
      const at = this.inWorld(this.middleOf(square, size)), far = Math.hypot(at.x - x, at.y - y);
      // Of two that are as near, the first one counts, also when the last digits differ.
      if (far < least - 1e-6) [best, least] = [square, far];
    }
    return best;
  }
  private inWorld({ x, y }: Point): Point {
    const mine = this.worldPosition, out = turned({ x: x * this.worldScale, y: y * this.worldScale }, this.worldTurn);
    return { x: mine.x + out.x, y: mine.y + out.y };
  }
  /** How many steps are between two things or squares, as if nothing was in the way. Of large ones it is from the nearest squares. With `firstDiagonalFree` all eight squares around one are at distance 1. */
  distance(a: AnyNode | Square, b: AnyNode | Square, { firstDiagonalFree = false } = {}): number {
    const from = this.covered(a), to = this.covered(b);
    return Math.min(...from.flatMap(([x, y]) => to.map(([column, row]) => {
      const across = Math.abs(column - x), down = Math.abs(row - y);
      return across + down - (firstDiagonalFree && across > 0 && down > 0 ? 1 : 0);
    })));
  }
  /** Whether a straight line from one to the other is free. Only squares between them that hide can be in the way, and squares that the board doesn't have aren't. It is the same in both directions. */
  sees(a: AnyNode | Square, b: AnyNode | Square): boolean {
    const clear = (square: Square) => !this.has(square) || !this.kindAt(square).hides, to = this.covered(b);
    return this.covered(a).some((from) => to.some((one) => between(from, one).every(clear)));
  }
  /** Each thing that is on one of these squares, with those that it covers. */
  hits(squares: readonly Square[]): { node: AnyNode; squares: Square[] }[] {
    const all = new Set(squares.map((square) => square.join()));
    return this.things.flatMap(({ node }) => { const hit = this.squaresOf(node).filter((square) => all.has(square.join())); return hit.length > 0 ? [{ node, squares: hit }] : []; });
  }
  /** The squares of an area. Those that the board doesn't have are left out. */
  plus([column, row]: Square, long = 1): Square[] {
    return this.there([[column, row], ...Object.values(ARROWS).flatMap(([right, down]) => Array.from({ length: long }, (_, i): Square => [column + right * (i + 1), row + down * (i + 1)]))]);
  }
  /** From the square beside this one on, in a direction such as [1, 0]. */
  line([column, row]: Square, [right, down]: Square, long: number): Square[] { return this.there(Array.from({ length: long }, (_, i): Square => [column + right * (i + 1), row + down * (i + 1)])); }
  /** From its upper left square. */
  block(square: Square, size: Size): Square[] { return this.there(squaresIn(square, size)); }

  private there(squares: Square[]): Square[] { return squares.filter((square) => this.has(square)); }
  private covered(what: AnyNode | Square): Square[] {
    if (!Array.isArray(what)) { this.standOf(what as AnyNode); return this.squaresOf(what as AnyNode); }
    return [this.check(what as unknown as Square)];
  }
  private standOf(node: AnyNode): { square: Square; size: Size } {
    const at = this.at(node);
    if (!at) throw new Error(`"${node.name}" isn't on a square of "${this.name}"`);
    return at;
  }
  /** The board as someone walks over it. */
  private walkable(walker: AnyNode, { cost, through }: Pick<WayOptions, "cost" | "through">): Ground {
    const taken = new Map<string, "pass" | "yes">();
    for (const { node } of this.things) {
      const free = node === walker || (through?.(node) ?? false);
      if (free !== true) for (const square of this.squaresOf(node)) if (taken.get(square.join()) !== "yes") taken.set(square.join(), free === "pass" ? "pass" : "yes");
    }
    return {
      columns: this.wide, rows: this.high,
      taken: (square) => taken.get(square.join()) ?? "no",
      cost: (square) => {
        if (!this.has(square)) return Infinity;
        const kind = this.kindAt(square), usual = kind.blocks ? Infinity : kind.cost ?? 1, own = cost ? cost(copy(square), usual) : usual;
        if (!(own >= 0)) throw new Error(`a step onto ${square.join()} can't cost ${own}`);
        return own;
      },
    };
  }

  // ---- Marks ----

  /** Marks squares. The same name again takes the place of what it marked before. */
  mark(name: string, squares: readonly Square[], look: MarkLook): void {
    for (const key of ["fill", "edge", "color"] as const) if (look[key] !== undefined) this.paint(look[key], `${key} of the mark "${name}"`);
    this.marked.set(name, { squares: [...new Map(squares.map((square) => [this.check(square).join(), copy(square)])).values()], look: { ...look } });
    this.changed(undefined);
  }
  /** Takes a mark away, or all of them. */
  unmark(name?: string): void {
    if (name === undefined) this.marked.clear();
    else this.marked.delete(name);
    this.changed(undefined);
  }
  /** The marks by their names, with their squares. */
  get marks(): { name: string; squares: readonly Square[]; text?: string }[] {
    return [...this.marked].map(([name, { squares, look: { text } }]) => ({ name, squares, ...(text !== undefined && { text }) }));
  }

  // ---- Choosing ----

  /** The squares that can be chosen now. It doesn't mark them. */
  get choices(): readonly Square[] { return this.can; }
  set choices(squares) { this.can = squares.map((square) => copy(this.check(square))); }
  canChoose(square: Square): boolean { return this.can.some((one) => same(one, square)); }

  /** Whether the arrow keys move a bright edge over the board, and `use` chooses the square in it. */
  get keys(): boolean { return this.deaf !== undefined; }
  set keys(value) {
    if (value === this.keys) return;
    this.deaf?.();
    this.deaf = value ? this.world.keys.on("press", (key) => this.press(key)) as () => void : undefined;
    if (!value) this.cursor = this.changed(undefined);
  }
  /** The square that the keys are on. */
  get chosen(): Square | undefined { return this.cursor; }
  set chosen(square) { this.cursor = this.changed(square && copy(this.check(square))); }
  /** The square that the mouse points at. On a touch screen there is none, so nothing important may depend on it. */
  get pointed(): Square | undefined { return this.under; }

  private press(key: string): void {
    if (this.removed || !this.visible) return;
    const step = ARROWS[key], { cursor } = this;
    if (key === "use" && cursor) return this.tapped(cursor);
    if (!step) return;
    let to: Square | undefined = this.can[0] ?? squaresIn([0, 0], [this.wide, this.high]).find((square) => this.has(square));
    // Over a hole to the next square in that direction.
    if (cursor) to = Array.from({ length: Math.max(this.wide, this.high) }, (_, i): Square => [cursor[0] + step[0] * (i + 1), cursor[1] + step[1] * (i + 1)]).find((square) => this.has(square));
    if (!to) return;
    this.chosen = to;
    this.emit("point", copy(to));
  }

  /** For the world: someone tapped a square. */
  tapped(square: Square): void { this.emit(this.canChoose(square) ? "choose" : "tap", copy(square)); }
  /** For the world: the mouse is on another square now, or on none. */
  pointAt(square: Square | undefined): void {
    this.under = square;
    this.emit("point", square && copy(square));
  }

  override remove(): void {
    for (const node of [...this.guests.keys()]) this.leave(node);
    this.keys = false;
    super.remove();
  }

  // ---- How it looks ----

  override get says(): string { return `grid ${this.wide} by ${this.high}${this.ground ? `, squares ${JSON.stringify(this.squares)}` : ""}${this.marked.size === 0 ? "" : `, marks ${JSON.stringify([...this.marked])}`}${this.cursor ? `, chosen ${this.cursor.join()}` : ""}`; }

  protected override make(): Piece[] {
    const { wide, high, diamond, tilted, slant, ground, paints: { line, back } } = this, side = this.flat, width = wide * side, height = high * side, [across, down] = this.cell;
    // Everything flat is worked out on squares. For a board of diamonds or one with corners it is laid down afterwards. Lines of diamonds stay as wide as they are, and those with depth get thinner far away.
    const lay = (x: number, y: number) => tilted ? Object.values(through(tilted.there, x / width + 0.5, y / height + 0.5)) : [((x - y) / side) * (across / 2), ((x + y) / side) * (down / 2)];
    const box = (x: number, y: number, width: number, height: number, color: string, edge?: string): Piece[] => {
      // Lines stay as thick as they are, also on a board that is seen at a slant.
      if (!diamond && !tilted) return [{ kind: "box", x, y: y * slant, width, height: height <= LINE ? height : height * slant, color, round: 0, ...(edge !== undefined && { edge }) }];
      const right = width / 2, low = height / 2, part = (left: number, top: number, right: number, low: number, color: string): Piece =>
        ({ kind: "shape", x: 0, y: 0, color, corners: [lay(x + left, y + top), lay(x + right, y + top), lay(x + right, y + low), lay(x + left, y + low)].flat() });
      return [
        ...(color === CLEAR ? [] : [part(-right, -low, right, low, color)]),
        ...(edge === undefined ? [] : [part(-right, -low, right, LINE - low, edge), part(-right, low - LINE, right, low, edge), part(-right, LINE - low, LINE - right, low - LINE, edge), part(right - LINE, LINE - low, right, low - LINE, edge)]),
      ];
    };
    const fills: Piece[] = [], edges: Piece[] = [], extras: Piece[] = [], font = this.world.project.talk?.font;
    const filled = new Map<string, number>(), edged = new Map<string, number>(), written = new Map<string, number>();
    const next = (counts: Map<string, number>, square: Square) => { const count = counts.get(square.join()) ?? 0; counts.set(square.join(), count + 1); return count; };
    for (const { squares, look: { fill, edge, around = false, text, color = "#ffffff", picture } } of this.marked.values()) {
      if (edge !== undefined && around) {
        // The line goes on from square to square, so it lies inside all lines that are already on one of them.
        const level = Math.max(0, ...squares.map((square) => edged.get(square.join()) ?? 0));
        for (const square of squares) edged.set(square.join(), level + 1);
        edges.push(...this.outline(squares, EDGE * level, (x, y, width, height) => box(x, y, width, height, edge)).flat());
      }
      for (const square of squares) {
        const { x, y } = this.flatOf(square), place = this.placeOf(square), [across, down] = this.sizeAt(square);
        // The second color covers half of the first one, the third a third of both: each has an equal part.
        if (fill !== undefined) fills.push(...box(x, y, side, side, seen(fill, 1 / (next(filled, square) + 1))));
        if (edge !== undefined && !around) {
          const inner = side - 2 * EDGE * next(edged, square) - 1;
          if (inner > 0) edges.push(...box(x, y, inner, inner, CLEAR, edge));
        }
        if (picture !== undefined) extras.push({ kind: "frame", ...place, width: Math.min(across, down) / 2, height: Math.min(across, down) / 2, image: picture, over: true });
        if (text !== undefined) {
          const size = down * 0.22, low = diamond || tilted ? down * 0.3 : down / 2; // a diamond is narrow at the bottom
          extras.push({ kind: "words", x: place.x, y: place.y + low - size * (0.8 + 1.15 * next(written, square)), text, size, color, align: "center", width: 0, ...(font !== undefined && { font }) });
        }
      }
    }
    const all = ground ? squaresIn([0, 0], [wide, high]).filter((square) => this.has(square)) : [];
    const lines = ground ? all.flatMap(([column, row]) => {
      const { x, y } = this.flatOf([column, row]);
      return [
        ...box(x - side / 2, y, 1, side, line), ...box(x, y - side / 2, side, 1, line),
        ...(this.has([column + 1, row]) ? [] : box(x + side / 2, y, 1, side, line)), ...(this.has([column, row + 1]) ? [] : box(x, y + side / 2, side, 1, line)),
      ];
    }) : [
      ...Array.from({ length: wide + 1 }, (_, i) => box((i - wide / 2) * side, 0, 1, height, line)).flat(), ...Array.from({ length: high + 1 }, (_, i) => box(0, (i - high / 2) * side, width, 1, line)).flat(),
    ];
    const cursor = this.cursor && this.flatOf(this.cursor);
    const floor = ground ? all.flatMap((square) => { const { x, y } = this.flatOf(square); return box(x, y, side, side, this.kindAt(square).fill ?? back); }) : box(0, 0, width, height, back);
    return [...floor, ...fills, ...lines, ...edges, ...extras, ...(cursor ? box(cursor.x, cursor.y, side, side, CLEAR, "#ffd166") : [])];
  }

  /** How far the opposite sides of a square are from each other. */
  private get flat(): number {
    const { tilted } = this;
    if (tilted) {
      const [a, b, c, d] = tilted.corners as [Point, Point, Point, Point];
      return Math.sqrt(Math.abs((c.x - a.x) * (d.y - b.y) - (d.x - b.x) * (c.y - a.y)) / 2 / (this.wide * this.high));
    }
    return this.diamond ? (this.diamond[0] * this.diamond[1]) / Math.hypot(...this.diamond) : this.unit;
  }
  /** How wide and high one square is drawn. Only on a board with corners they differ. */
  private sizeAt([column, row]: Square): Size {
    const { tilted } = this;
    if (!tilted) return this.cell;
    const all = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([right, down]) => through(tilted.there, (column + right!) / this.wide, (row + down!) / this.high)), xs = all.map(({ x }) => x), ys = all.map(({ y }) => y);
    return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  /** The middle of a square as if the board was seen from above. */
  private flatOf([column, row]: Square): Point { return { x: (column + 0.5 - this.wide / 2) * this.flat, y: (row + 0.5 - this.high / 2) * this.flat }; }

  /** The line around some squares together, so far inside their edge. */
  private outline(squares: readonly Square[], inside: number, box: (x: number, y: number, width: number, height: number) => Piece[]): Piece[][] {
    const all = new Set(squares.map((square) => square.join())), half = this.flat / 2;
    return squares.flatMap(([column, row]) => {
      const { x, y } = this.flatOf([column, row]), has = (right: number, down: number) => all.has(`${column + right},${row + down}`);
      return ([[0, -1], [0, 1], [-1, 0], [1, 0]] as const).filter(([right, down]) => !has(right, down)).map(([right, down]) => {
        // How far the line goes to each end: to the corner, on into the next square, or around the corner of an area that turns here.
        const reach = (side: 1 | -1) => {
          const [over, under] = down === 0 ? [0, side] : [side, 0];
          return !has(over, under) ? half - inside : has(over + right, under + down) ? half + inside + LINE : half;
        };
        const before = reach(-1), after = reach(1), long = before + after, middle = (after - before) / 2, aside = half - inside - LINE / 2;
        return down === 0 ? box(x + right * aside, y + middle, LINE, long) : box(x + middle, y + down * aside, long, LINE);
      });
    });
  }

  private check(square: Square): Square {
    if (!this.has(square)) throw new Error(`"${this.name}" has no square ${JSON.stringify(square)}. Its squares go from [0, 0] to [${this.wide - 1}, ${this.high - 1}], and grid.has(square) says whether there is one`);
    return square;
  }
  private count(value: number, what: string): number {
    if (!Number.isInteger(value) || value < 1 || value > 100) throw new Error(`"${this.name}" needs a whole number of ${what} from 1 to 100, not ${value}`);
    return this.changed(value);
  }
  /** The board has another form, so everything goes to where its square is now. What is on a square that is gone isn't on the board any more. */
  private fit(): void {
    const kept = (squares: Square[]) => squares.filter((square) => this.has(square));
    for (const [node, { square, size }] of this.stand) {
      if (this.squareOf(node) && squaresIn(square, size).every((one) => this.has(one))) this.put(node, square);
      else if (this.guests.has(node)) this.leave(node);
      else this.stand.delete(node);
    }
    for (const mark of this.marked.values()) mark.squares = kept(mark.squares);
    this.can = kept(this.can);
    if (this.cursor && !this.has(this.cursor)) this.cursor = undefined;
  }
}

/** Three rows of three numbers, which lay something flat into a picture with depth. */
type Lens = readonly number[];
function through([a, b, c, d, e, f, g, h, i]: Lens, x: number, y: number): Point {
  const far = g! * x + h! * y + i!;
  return { x: (a! * x + b! * y + c!) / far, y: (d! * x + e! * y + f!) / far };
}
/** Lays the square from 0, 0 to 1, 1 onto four corners. */
function lensTo([p, q, r, s]: readonly Point[]): Lens {
  const x = p!.x - q!.x + r!.x - s!.x, y = p!.y - q!.y + r!.y - s!.y, ax = q!.x - r!.x, ay = q!.y - r!.y, bx = s!.x - r!.x, by = s!.y - r!.y, all = ax * by - bx * ay;
  const g = (x * by - bx * y) / all, h = (ax * y - x * ay) / all;
  return [q!.x - p!.x + g * q!.x, s!.x - p!.x + h * s!.x, p!.x, q!.y - p!.y + g * q!.y, s!.y - p!.y + h * s!.y, p!.y, g, h, 1];
}
function backOf([a, b, c, d, e, f, g, h, i]: Lens): Lens {
  return [e! * i! - f! * h!, c! * h! - b! * i!, b! * f! - c! * e!, f! * g! - d! * i!, a! * i! - c! * g!, c! * d! - a! * f!, d! * h! - e! * g!, b! * g! - a! * h!, a! * e! - b! * d!];
}

/** A color of which only a part can be seen. */
function seen(color: string, part: number): string {
  if (part === 1) return color;
  const own = color.length === 9 ? parseInt(color.slice(7), 16) : 255;
  return color.slice(0, 7) + Math.round(own * part).toString(16).padStart(2, "0");
}

/** An arrow from one place to another, both measured from where the node is. */
export class Arrow extends Drawn {
  static override readonly kind = Kind.Arrow;
  private begin: Point = { x: 0, y: 0 };
  private end: Point = { x: 48, y: 0 };
  private thick = 4;
  private space = 0;
  private ink = "#ffffff";

  get from(): Point { return { ...this.begin }; }
  set from(value) { this.begin = this.place(value, "from"); }
  get to(): Point { return { ...this.end }; }
  set to(value) { this.end = this.place(value, "to"); }
  /** How thick its line is. The head is as large as fits to it. */
  get width(): number { return this.thick; }
  set width(value) { this.thick = this.size(value, "width"); }
  /** So much stays free at both ends, such as for the pictures that are there. */
  get gap(): number { return this.space; }
  set gap(value) { this.space = value === 0 ? this.changed(0) : this.size(value, "gap"); }
  get color(): string { return this.ink; }
  set color(value) { this.ink = this.paint(value); }

  override get says(): string { return `arrow from ${Math.round(this.begin.x)}, ${Math.round(this.begin.y)} to ${Math.round(this.end.x)}, ${Math.round(this.end.y)}`; }
  protected override make(): Piece[] {
    const { begin, end, thick, space } = this, dx = end.x - begin.x, dy = end.y - begin.y, whole = Math.hypot(dx, dy), long = whole - 2 * space;
    // Without room there is nothing to point with.
    if (long <= 0) return [];
    const head = Math.min(long, thick * 3.5), half = thick / 2, wing = head * 0.6, x = dx / whole, y = dy / whole;
    const at = (along: number, aside: number) => [begin.x + x * (space + along) - y * aside, begin.y + y * (space + along) + x * aside];
    return [{ kind: "shape", x: 0, y: 0, color: this.ink, corners: [at(0, -half), at(long - head, -half), at(long - head, -wing), at(long, 0), at(long - head, wing), at(long - head, half), at(0, half)].flat() }];
  }
  private place({ x, y }: Point, what: string): Point {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`"${this.name}" can't have ${x}, ${y} as its ${what}`);
    return this.changed({ x, y });
  }
}

/** A filled form with any number of corners, such as a beam of light or a patch of ground. */
export class Polygon extends Drawn {
  static override readonly kind = Kind.Polygon;
  private ends: readonly Point[] = [];
  private ink = "#ffffff";

  /** At least three, in order around the form, measured from the node. */
  get corners(): readonly Point[] { return this.ends; }
  set corners(value) {
    if (value.length < 3) throw new Error(`"${this.name}" needs at least three corners, not ${value.length}`);
    for (const { x, y } of value) if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`"${this.name}" can't have a corner at ${x}, ${y}`);
    this.ends = this.changed(value.map(({ x, y }) => ({ x, y })));
  }
  get color(): string { return this.ink; }
  set color(value) { this.ink = this.paint(value); }

  override get says(): string { return `form with ${this.ends.length} corners`; }
  protected override make(): Piece[] { return this.ends.length < 3 ? [] : [{ kind: "shape", x: 0, y: 0, color: this.ink, corners: this.ends.flatMap(({ x, y }) => [x, y]) }]; }
}

/** A ring in equal parts, of which some are filled, such as for how many turns something waits. It fills clockwise from the top. */
export class Dial extends Drawn {
  static override readonly kind = Kind.Dial;
  private all = 4;
  private full = 0;
  private wide = 24;
  private paints = { color: "#ffd166", back: "#00000080" };

  get parts(): number { return this.all; }
  set parts(value) {
    if (!Number.isInteger(value) || value < 1 || value > 60) throw new Error(`"${this.name}" needs a whole number of parts from 1 to 60, not ${value}`);
    this.all = this.changed(value);
  }
  /** Above `parts` it is drawn full. */
  get filled(): number { return this.full; }
  set filled(value) {
    if (!Number.isInteger(value) || value < 0) throw new Error(`"${this.name}" needs a whole number of filled parts, not ${value}`);
    this.full = this.changed(value);
  }
  /** How wide and high it is. */
  get width(): number { return this.wide; }
  set width(value) { this.wide = this.size(value, "width"); }
  get color(): string { return this.paints.color; }
  set color(value) { this.paints.color = this.paint(value); }
  /** The color of the parts that are empty. */
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }

  override get says(): string { return `${Math.min(this.full, this.all)} of ${this.all}`; }
  protected override make(): Piece[] {
    const { all, full, paints } = this, outer = this.wide / 2, inner = outer * 0.5, turn = 2 * Math.PI;
    // The gaps are equally wide everywhere, and never take more than a third of a part.
    const gap = all === 1 ? 0 : Math.min(turn / all / 3, 0.16);
    return Array.from({ length: all }, (_, i) => {
      const begin = (turn * i) / all + gap / 2, end = (turn * (i + 1)) / all - gap / 2, steps = Math.max(2, Math.ceil((end - begin) / 0.2));
      const arc = (radius: number) => Array.from({ length: steps + 1 }, (_, n) => {
        const angle = begin + ((end - begin) * n) / steps;
        return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
      });
      return { kind: "shape", x: 0, y: 0, color: i < full ? paints.color : paints.back, corners: [...arc(outer), ...arc(inner).reverse()].flat() };
    });
  }
}
