import { Emitter, type Point } from "@lasse-engine/core";
import type { Keys, Points, Taps } from "./controls";

/**
 * Who presses the keys: a person, or a program that plays. One of them has the controls at a time, and the keys of the other one don't count. The game gets both in the
 * same way and can't tell them apart.
 */
export class Hands extends Emitter<{ holder: "person" | "program" }> {
  private readonly down = new Set<string>();
  private readonly pressed = new Emitter<{ press: string }>();
  private readonly tapped = new Emitter<{ tap: Point; point: Point | undefined }>();
  private who: "person" | "program" = "person";
  /** For the game. */
  readonly keys: Keys & { readonly actions: readonly string[] };
  readonly taps: Taps = this.tapped;
  readonly points: Points = this.tapped;

  /** `actions` is everything that can be pressed. */
  constructor(readonly actions: readonly string[], person?: { keys: Keys; taps?: Taps; points?: Points }) {
    super();
    this.keys = {
      actions, isDown: (action) => (this.who === "program" ? this.down.has(action) : (person?.keys.isDown(action) ?? false)),
      on: this.pressed.on.bind(this.pressed) as Keys["on"],
    };
    person?.keys.on("press", (action) => { if (this.who === "person") this.pressed.emit("press", action as string); });
    person?.taps?.on("tap", (at) => { if (this.who === "person") this.tapped.emit("tap", at); });
    person?.points?.on("point", (at) => { if (this.who === "person") this.tapped.emit("point", at); });
  }

  get holder(): "person" | "program" { return this.who; }

  /** Gives the controls to the program or back to the person. Nothing stays pressed. */
  give(who: "person" | "program"): void {
    if (who === this.who) return;
    this.down.clear();
    this.who = who;
    this.tapped.emit("point", undefined);
    this.emit("holder", who);
  }

  /** For the program: holds exactly these keys from now on. One that wasn't held before counts as pressed. */
  hold(actions: readonly string[]): void {
    this.give("program");
    for (const action of actions) if (!this.actions.includes(action)) throw new Error(`there is no key for "${action}". There is ${this.actions.map((known) => `"${known}"`).join(", ")}`);
    for (const action of this.down) if (!actions.includes(action)) this.down.delete(action);
    for (const action of actions) {
      if (this.down.has(action)) continue;
      this.down.add(action);
      this.pressed.emit("press", action);
    }
  }

  tap(at: Point): void {
    this.give("program");
    this.tapped.emit("tap", at);
  }
}
