// Text, bars and buttons: what a player reads and taps. They are nodes like all others, so they move, hide and are drawn in order with everything else.
import { Kind } from "@lasse-engine/wasm";
import { Node } from "./nodes";

/** A box or a line of words, measured from the middle of the node. Whoever draws the game only needs to know these two. */
export type Piece =
  | { kind: "box"; x: number; y: number; width: number; height: number; color: string; round: number; edge?: string }
  | ({ kind: "frame"; x: number; y: number; width: number; height: number; /** In front of the boxes, and not behind them. */ over?: boolean } & Frame)
  /** Filled, with its corners in order: x and y in turn. */
  | { kind: "shape"; x: number; y: number; corners: number[]; color: string }
  | { kind: "words"; x: number; y: number; text: string; size: number; color: string; /** A line around each letter, this wide. */ outline?: { width: number; color: string }; align: Align; /** Longer lines go on below. 0 is never. */ width: number; /** Begins at this place, and isn't around it. */ down?: boolean; font?: string };
export type Align = "left" | "center" | "right";

/** A picture around something, such as the border of a window. */
export interface Frame {
  image: string;
  /** So wide its edges are, in pixels of the picture. They keep their size, and what is between them is stretched. With 0, which is the default, all of it is. */
  edge?: number;
  /** The picture is multiplied with it, to make it darker. */
  color?: string;
}

/** The last two of eight digits say how much of it can be seen. */
const COLOR = /^#(?:[\da-f]{6}|[\da-f]{8})$/i;

/** What all three have in common: they say what they look like, and only when something has changed it is worked out again. */
export abstract class Drawn<Signals extends object = object> extends Node<Signals> {
  private made: readonly Piece[] | undefined;

  /** What to draw. It is the same list as before when nothing has changed. */
  get pieces(): readonly Piece[] { return (this.made ??= this.make()); }
  /** In words, for a program that plays and for tests. */
  abstract get says(): string;
  protected abstract make(): Piece[];

  protected changed<T>(value: T): T {
    this.made = undefined;
    return value;
  }
  protected size(value: number, what: string): number {
    if (!(value > 0 && value < Infinity)) throw new Error(`"${this.name}" needs a ${what} above 0, not ${value}`);
    return this.changed(value);
  }
  protected paint(value: string, what = "color"): string {
    if (!COLOR.test(value)) throw new Error(`"${this.name}" can't have the ${what} ${JSON.stringify(value)}. It has to be like "#ff8080"`);
    return this.changed(value);
  }
  protected framed(value: Frame | undefined): Frame | undefined {
    if (value?.color !== undefined) this.paint(value.color, "color of a frame");
    return this.changed(value);
  }
}

/** What a text and the words of a button share. */
abstract class Worded<Signals extends object = object> extends Drawn<Signals> {
  private rim = 0;
  private rimColor = "#000000";
  /** How wide the line around each letter is. With 0, which is how it starts, there is none. */
  get outline(): number { return this.rim; }
  set outline(value) { this.rim = value === 0 ? this.changed(0) : this.size(value, "outline"); }
  get outlineColor(): string { return this.rimColor; }
  set outlineColor(value) { this.rimColor = this.paint(value, "outlineColor"); }
  protected aligned(value: Align): Align {
    if (!["left", "center", "right"].includes(value)) throw new Error(`"${this.name}" can't be aligned to ${JSON.stringify(value)}. There is "left", "center", "right"`);
    return this.changed(value);
  }
  protected get around(): { outline?: { width: number; color: string } } { return this.rim > 0 ? { outline: { width: this.rim, color: this.rimColor } } : {}; }
}

/** Words on the screen. */
export class Text extends Worded {
  static override readonly kind = Kind.Text;
  private words = "";
  private letters = 20;
  private ink = "#ffffff";
  private side: Align = "center";
  private wide = 0;
  private below = false;
  private face: string | undefined;

