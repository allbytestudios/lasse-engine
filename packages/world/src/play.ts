import { deviceOf, Emitter, KeyMap, type Point } from "@lasse-engine/core";
import { Grid, type Square } from "./board";
import type { CodeKeys } from "./controls";
import { defaultKeys, usualFor } from "./default-keys";
import { Button } from "./interface";
import { lookAt, lookInside, pathOf, type Inside, type Look } from "./look";
import type { Change, Recording } from "./recording";
import { World, type WorldOptions } from "./world";

export interface PlayOptions extends Omit<WorldOptions, "keys" | "taps" | "points"> {
  /** What can be pressed. The default is walking and `use`. */
  actions?: readonly string[];
  /** What the player chose in place of the usual keys: `world.keyMap.chosen` from another time. */
  chosenKeys?: unknown;
}

/** Something wasn't as a test expected. It says when and where, and brings the recording along, so that the game can be watched up to there. */
export class PlayError extends Error {
  override readonly name = "PlayError";
  constructor(message: string, readonly look: Look, readonly recording: Recording) {
    super(`${message} (step ${look.step}, ${look.time} s, in "${look.room}"${look.player ? `, player at ${look.player.x}, ${look.player.y}` : ""})`);
  }
}

/** The steps have the length that a game has on a page. */
const STEP = 1 / 60;

/**
 * Plays a game from a script, without a page or pictures and as fast as it can. It presses the same keys as a person, so what it can't do, a player can't do either.
 * Only `prepare` sets something without playing.
 */
export class Play {
  private readonly held = new Set<string>();
  private readonly pressed = new Emitter<{ press: string }>();
  private readonly taps = new Emitter<{ tap: Point; point: Point | undefined }>();
  world!: World;

  private readonly named = new Emitter<{ code: string }>();
  private readonly codes: { -readonly [Key in keyof CodeKeys]: CodeKeys[Key] };

  private constructor(private readonly actions: readonly string[], chosenKeys?: unknown) {
    this.codes = { map: new KeyMap(usualFor(actions), chosenKeys), device: "keyboard", catching: false, on: this.named.on.bind(this.named) };
  }

  static async start({ actions = Object.keys(defaultKeys), chosenKeys, ...options }: PlayOptions): Promise<Play> {
    const play = new Play(actions, chosenKeys), { held, pressed, taps } = play;
    play.world = await World.open({ screen: { width: 800, height: 600 }, ...options, taps, points: taps, keys: { actions, isDown: (action) => held.has(action), on: pressed.on.bind(pressed), codes: play.codes } });
    return play;
  }

  /** Presses a key for a moment, and lets the game react to it. */
  press(action: string): void {
    this.down(action);
    this.step();
    this.held.delete(action);
  }

  /** Presses a key or button by its own name, such as `KeyK` or `PadSouth`, as a player would: for who asked for one, or for what it does. */
  pressCode(code: string): void {
    this.codes.device = deviceOf(code);
    if (this.codes.catching) {
      this.named.emit("code", code);
      return this.step();
    }
    const does = this.codes.map.usedBy(code);
    for (const action of does) this.down(action);
    this.step();
    for (const action of does) this.held.delete(action);
  }

  /** Taps a place on the screen, and lets the game react to it. */
  tap(x: number, y: number): void {
    this.taps.emit("tap", { x, y });
    this.step();
  }

  /** Points at a place on the screen with a mouse, or with nothing takes it away. */
  point(x?: number, y = 0): void {
    this.taps.emit("point", x === undefined ? undefined : { x, y });
    this.step();
  }

  /** Taps a square of a board, by the name of the board. It has to be on the screen. */
  tapSquare(grid: string, square: Square): void {
    const at = this.world.spotOn(this.world.root.find(grid, Grid), square);
    if (!at) this.fail(`The square ${square.join(", ")} of "${grid}" can't be tapped now`);
    this.tap(at.x, at.y);
  }

  /** Taps a button, by its words or by its name with the names of what it is in. It has to be where a player could tap it. */
  tapOn(button: string): void {
    const { world } = this, { view: { x, y, zoom }, screen: { width, height } } = world;
    const all = world.interface.flatMap(({ node, ...place }) => (node instanceof Button ? [{ ...place, node, path: pathOf(node) }] : []));
    const found = all.filter(({ node, path }) => node.text === button || path === button || node.name === button);
    if (found.length !== 1) this.fail(`There ${found.length === 0 ? "is no" : `are ${found.length} of the`} button "${button}". There is ${all.map(({ node, path }) => `"${node.text}" (${path})`).join(", ") || "none"}`);
    const [{ node, ...place }] = found as [typeof found[number]], at = { x: width / 2 + (place.x - x) * zoom, y: height / 2 + (place.y - y) * zoom };
    if (!node.enabled) this.fail(`The button "${button}" is off`);
    if (!world.hears(node)) this.fail(`The button "${button}" can't be tapped now: ${world.menu ? `the menu "${world.menu.node.name}" is open` : world.keysOf}`);
    if (at.x < 0 || at.y < 0 || at.x > width || at.y > height) this.fail(`The button "${button}" isn't on the screen`);
    const top = world.buttonAt(at);
    if (top !== node) this.fail(`The button "${button}" is behind "${top?.text}"`);
    this.tap(at.x, at.y);
  }

  /** Holds keys down for some seconds, or until something is so. Then it lets go. */
  hold(actions: string | readonly string[], how: number | { until(): boolean; what: string; within?: number }): void {
    const now = [actions].flat();
    for (const action of now) this.down(action);
    try {
      if (typeof how === "number") this.wait(how);
      else this.until(how.what, how.until, how.within);
    } finally {
      for (const action of now) this.held.delete(action);
    }
  }

  /** Lets this many seconds of the game pass. */
  wait(seconds: number): void {
    for (let left = Math.round(seconds / STEP); left > 0; left--) this.step();
  }

  /** Lets the game go on until something is so. After `within` seconds of the game it gives up. */
  until(what: string, isSo: () => boolean, within = 10): void {
    for (let left = Math.round(within / STEP); !isSo(); left--) {
      if (left <= 0) this.fail(`After ${within} seconds still not: ${what}`);
      this.step();
    }
  }

  /** What a player could see now. */
  look(): Look { return lookAt(this.world); }
  /** Everything in the game, also what a player can't know. */
  inside(): Inside[] { return lookInside(this.world); }

  check(what: string, isSo: boolean): void {
    if (!isSo) this.fail(`Not so: ${what}`);
  }

  /** Sets something without playing, such as where the player stands. The recording shows it. */
  prepare(change: Change): void { this.world.prepare(change); }

  /** Everything so far, to play it again or to watch it with `showGame`. */
  get recording(): Recording { return this.world.recording; }

  private step(): void { this.world.update(STEP); }

  private down(action: string): void {
    if (!this.actions.includes(action)) throw new Error(`there is no key for "${action}". There is ${this.actions.map((known) => `"${known}"`).join(", ")}`);
    if (this.held.has(action)) return;
    this.held.add(action);
    this.pressed.emit("press", action);
  }

  private fail(message: string): never { throw new PlayError(message, this.look(), this.recording); }
}
