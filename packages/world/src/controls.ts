import { Emitter, type KeyInput, type Point } from "@lasse-engine/core";
import type { Entry } from "./recording";

/** Where keys come from: a keyboard, or a test that plays. `actions` names what can be pressed. */
export type Keys = Pick<KeyInput<string>, "isDown" | "on"> & { readonly actions?: readonly string[] };

/** Where taps come from: a picture on a page, or a test. */
export interface Taps { on(what: "tap", listener: (at: Point) => void): unknown }

/** Where a mouse points: a place on the screen, or nothing. */
export interface Points { on(what: "point", listener: (at: Point | undefined) => void): unknown }

/**
 * The keys as a game sees them. They only change between two steps, so the same steps with the same keys always give the same game. Everything that reaches the game
 * is written down here, and a recording comes back in the same way.
 */
export class Controls extends Emitter<{ press: string }> {
  readonly entries: Entry[] = [];
  private readonly held = new Set<string>();
  private readonly known: Set<string>;
  private pressed: string[] = [];
  private waiting: readonly Entry[] = [];
  /** The step that is running, or the next one. */
  private step = 0;

  /** Where someone tapped in this step, on the screen. */
  tapped: Point[] = [];
  private taps: Point[] = [];
  /** Where the mouse is now. Only what the world makes of it is written down, and not every small move. */
  pointer: Point | undefined;

  constructor(private readonly source: Keys, taps?: Taps, points?: Points, replay?: readonly Entry[]) {
    super();
    this.known = new Set(source.actions);
    this.waiting = replay ?? [];
    this.replaying = replay !== undefined;
    source.on("press", (action) => void (this.replaying || this.pressed.push(action)));
    taps?.on("tap", ({ x, y }) => void (this.replaying || this.taps.push({ x: Math.round(x), y: Math.round(y) })));
    points?.on("point", (at) => void (this.pointer = at && { x: Math.round(at.x), y: Math.round(at.y) }));
  }

  /** While it is, only the recording counts, and the real keys don't. */
  replaying: boolean;

  isDown(action: string): boolean {
    // A source that doesn't name its actions: they are found out when a script asks.
    if (!this.known.has(action) && !this.replaying) {
      this.known.add(action);
      this.set(action, this.source.isDown(action));
    }
    return this.held.has(action);
  }

  /** Takes in what is new for this step. Gives what was pressed. */
  begin(step: number): string[] {
    this.step = step;
    this.tapped = this.taps;
    this.taps = [];
    if (this.replaying) this.tapped = this.take("tap").map(([, , at]) => ({ x: (at as [number, number])[0], y: (at as [number, number])[1] }));
    for (const { x, y } of this.tapped) this.entries.push([step, "tap", [x, y]]);
    if (this.replaying) {
      const presses: string[] = [];
      for (const entry of this.take("down", "up", "press")) {
        if (entry[1] === "press") {
          presses.push(entry[2] as string);
          this.entries.push(entry);
        } else this.set(entry[2] as string, entry[1] === "down");
      }
      return presses;
    }
    for (const action of this.known) this.set(action, this.source.isDown(action));
    const presses = this.pressed;
    this.pressed = [];
    for (const action of presses) this.entries.push([step, "press", action]);
    return presses;
  }

  /** From now on, whatever comes belongs to the next step. */
  end(): void {
    this.step++;
  }

  /** What the recording has for this step, of these kinds. */
  take(...kinds: Entry[1][]): Entry[] {
    const now = this.waiting.filter(([step, what]) => step === this.step && kinds.includes(what));
    if (now.length > 0) this.waiting = this.waiting.filter((entry) => !now.includes(entry));
    return now;
  }

  write(what: "seconds" | "change" | "point", data: Entry[2]): void {
    this.entries.push([this.step, what, data] as Entry);
  }

  private set(action: string, down: boolean): void {
    if (this.held.has(action) === down) return;
    if (down) this.held.add(action);
    else this.held.delete(action);
    this.entries.push([this.step, down ? "down" : "up", action]);
  }
}
