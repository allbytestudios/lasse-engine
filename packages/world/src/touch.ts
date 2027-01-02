import { Emitter } from "@lasse-engine/core";

/** What a game shows on a touch screen for the thumbs. */
export interface TouchFile {
  /** What one thumb does: two actions beside each other, such as `["left", "right"]`, or four, in the order left, right, up, down. Sliding goes from one to the other. */
  move?: readonly string[];
  /** For the other thumb. Each holds its action for as long as a finger is on it. */
  buttons?: readonly { does: string; text?: string }[];
}

/** For scripts, as `world.touch`: what the controls on a touch screen look like. What they do comes as `keys`, as from a keyboard. */
export class Touch extends Emitter<{ change: void }> {
  private sides = false;
  private drawn = true;
  private readonly idle = new Set<string>();

  /** `places` is what there is on a touch screen in this game, or nothing. */
  constructor(readonly places?: Required<TouchFile>) { super(); }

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

/** What a game has if it doesn't say: nothing, unless someone walks in it. */
export function touchFor(given: TouchFile | false | undefined, actions: readonly string[], walks: boolean): Required<TouchFile> | undefined {
  if (given === false || (!given && !walks)) return undefined;
  const has = (action: string) => actions.includes(action), way = ["left", "right", "up", "down"];
  const { move = [], buttons = [] } = given ?? { move: way.every(has) ? way : [], buttons: [{ does: "use", text: "Use" }, { does: "cancel", text: "Back" }].filter(({ does }) => has(does)) };
  if (![0, 2, 4].includes(move.length)) throw new Error(`touch, move: expected two actions (left, right) or four (left, right, up, down), not ${move.length}`);
  for (const action of [...move, ...buttons.map(({ does }) => does)]) if (!has(action)) throw new Error(`touch: there is no key for "${action}". There is ${actions.map((known) => `"${known}"`).join(", ")}`);
  return move.length + buttons.length === 0 ? undefined : { move, buttons };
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

export interface Layout { below: boolean; /** The picture. */ width: number; /** The height of the places below the picture, or the width of each beside it. */ room: number }

/** Where the places for the thumbs go, so that the picture is as large as possible and never covered. */
export function layoutFor(width: number, height: number, ratio: number): Layout {
  const below = Math.min(Math.max(112, Math.min(160, height * 0.2)), height * 0.4), beside = Math.min(Math.max(112, Math.min(170, width * 0.2)), width * 0.25);
  const first = Math.min(width, (height - below) * ratio), second = Math.min(width - 2 * beside, height * ratio);
  return first >= second ? { below: true, width: first, room: below } : { below: false, width: second, room: beside };
}
