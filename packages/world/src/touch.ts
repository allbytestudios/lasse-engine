import { Emitter } from "@lasse-engine/core";

/** What a game shows on a touch screen for the thumbs. */
export interface TouchFile {
  /** What one thumb does: two actions beside each other, such as `["left", "right"]`, or four, in the order left, right, up, down. Sliding goes from one to the other. */
  move?: readonly string[];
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
export interface Places { move: readonly string[]; buttons: readonly { does: readonly string[]; text?: string; at: Spot }[] }

/** What a game has if it doesn't say: nothing, unless someone walks in it. A button without a place goes where its action is on a gamepad, or to the first place that is free. */
export function touchFor(given: TouchFile | false | undefined, actions: readonly string[], walks: boolean, codes: (action: string) => readonly string[] = () => []): Places | undefined {
  if (given === false || (!given && !walks)) return undefined;
  const all = (does: string | readonly string[]) => (typeof does === "string" ? [does] : does), has = (action: string) => actions.includes(action), way = ["left", "right", "up", "down"];
  const { move = [], buttons = [] }: TouchFile = given ?? { move: way.every(has) ? way : [], buttons: ["use", "cancel"].filter(has).map((does) => ({ does })) };
  if (![0, 2, 4].includes(move.length)) throw new Error(`touch, move: expected two actions (left, right) or four (left, right, up, down), not ${move.length}`);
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
  return move.length + placed.length === 0 ? undefined : { move, buttons: placed };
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
