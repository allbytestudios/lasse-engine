// The engine's core runs in WebAssembly. This opens it and shares its memory: reading `core.numbers[...]` costs no call into it.
import { Event, Int, Num } from "../core/layout";
import binary from "./generated/core";

export { Draw, Event, Flag, Found, Happened, Int, Kind, Num } from "../core/layout";

interface Exports {
  memory: WebAssembly.Memory;
  create(kind: number): number;
  attach(node: number, parent: number, before: number): void;
  remove(node: number): void;
  reserve(node: number, count: number): number;
  addAnimation(sheet: number, mirrored: number, repeat: number): number;
  addFrame(animation: number, cell: number, seconds: number, x: number, y: number): void;
  play(node: number, animation: number): void;
  showFrame(node: number, frame: number): void;
  move(character: number, dx: number, dy: number): void;
  contains(area: number, x: number, y: number): number;
  takeBack(area: number, other: number): void;
  avoid(area: number): void;
  findWay(character: number, x: number, y: number, near: number): number;
  wayAt(): number;
  wayLength(): number;
  begin(root: number): void;
  finish(root: number, dt: number): void;
  animateOne(node: number, dt: number): void;
  draw(root: number, x: number, y: number, width: number, height: number): void;
  numbersAt(): number;
  numbersLength(): number;
  wholeAt(): number;
  wholeLength(): number;
  pointsAt(): number;
  pointsLength(): number;
  drawingAt(): number;
  drawCount(): number;
  eventsAt(): number;
  eventCount(): number;
  __collect(): void;
}

let compiled: Promise<WebAssembly.Module> | undefined;

/** One world's nodes. A node is a row in the tables; `Num` and `Int` name the columns. */
export class Core {
  /** These change when the tables grow, so don't keep them. */
  numbers = new Float64Array();
  whole = new Int32Array();
  private points = new Float64Array();

  private constructor(private readonly wasm: Exports) {
    this.refresh();
  }

  static async open(): Promise<Core> {
    compiled ??= WebAssembly.compile(Uint8Array.from(atob(binary), (letter) => letter.charCodeAt(0)));
    const instance = await WebAssembly.instantiate(await compiled, {
      env: { abort: () => { throw new Error("The engine's core stopped"); } },
    });
    return new Core(instance.exports as unknown as Exports);
  }

  create(kind: number): number {
    const node = this.wasm.create(kind);
    this.refresh();
    return node;
  }

  /** Makes a node a child of another, as the last one or in front of the child `before`. */
  attach(node: number, parent: number, before = -1): void {
    this.wasm.attach(node, parent, before);
  }

  /** Removes one node. Its children have to be removed first. */
  remove(node: number): void {
    this.wasm.remove(node);
  }

  /** Sets the corners of an outline: x and y by turns. */
  setOutline(shape: number, corners: readonly number[]): void {
    const start = this.wasm.reserve(shape, corners.length / 2);
    this.refresh();
    this.points.set(corners, start * 2);
  }

  /** The corners of an outline, or none for a circle. */
  outlineOf(shape: number): { x: number; y: number }[] {
    const start = this.whole[wholeAt(shape, Int.points)]! * 2, count = this.whole[wholeAt(shape, Int.count)]!;
    return Array.from({ length: count }, (_, i) => ({ x: this.points[start + i * 2]!, y: this.points[start + i * 2 + 1]! }));
  }

  addAnimation(sheet: number, frames: readonly { cell: number; seconds: number; offset?: readonly [number, number] }[], { mirrored = false, repeat = true } = {}): number {
    const animation = this.wasm.addAnimation(sheet, Number(mirrored), Number(repeat));
    for (const { cell, seconds, offset: [x, y] = [0, 0] } of frames) this.wasm.addFrame(animation, cell, seconds, x, y);
    this.refresh();
    return animation;
  }

  play(node: number, animation: number): void {
    this.wasm.play(node, animation);
  }

  /** Goes to the start of a frame of the animation. */
  showFrame(node: number, frame: number): void {
    this.wasm.showFrame(node, frame);
  }

