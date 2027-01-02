import { Emitter, type Point } from "@lasse-engine/core";

/** What a game shows on a touch screen for the thumbs. */
export interface TouchFile {
  /** What one thumb does: two actions beside each other, such as `["left", "right"]`, or four, in the order left, right, up, down. Sliding goes from one to the other. */
  move?: readonly string[];
  /** A stick in place of the cross. It is where the thumb lands. With 4 it holds one of the four at a time, and with 8 also two that are beside each other. */
  stick?: 4 | 8;
  /** For the other thumb. Each holds its action for as long as a finger is on it. It can have several, such as `["cancel", "run"]`, or `[]`: that one is there, pale, and does nothing yet. */
  buttons?: readonly { does: string | readonly string[]; /** Words in place of the symbol that this place has on a gamepad. */ text?: string; /** Such as `"PadSouth"`. Default is where its action is on a gamepad. */ at?: Spot }[];
}

/** For scripts, as `world.touch`: what the controls on a touch screen look like. What they do comes as `keys`, as from a keyboard. */
export class Touch extends Emitter<{ change: void }> {
  private sides = false;
  private drawn = true;
  private readonly idle = new Set<string>();

  /** `places` is what there is on a touch screen in this game, or nothing. */
  constructor(readonly places?: Places) { super(); }

  /** Whether the buttons are on the left and moving is on the right. */
  get swapped(): boolean { return this.sides; }
  set swapped(value) {
    if (value === this.sides) return;
    this.sides = value;
    this.emit("change", undefined);
  }

  /** Whether the player wants the controls on the screen. Without them, they play by touching the game itself, as far as it allows that. */
  get controls(): boolean { return this.drawn; }
  set controls(value) {
    if (value === this.drawn) return;
    this.drawn = value;
    this.emit("change", undefined);
  }

  /** Only what the player chose, as plain data to keep. `world.preferences.chosen` has it too. */
  get chosen(): { controls?: boolean; swapped?: boolean } { return { ...(!this.drawn && { controls: false }), ...(this.sides && { swapped: true }) }; }
  /** Takes what `chosen` gave. It may come from an older version of the game, so what doesn't fit is left out. */
  choose(chosen: unknown): void {
    const { controls, swapped } = (typeof chosen === "object" && chosen !== null ? chosen : {}) as Record<string, unknown>;
    this.controls = controls !== false;
    this.swapped = swapped === true;
  }

  /** Whether an action has something to do right now. If not, its button is pale. It can be pressed all the same. Each room begins with everything useful. */
  useful(action: string, is: boolean): void {
    if (is !== this.idle.has(action)) return;
    if (is) this.idle.delete(action);
    else this.idle.add(action);
    this.emit("change", undefined);
  }
  isUseful(action: string): boolean { return !this.idle.has(action); }

  /** For the world: another room begins. */
  begin(): void { for (const action of [...this.idle]) this.useful(action, true); }
}

/** Where a button is, by the name that the same place has on a gamepad: four in a diamond, one above each thumb and another above that, and two small ones in the middle. */
export const spots = ["PadSouth", "PadEast", "PadWest", "PadNorth", "PadR1", "PadL1", "PadR2", "PadL2", "PadStart", "PadSelect"] as const;
export type Spot = (typeof spots)[number];
/** The same with nothing left open. */
export interface Places { move: readonly string[]; stick?: 4 | 8; buttons: readonly { does: readonly string[]; text?: string; at: Spot }[] }

/** What a game has if it doesn't say: nothing, unless someone walks in it. A button without a place goes where its action is on a gamepad, or to the first place that is free. */
export function touchFor(given: TouchFile | false | undefined, actions: readonly string[], walks: boolean, codes: (action: string) => readonly string[] = () => []): Places | undefined {
  if (given === false || (!given && !walks)) return undefined;
  const all = (does: string | readonly string[]) => (typeof does === "string" ? [does] : does), has = (action: string) => actions.includes(action), way = ["left", "right", "up", "down"];
  const { move = [], stick, buttons = [] }: TouchFile = given ?? { move: way.every(has) ? way : [], buttons: ["use", "cancel"].filter(has).map((does) => ({ does })) };
  if (![0, 2, 4].includes(move.length)) throw new Error(`touch, move: expected two actions (left, right) or four (left, right, up, down), not ${move.length}`);
  if (stick !== undefined && stick !== 4 && stick !== 8) throw new Error(`touch, stick: expected 4 or 8, not ${JSON.stringify(stick)}`);
  if (stick && move.length !== 4) throw new Error("touch, stick: it needs four actions in `move` (left, right, up, down)");
  for (const action of [...move, ...buttons.flatMap(({ does }) => all(does))]) if (!has(action)) throw new Error(`touch: there is no key for "${action}". There is ${actions.map((known) => `"${known}"`).join(", ")}`);
  if (buttons.length > spots.length) throw new Error(`touch, buttons: there is only room for ${spots.length}, not ${buttons.length}`);
  const taken = new Set<Spot>();
  for (const { at } of buttons) {
    if (at === undefined) continue;
    if (!spots.includes(at)) throw new Error(`touch, buttons: there is no place ${JSON.stringify(at)}. There is ${spots.map((spot) => `"${spot}"`).join(", ")}`);
    if (taken.has(at)) throw new Error(`touch, buttons: two of them are at "${at}"`);
    taken.add(at);
  }
  const placed = buttons.map(({ does, text, at }) => {
    const free = (spot: Spot) => !taken.has(spot), spot = at ?? spots.find((one) => free(one) && all(does).some((action) => codes(action).includes(one))) ?? spots.find(free)!;
    taken.add(spot);
    return { does: all(does), ...(text !== undefined && { text }), at: spot };
  });
  return move.length + placed.length === 0 ? undefined : { move, ...(stick && { stick }), buttons: placed };
}