  get text(): string { return this.words; }
  set text(value) { if (value !== this.words) this.words = this.changed(String(value)); }
  /** How high the letters are. */
  get fontSize(): number { return this.letters; }
  set fontSize(value) { this.letters = this.size(value, "fontSize"); }
  get color(): string { return this.ink; }
  set color(value) { this.ink = this.paint(value); }
  /** Which part of the text is where the node is. With `left`, it begins there. */
  get align(): Align { return this.side; }
  set align(value) { this.side = this.aligned(value); }
  /** Longer lines go on below. With 0, which is how it starts, there are only the lines that the text has itself. */
  get width(): number { return this.wide; }
  set width(value) { this.wide = value === 0 ? this.changed(0) : this.size(value, "width"); }
  /** Whether the text begins where the node is and goes down from there, for several lines. Otherwise the node is in its middle. */
  get down(): boolean { return this.below; }
  set down(value) { this.below = this.changed(value); }
  /** One of the fonts that the game was given. Default is the one of its conversations, or else a usual one. */
  get font(): string | undefined { return this.face; }
  set font(value) { this.face = this.changed(value); }

  override get says(): string { return JSON.stringify(this.words); }
  protected override make(): Piece[] {
    const font = this.face ?? this.world.project.talk?.font;
    return this.words === "" ? [] : [{ kind: "words", x: 0, y: 0, text: this.words, size: this.letters, color: this.ink, ...this.around, align: this.side, width: this.wide, ...(this.below && { down: true }), ...(font !== undefined && { font }) }];
  }
}

/** A bar that is as full as `value` is of `most`, such as health. It empties toward its left end. */
export class Bar extends Drawn {
  static override readonly kind = Kind.Bar;
  private now = 1;
  private full = 1;
  private wide = 100;
  private high = 12;
  private paints = { color: "#5fd39b", back: "#00000080" };
  private corner = 4;

  /** Below 0 it is drawn empty, and above `most` full. */
  get value(): number { return this.now; }
  set value(value) {
    if (!Number.isFinite(value)) throw new Error(`"${this.name}" can't have ${value} as its value`);
    if (value !== this.now) this.now = this.changed(value);
  }
  get most(): number { return this.full; }
  set most(value) { this.full = this.size(value, "most"); }
  get width(): number { return this.wide; }
  set width(value) { this.wide = this.size(value, "width"); }
  get height(): number { return this.high; }
  set height(value) { this.high = this.size(value, "height"); }
  get color(): string { return this.paints.color; }
  set color(value) { this.paints.color = this.paint(value); }
  /** How round its ends are. */
  get round(): number { return this.corner; }
  set round(value) { this.corner = value === 0 ? this.changed(0) : this.size(value, "round"); }
  /** The color of the part that is empty. */
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }

  override get says(): string { return `${this.now} of ${this.full}`; }
  protected override make(): Piece[] {
    const { wide: width, high: height, paints: { color, back } } = this, part = Math.min(1, Math.max(0, this.now / this.full)), round = Math.min(this.corner, height / 3);
    const filled: Piece[] = part === 0 ? [] : [{ kind: "box", x: -(1 - part) * width / 2, y: 0, width: width * part, height, color, round: Math.min(round, width * part / 2) }];
    return [{ kind: "box", x: 0, y: 0, width, height, color: back, round }, ...filled];
  }
}

/** A box behind other things, such as a window of a menu. */
export class Box extends Drawn {
  static override readonly kind = Kind.Box;
  private wide = 200;
  private high = 100;
  private corner = 8;
  private picture: Frame | undefined;
  private paints = { back: "#1c2436", edge: "#ffffff59" };

  get width(): number { return this.wide; }
  set width(value) { this.wide = this.size(value, "width"); }
  get height(): number { return this.high; }
  set height(value) { this.high = this.size(value, "height"); }
  /** How round its corners are. */
  get round(): number { return this.corner; }
  set round(value) { this.corner = value === 0 ? this.changed(0) : this.size(value, "round"); }
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }
  /** The color of the line around it. */
  get color(): string { return this.paints.edge; }
  set color(value) { this.paints.edge = this.paint(value); }

  /** A picture in place of the color and the line. */
  get frame(): Frame | undefined { return this.picture; }
  set frame(value) { this.picture = this.framed(value); }

  override get says(): string { return "box"; }
  protected override make(): Piece[] {
    if (this.picture) return [{ kind: "frame", x: 0, y: 0, width: this.wide, height: this.high, ...this.picture }];
    return [{ kind: "box", x: 0, y: 0, width: this.wide, height: this.high, color: this.paints.back, round: Math.min(this.corner, this.high / 2, this.wide / 2), edge: this.paints.edge }];
  }
}

