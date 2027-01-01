// A board of squares, and two small drawings that go with it and with other things: an arrow and a dial. What may move where, and whose turn it is, belongs to the game.
import type { Point } from "@lasse-engine/core";
import { Kind } from "@lasse-engine/wasm";
import { Drawn, type Piece } from "./interface";
import type { AnyNode } from "./nodes";
import type { TweenOptions } from "./tweens";

/** Column and row, counted from 0 at the upper left. */
export type Square = readonly [column: number, row: number];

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
interface Mark { squares: Square[]; look: MarkLook }

/** From one line inside a square to the next one, and how wide a line is. */
const EDGE = 3, LINE = 2;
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
  private paints = { line: "#ffffff40", back: "#1c2436" };
  private readonly stand = new Map<AnyNode, Square>();
  private readonly marked = new Map<string, Mark>();
  private can: Square[] = [];
  private cursor: Square | undefined;
  private under: Square | undefined;
  private deaf: (() => void) | undefined;

  get columns(): number { return this.wide; }
  set columns(value) { this.wide = this.count(value, "columns"); this.fit(); }
  get rows(): number { return this.high; }
  set rows(value) { this.high = this.count(value, "rows"); this.fit(); }
  /** How wide and high a square is. */
  get side(): number { return this.unit; }
  set side(value) { this.unit = this.size(value, "side"); this.fit(); }
  /** The color of the lines. */
  get color(): string { return this.paints.line; }
  set color(value) { this.paints.line = this.paint(value); }
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }

  // ---- Squares and places ----

  /** Whether the board has this square. */
  has([column, row]: Square): boolean {
    return Number.isInteger(column) && Number.isInteger(row) && column >= 0 && row >= 0 && column < this.wide && row < this.high;
  }
  /** The middle of a square, measured from the middle of the board, as the nodes on it are. */
  placeOf(square: Square): Point {
    const [column, row] = this.check(square);
    return { x: (column + 0.5 - this.wide / 2) * this.unit, y: (row + 0.5 - this.high / 2) * this.unit };
  }
  /** The square at a place, measured from the middle of the board. Undefined beside the board. */
  squareAt({ x, y }: Point): Square | undefined {
    const square: Square = [Math.floor(x / this.unit + this.wide / 2), Math.floor(y / this.unit + this.high / 2)];
    return this.has(square) ? square : undefined;
  }

  // ---- What is on them ----

  /** Puts a node on a square at once. It becomes a child of the board if it isn't one. */
  put(node: AnyNode, square: Square): void {
    // It takes over from a move that is still going on, and is there already.
    this.glide(node, square, { seconds: 0 })();
    Object.assign(node, this.placeOf(square));
  }

  /** Lets a node glide to a square. It counts as being there from now on, so rules never have to wait for the picture. `then` calls when it has arrived. */
  move(node: AnyNode, square: Square, options: TweenOptions & { seconds?: number } = {}): void { this.glide(node, square, options); }

  private glide(node: AnyNode, square: Square, { seconds = 0.2, ...more }: TweenOptions & { seconds?: number }): () => void {
    const place = this.placeOf(square);
    if (node.parent !== this) {
      const { worldPosition } = node;
      this.add(node);
      node.worldPosition = worldPosition;
    }
    this.stand.set(node, copy(square));
    return this.world.tweens.add(node, node, place, seconds, more);
  }

  /** The square that a node was put on or moves to. */
  squareOf(node: AnyNode): Square | undefined { return node.parent === this ? this.stand.get(node) : undefined; }
  /** Everything that is on a square. */
  nodesOn(square: Square): AnyNode[] { return this.things.filter((one) => same(one.square, square)).map(({ node }) => node); }
  /** Every node that is on a square. */
  get things(): { node: AnyNode; square: Square }[] { return this.children.flatMap((node) => { const square = this.stand.get(node); return square ? [{ node, square }] : []; }); }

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
    const to: Square = cursor ? [cursor[0] + step[0], cursor[1] + step[1]] : (this.can[0] ?? [0, 0]);
    if (!this.has(to)) return;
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
    this.keys = false;
    super.remove();
  }

  // ---- How it looks ----

  override get says(): string { return `grid ${this.wide} by ${this.high}${this.marked.size === 0 ? "" : `, marks ${JSON.stringify([...this.marked])}`}${this.cursor ? `, chosen ${this.cursor.join()}` : ""}`; }

  protected override make(): Piece[] {
    const { wide, high, unit: side, paints: { line, back } } = this, width = wide * side, height = high * side;
    const box = (x: number, y: number, width: number, height: number, color: string, edge?: string): Piece => ({ kind: "box", x, y, width, height, color, round: 0, ...(edge !== undefined && { edge }) });
    const fills: Piece[] = [], edges: Piece[] = [], extras: Piece[] = [], font = this.world.project.talk?.font;
    const filled = new Map<string, number>(), edged = new Map<string, number>(), written = new Map<string, number>();
    const next = (counts: Map<string, number>, square: Square) => { const count = counts.get(square.join()) ?? 0; counts.set(square.join(), count + 1); return count; };
    for (const { squares, look: { fill, edge, around = false, text, color = "#ffffff", picture } } of this.marked.values()) {
      if (edge !== undefined && around) {
        // The line goes on from square to square, so it lies inside all lines that are already on one of them.
        const level = Math.max(0, ...squares.map((square) => edged.get(square.join()) ?? 0));
        for (const square of squares) edged.set(square.join(), level + 1);
        edges.push(...this.outline(squares, EDGE * level, (x, y, width, height) => box(x, y, width, height, edge)));
      }
      for (const square of squares) {
        const { x, y } = this.placeOf(square);
        // The second color covers half of the first one, the third a third of both: each has an equal part.
        if (fill !== undefined) fills.push(box(x, y, side, side, seen(fill, 1 / (next(filled, square) + 1))));
        if (edge !== undefined && !around) {
          const inner = side - 2 * EDGE * next(edged, square) - 1;
          if (inner > 0) edges.push(box(x, y, inner, inner, "#00000000", edge));
        }
        if (picture !== undefined) extras.push({ kind: "frame", x, y, width: side / 2, height: side / 2, image: picture, over: true });
        if (text !== undefined) {
          const size = side * 0.22;
          extras.push({ kind: "words", x, y: y + side / 2 - size * (0.8 + 1.15 * next(written, square)), text, size, color, align: "center", width: 0, ...(font !== undefined && { font }) });
        }
      }
    }
    const lines = [
      ...Array.from({ length: wide + 1 }, (_, i) => box((i - wide / 2) * side, 0, 1, height, line)), ...Array.from({ length: high + 1 }, (_, i) => box(0, (i - high / 2) * side, width, 1, line)),
    ];
    const cursor = this.cursor && this.placeOf(this.cursor);
    return [box(0, 0, width, height, back), ...fills, ...lines, ...edges, ...extras, ...(cursor ? [box(cursor.x, cursor.y, side, side, "#00000000", "#ffd166")] : [])];
  }

  /** The line around some squares together, so far inside their edge. */
  private outline(squares: readonly Square[], inside: number, box: (x: number, y: number, width: number, height: number) => Piece): Piece[] {
    const all = new Set(squares.map((square) => square.join())), half = this.unit / 2;
    return squares.flatMap(([column, row]) => {
      const { x, y } = this.placeOf([column, row]), has = (right: number, down: number) => all.has(`${column + right},${row + down}`);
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
    for (const [node, square] of this.stand) {
      if (this.squareOf(node) && this.has(square)) this.put(node, square);
      else this.stand.delete(node);
    }
    for (const mark of this.marked.values()) mark.squares = kept(mark.squares);
    this.can = kept(this.can);
    if (this.cursor && !this.has(this.cursor)) this.cursor = undefined;
  }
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