  /** Moves a character by a distance in the world. It stops at solids and slides along them. */
  move(character: number, dx: number, dy: number): void {
    this.wasm.move(character, dx, dy);
    // A move doesn't add nodes. Only if the memory itself grew are the views empty.
    if (this.numbers.length === 0) this.refresh();
  }

  /** Whether a place is in an area, where that was after the last update. */
  contains(area: number, x: number, y: number): boolean {
    return this.wasm.contains(area, x, y) !== 0;
  }

  /** For an `enter` that nobody was told about: if they are still there, the next update says it again. */
  takeBack(area: number, other: number): void {
    this.wasm.takeBack(area, other);
  }

  /** Looks for a way to a place in the world, or to within a distance of it. `found` is one of `Found`, and `corners` has x and y by turns. */
  findWay(character: number, x: number, y: number, near: number, avoid: readonly number[] = []): { found: number; corners: number[] } {
    for (const area of avoid) this.wasm.avoid(area);
    const found = this.wasm.findWay(character, x, y, near);
    const corners = [...new Float64Array(this.wasm.memory.buffer, this.wasm.wayAt(), this.wasm.wayLength())];
    // Its tables may have made the memory grow, and then the views are empty.
    if (this.numbers.length === 0) this.refresh();
    return { found, corners };
  }

  /** Call it before the scripts of an update, and `finish` after them. */
  begin(root: number): void {
    this.wasm.begin(root);
    this.refresh();
  }

  finish(root: number, dt: number): void {
    this.wasm.finish(root, dt);
    this.refresh();
  }

  /** Only one animation goes on. Call it after `finish`. */
  animateOne(node: number, dt: number): void { this.wasm.animateOne(node, dt); }

  /** Works out what a camera sees that looks at a place, with this much of the world on the screen. `drawing` has it. */
  draw(root: number, x: number, y: number, width: number, height: number): void {
    this.wasm.draw(root, x, y, width, height);
    // Many copies of a backdrop can make the memory grow.
    if (this.numbers.length === 0) this.refresh();
  }

  /** What the last `draw` found, from back to front: `count` rows with the columns of `Draw`. */
  get drawing(): { rows: Float64Array; count: number } {
    return { rows: new Float64Array(this.wasm.memory.buffer, this.wasm.drawingAt()), count: this.wasm.drawCount() };
  }

  /** What happened in the last update. A copy, because listeners may change the world. */
  get events(): { what: number; node: number; other: number }[] {
    const count = this.wasm.eventCount();
    if (count === 0) return [];
    const rows = new Int32Array(this.wasm.memory.buffer, this.wasm.eventsAt(), count * Event.size);
    return Array.from({ length: count }, (_, i) => {
      const at = i * Event.size;
      return { what: rows[at + Event.what]!, node: rows[at + Event.node]!, other: rows[at + Event.other]! };
    });
  }

  /** Looks where the tables are now. They move when they grow, and old views then show nothing. */
  private refresh(): void {
    const { buffer } = this.wasm.memory;
    const numbersAt = this.wasm.numbersAt();
    const pointsAt = this.wasm.pointsAt();
    const grew = this.numbers.length !== this.wasm.numbersLength() || this.points.byteOffset !== pointsAt;
    if (!grew && this.numbers.buffer === buffer) return;
    this.numbers = new Float64Array(buffer, numbersAt, this.wasm.numbersLength());
    this.whole = new Int32Array(buffer, this.wasm.wholeAt(), this.wasm.wholeLength());
    this.points = new Float64Array(buffer, pointsAt, this.wasm.pointsLength());
    // Frees the old tables. Their place in memory may be used again, which is why the views come first.
    if (grew) this.wasm.__collect();
  }
}

/** The place of a node's column in `core.numbers` and `core.whole`. */
export const numberAt = (node: number, column: Num): number => node * Num.size + column;
export const wholeAt = (node: number, column: Int): number => node * Int.size + column;