/** Something to tap, with words on it. Only the topmost one under a finger hears of it, and then `world.taps` doesn't. */
export class Button extends Worded<{ tap: void; /** A player changed it. Only what can be changed says so: a `Slider` and a `Check`. */ change: void }> {
  static override readonly kind = Kind.Button;
  private words = "";
  private letters = 18;
  private wide = 140;
  private high = 44;
  private paints = { ink: "#ffffff", back: "#33415e" };
  private works = true;
  private side: Align = "center";
  private space = 12;
  private picked = false;
  private pictures: { usual?: Frame | undefined; chosen?: Frame | undefined; off?: Frame | undefined } = {};

  get text(): string { return this.words; }
  set text(value) { if (value !== this.words) this.words = this.changed(String(value)); }
  get fontSize(): number { return this.letters; }
  set fontSize(value) { this.letters = this.size(value, "fontSize"); }
  get width(): number { return this.wide; }
  set width(value) { this.wide = this.size(value, "width"); }
  get height(): number { return this.high; }
  set height(value) { this.high = this.size(value, "height"); }
  /** At which side the words are. */
  get align(): Align { return this.side; }
  set align(value) { this.side = this.aligned(value); }
  /** How far they are from that side. */
  get padding(): number { return this.space; }
  set padding(value) { this.space = value === 0 ? this.changed(0) : this.size(value, "padding"); }
  /** The color of the words. */
  get color(): string { return this.paints.ink; }
  set color(value) { this.paints.ink = this.paint(value); }
  get background(): string { return this.paints.back; }
  set background(value) { this.paints.back = this.paint(value, "background"); }
  /** Whether it can be tapped. One that can't is shown pale, and still keeps the tap from what is behind it. */
  get enabled(): boolean { return this.works; }
  set enabled(value) { if (value !== this.works) this.works = this.changed(value); }

  /** A picture in place of the color and the line. */
  get frame(): Frame | undefined { return this.pictures.usual; }
  set frame(value) { this.pictures.usual = this.framed(value); }
  /** The same while it is chosen in a menu. Without it, a chosen one has a bright edge. */
  get chosenFrame(): Frame | undefined { return this.pictures.chosen; }
  set chosenFrame(value) { this.pictures.chosen = this.framed(value); }
  /** The same while it is off, also when it is chosen. Its words keep their color then. Without it, a button that is off is pale. */
  get offFrame(): Frame | undefined { return this.pictures.off; }
  set offFrame(value) { this.pictures.off = this.framed(value); }

  /** Whether it is the one that the keys would press, in a menu. It has a bright edge then. */
  get chosen(): boolean { return this.picked; }
  set chosen(value) { if (value !== this.picked) this.picked = this.changed(value); }

  /** What programs and screen readers call it, where its words don't say enough, such as a key among others. */
  called = "";
  /** What it is in one line, for a program: `called`, its text, or that of what is on it. */
  get label(): string {
    const words = this.called || this.words || this.children.flatMap((child) => (child instanceof Text && child.visible ? [child.text] : [])).join(" ");
    return words.replace(/\s+/g, " ").trim();
  }

  /** For the world: someone pressed it, with a key or at a place, measured from its middle. */
  press(_x?: number): void { this.emit("tap", undefined); }

  override get says(): string { return `button ${JSON.stringify(this.label)}${this.works ? "" : ", off"}${this.picked ? ", chosen" : ""}`; }
  protected override make(): Piece[] {
    const { usual, chosen, off } = this.pictures, frame = !this.works ? (off ?? usual) : this.picked ? (chosen ?? usual) : usual, bright = this.picked && !(this.works ? chosen : off);
    const ink = this.paints.ink.slice(0, 7), back = this.works ? this.paints.back : this.paints.back.slice(0, 7), pale = this.works || off ? "" : "66", font = this.world.project.talk?.font;
    const place = { x: 0, y: 0, width: this.wide, height: this.high }, round = Math.min(8, this.high / 3), x = this.side === "center" ? 0 : (this.wide / 2 - this.space) * (this.side === "left" ? -1 : 1);
    return [
      ...(frame ? [{ kind: "frame", ...place, ...frame } satisfies Piece] : []),
      ...(frame && !bright ? [] : [{ kind: "box", ...place, color: frame ? "#00000000" : back + pale, round: frame ? 0 : round, edge: bright ? "#ffd166" : ink + (this.works ? "59" : "26") } satisfies Piece]),
      ...(this.words === "" ? [] : [{ kind: "words", x, y: 0, text: this.words, size: this.letters, color: ink + pale, ...(pale === "" && this.around), align: this.side, width: 0, ...(font !== undefined && { font }) } satisfies Piece]),
    ];
  }
}