/** Which of the actions a thumb means, by how far it is from the middle of its place, as parts of half its size. Two change over exactly in the middle. Four have a quiet middle, and between two of them both count. */
export function meantBy(move: readonly string[], x: number, y: number): string[] {
  const [left, right, up, down] = move as [string, string, string?, string?];
  if (up === undefined || down === undefined) return [x < 0 ? left : right];
  if (Math.hypot(x, y) < 0.22) return [];
  // A thumb can't feel where straight ahead is, so that gets 60 degrees, and each way between two gets 30.
  const far = Math.hypot(x, y), least = Math.sin(Math.PI / 6);
  return [...(x / far > least ? [right] : x / far < -least ? [left] : []), ...(y / far > least ? [down] : y / far < -least ? [up] : [])];
}

/** How far the knob goes, as a part of half the size of the place, and how far a thumb has to go before it counts, as a part of that. Once it counts, it can come closer again. */
const THROW = 0.62, QUIET = 0.25, STILL = 0.15;
/** How far beyond the border to the next direction a thumb has to be, in degrees, so that it doesn't flicker on a diagonal. */
const HOLD = 8;
/** A stick under one thumb. Places are measured as for `meantBy`. */
export class Stick {
  /** Where its middle is, and where the knob is. */
  middle: Point = { x: 0, y: 0 };
  knob: Point = { x: 0, y: 0 };
  private means: readonly string[] = [];
  constructor(private readonly move: readonly string[], private readonly ways: 4 | 8) {}

  /** A thumb lands. Nothing is meant yet, because the stick comes to it. */
  land(x: number, y: number): readonly string[] {
    this.middle = { x, y };
    this.knob = { x, y };
    return (this.means = []);
  }
  /** The thumb is somewhere else. Beyond the rim the stick comes along, so that turning back is as quick as setting off. */
  slide(x: number, y: number): readonly string[] {
    const { middle, move } = this, far = Math.hypot(x - middle.x, y - middle.y), over = Math.max(0, 1 - THROW / (far || 1));
    this.knob = { x, y };
    this.middle = { x: middle.x + (x - middle.x) * over, y: middle.y + (y - middle.y) * over };
    if (far / THROW < (this.means.length > 0 ? STILL : QUIET)) return (this.means = []);
    const angle = Math.atan2(y - middle.y, x - middle.x) * 180 / Math.PI, step = 360 / this.ways, right = move[1]!, down = move[3]!, left = move[0]!, up = move[2]!;
    const around = [[right], [right, down], [down], [left, down], [left], [left, up], [up], [right, up]].filter((_, i) => this.ways === 8 || i % 2 === 0);
    const now = around.findIndex((one) => one.join() === this.means.join()), off = now < 0 ? 180 : Math.abs(((angle - now * step + 540) % 360) - 180);
    if (off > step / 2 + HOLD) this.means = around[(Math.round(angle / step) + this.ways) % this.ways]!;
    return this.means;
  }
  lift(): void {
    this.middle = this.knob = { x: 0, y: 0 };
    this.means = [];
  }
}

/** Where the four in the diamond are, from its middle, as parts of half its size. One alone is in the middle. */
export const diamond: Partial<Record<Spot, readonly [x: number, y: number]>> = { PadSouth: [0, 0.64], PadEast: [0.64, 0], PadWest: [-0.64, 0], PadNorth: [0, -0.64] };

/** Which of the buttons in the diamond a thumb means: the nearest one, if it is near enough. */
export function buttonAt<Button extends { at: Spot }>(buttons: readonly Button[], x: number, y: number): Button | undefined {
  if (buttons.length === 1) return Math.hypot(x, y) < 1.2 ? buttons[0] : undefined;
  const far = ({ at }: Button) => Math.hypot(x - diamond[at]![0], y - diamond[at]![1]), [near] = [...buttons].sort((a, b) => far(a) - far(b));
  return near && far(near) < 0.62 ? near : undefined;
}

export interface Layout {
  /** Sideways the picture takes all the room there is, and the places for the thumbs are beside it. Where that is too narrow they lie over its edges, as little as possible, and it can be seen through them. Upright they are below the picture. */
  over: boolean;
  /** The picture. */
  width: number;
  /** The height of what is below the picture. */
  room: number;
  /** How large the place for each thumb is, and how far from the edge of the screen. */
  size: number;
  from: number;
}
/** Smaller than this, a thumb can't find the buttons. */
const LEAST = 116;
const GAP = 12;

/** Where the places for the thumbs go. `extra` is the height that buttons above them need, and `edge` what the round corners or the camera of a phone take at a side. */
export function layoutFor(width: number, height: number, ratio: number, extra = 0, edge = 0): Layout {
  if (width > height) {
    const picture = Math.min(width, height * ratio), beside = (width - picture) / 2 - edge;
    const size = Math.min(Math.max(beside - 8, LEAST), Math.max(120, Math.min(height * 0.48, 200)), width * 0.32, height * 0.7);
    return { over: true, width: picture, room: 0, size, from: edge + Math.max(4, (beside - size) / 2) };
  }
  const wanted = Math.min(width * 0.44, 200) + extra + 24, room = Math.min(wanted, Math.max(height - width / ratio, height * 0.4));
  return { over: false, width: Math.min(width, (height - room) * ratio), room, size: room - extra - 24, from: GAP + edge };
}
