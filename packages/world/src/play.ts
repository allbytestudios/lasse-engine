import { Emitter } from "@lasse-engine/core";
import { defaultKeys } from "./default-keys";
import { lookAt, lookInside, type Inside, type Look } from "./look";
import type { Change, Recording } from "./recording";
import { World, type WorldOptions } from "./world";

export interface PlayOptions extends Omit<WorldOptions, "keys"> {
  /** What can be pressed. The default is walking and `use`. */
  actions?: readonly string[];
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
  world!: World;

  private constructor(private readonly actions: readonly string[]) {}

  static async start({ actions = Object.keys(defaultKeys), ...options }: PlayOptions): Promise<Play> {
    const play = new Play(actions), { held, pressed } = play;
    play.world = await World.open({ screen: { width: 800, height: 600 }, ...options, keys: { actions, isDown: (action) => held.has(action), on: pressed.on.bind(pressed) } });
    return play;
  }

  /** Presses a key for a moment, and lets the game react to it. */
  press(action: string): void {
    this.down(action);
    this.step();
    this.held.delete(action);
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