/** What `value` is, as it is shown beside a slider. */
type Shows = "" | "value" | "percent";

/** A bar that a player moves: with the left and right arrows in a menu, or by tapping the place. It says `change` when they did. Its `text` isn't drawn: it tells programs and screen readers what it is for. */
export class Slider extends Button {
  private now = 0;
  private least = 0;
  private most = 1;
  private jump = 0.1;
  private beside: Shows = "";
  private full = "#5fd39b";

  override get kind(): string { return "Slider"; }
  /** It always stays between `from` and `to`, and on a `step`. */
  get value(): number { return this.now; }
  set value(value) {
    if (!Number.isFinite(value)) throw new Error(`"${this.name}" can't have ${value} as its value`);
    const { least, most, jump } = this, on = Math.min(most, Math.max(least, least + Math.round((value - least) / jump) * jump)), clean = Number(on.toFixed(6));
    if (clean !== this.now) this.now = this.changed(clean);
  }
  get from(): number { return this.least; }
  get to(): number { return this.most; }
  get step(): number { return this.jump; }
  /** All three at once, because they only make sense together. */
  setRange(from: number, to: number, step: number): void {
    if (!(from < to && step > 0 && step <= to - from && to - from < Infinity)) throw new Error(`"${this.name}" can't go from ${from} to ${to} in steps of ${step}`);
    [this.least, this.most, this.jump] = this.changed([from, to, step] as const);
    this.value = this.now;
  }
  get shows(): Shows { return this.beside; }
  set shows(value) {
    if (!["", "value", "percent"].includes(value)) throw new Error(`"${this.name}" can't show ${JSON.stringify(value)}. There is "value", "percent", and "" for nothing`);
    this.beside = this.changed(value);
  }
  /** The color of the part up to the value. */
  get fill(): string { return this.full; }
  set fill(value) { this.full = this.paint(value, "fill"); }

  private get part(): number { return (this.now - this.least) / (this.most - this.least); }
  private get shown(): string { return this.beside === "percent" ? `${Math.round(this.part * 100)}%` : String(this.now); }
  override get label(): string { return `${this.text} ${this.shown}`.trim(); }
  override get says(): string { return `slider ${JSON.stringify(this.text)} ${this.now} from ${this.least} to ${this.most}${this.enabled ? "" : ", off"}${this.chosen ? ", chosen" : ""}`; }

  /** For a menu: one step to the left or the right. */
  move(steps: number): void { this.put(this.now + steps * this.jump); }
  override press(x?: number): void {
    if (x !== undefined) this.put(this.least + (x / this.width + 0.5) * (this.most - this.least));
    super.press(x);
  }
  private put(value: number): void {
    const before = this.now;
    this.value = value;
    if (this.now !== before) this.emit("change", undefined);
  }

  protected override make(): Piece[] {
    const { width, height, part } = this, font = this.world.project.talk?.font, track = Math.max(4, height * 0.4), pale = this.enabled ? "" : "66", at = (part - 0.5) * width, knob = Math.min(height * 0.6, 14);
    const frame = !this.enabled ? (this.offFrame ?? this.frame) : this.chosen ? (this.chosenFrame ?? this.frame) : this.frame, bright = this.chosen && !this.chosenFrame;
    return [
      ...(frame ? [{ kind: "frame", x: 0, y: 0, width, height: track, ...frame } satisfies Piece] : [{ kind: "box", x: 0, y: 0, width, height: track, color: this.background.slice(0, 7) + pale, round: track / 2, edge: this.color.slice(0, 7) + "59" } satisfies Piece]),
      ...(part > 0 ? [{ kind: "box", x: (at - width / 2) / 2, y: 0, width: part * width, height: track, color: this.fill.slice(0, 7) + pale, round: Math.min(track / 2, (part * width) / 2) } satisfies Piece] : []),
      { kind: "box", x: at, y: 0, width: knob, height, color: this.color.slice(0, 7) + pale, round: Math.min(4, knob / 3), ...(bright && { edge: "#ffd166" }) },
      ...(this.beside === "" ? [] : [{ kind: "words", x: width / 2 + knob, y: 0, text: this.shown, size: this.fontSize, color: this.color.slice(0, 7) + pale, ...this.around, align: "left", width: 0, ...(font !== undefined && { font }) } satisfies Piece]),
    ];
  }
}

/** A box that is checked or not. A tap or `use` changes it, and then it says `change`. Its `text` isn't drawn: it tells programs and screen readers what it is for. */
export class Check extends Button {
  private isOn = false;
  private marked: Frame | undefined;
  private ink = "#5fd39b";

  override get kind(): string { return "Check"; }
  get checked(): boolean { return this.isOn; }
  set checked(value) { if (value !== this.isOn) this.isOn = this.changed(value); }
  /** The color of what is in it when it is checked. */
  get fill(): string { return this.ink; }
  set fill(value) { this.ink = this.paint(value, "fill"); }
  /** A picture for the whole of it while it is checked. */
  get checkedFrame(): Frame | undefined { return this.marked; }
  set checkedFrame(value) { this.marked = this.framed(value); }

  override get label(): string { return `${this.text} ${this.isOn ? "on" : "off"}`.trim(); }
  override get says(): string { return `check box ${JSON.stringify(this.text)} ${this.isOn ? "on" : "off"}${this.enabled ? "" : ", can't be changed"}${this.chosen ? ", chosen" : ""}`; }
  override press(x?: number): void {
    this.checked = !this.isOn;
    super.press(x);
    this.emit("change", undefined);
  }

  protected override make(): Piece[] {
    const { width, height } = this, pale = this.enabled ? "" : "66", usual = !this.enabled ? (this.offFrame ?? this.frame) : this.chosen ? (this.chosenFrame ?? this.frame) : this.frame, frame = this.isOn ? (this.marked ?? usual) : usual;
    const edge = this.chosen && (!this.chosenFrame || frame === this.marked) ? "#ffd166" : this.color.slice(0, 7) + "59", round = Math.min(6, height / 4);
    return [
      ...(frame ? [{ kind: "frame", x: 0, y: 0, width, height, ...frame } satisfies Piece] : []),
      ...(frame && edge !== "#ffd166" ? [] : [{ kind: "box", x: 0, y: 0, width, height, color: frame ? "#00000000" : this.background.slice(0, 7) + pale, round: frame ? 0 : round, edge } satisfies Piece]),
      ...(this.isOn && !this.marked ? [{ kind: "box", x: 0, y: 0, width: width * 0.5, height: height * 0.5, color: this.fill.slice(0, 7) + pale, round: round / 2 } satisfies Piece] : []),
    ];
  }
}

/** One of them, where it is drawn in the world. In a backdrop that is somewhere else than its own place. */
export interface Placed { node: Drawn; x: number; y: number; scale: number; turn: number }

/** A place in the world, seen from one of them. */
export function within({ x, y, scale, turn }: Omit<Placed, "node">, at: { x: number; y: number }): { x: number; y: number } {
  const angle = (-turn * Math.PI) / 180, right = (at.x - x) / scale, down = (at.y - y) / scale;
  return { x: right * Math.cos(angle) - down * Math.sin(angle), y: right * Math.sin(angle) + down * Math.cos(angle) };
}

/** Where a place in one of them is in the world. */
export function outOf({ x, y, scale, turn }: Omit<Placed, "node">, at: { x: number; y: number }): { x: number; y: number } {
  const angle = (turn * Math.PI) / 180, right = at.x * scale, down = at.y * scale;
  return { x: x + right * Math.cos(angle) - down * Math.sin(angle), y: y + right * Math.sin(angle) + down * Math.cos(angle) };
}

/** Whether a place in the world is on a button. */
export function covers(placed: Placed, at: { x: number; y: number }): boolean {
  const { node } = placed;
  if (!(node instanceof Button)) return false;
  const { x, y } = within(placed, at);
  return Math.abs(x) <= node.width / 2 && Math.abs(y) <= node.height / 2;
}
