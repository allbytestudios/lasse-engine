import { deviceOf, Emitter, KeyMap, type Device, type Point } from "@lasse-engine/core";
import { usualFor } from "./default-keys";
import type { CodeKeys, Keys, Points, Taps } from "./controls";

/**
 * Who presses the keys: a person, or a program that plays. One of them has the controls at a time, and the keys of the other one don't count. The game gets both in the
 * same way and can't tell them apart.
 */
export class Hands extends Emitter<{ holder: "person" | "program" }> {
  private readonly down = new Set<string>();
  private readonly pressed = new Emitter<{ press: string }>();
  private readonly tapped = new Emitter<{ tap: Point; point: Point | undefined }>();
  private readonly named = new Emitter<{ code: string }>();
  private catching = false;
  private device: Device = "keyboard";
  private who: "person" | "program" = "person";
  /** For the game. */
  readonly keys: Keys & { readonly actions: readonly string[] };
  readonly taps: Taps = this.tapped;
  readonly points: Points = this.tapped;

  /** `actions` is everything that can be pressed. */
  constructor(readonly actions: readonly string[], person?: { keys: Keys; taps?: Taps; points?: Points }) {
    super();
    const hands = this, codes = person?.keys.codes;
    const both: CodeKeys = {
      map: codes?.map ?? new KeyMap(usualFor(actions)),
      get device() { return hands.who === "person" && codes ? codes.device : hands.device; },
      get catching() { return hands.catching; },
      set catching(value) {
        hands.catching = value;
        if (codes) codes.catching = value;
      },
      on: this.named.on.bind(this.named) as CodeKeys["on"],
    };
    codes?.on("code", (code) => { if (this.who === "person") this.named.emit("code", code); });
    this.keys = {
      codes: both, actions, isDown: (action) => (this.who === "program" ? this.down.has(action) : (person?.keys.isDown(action) ?? false)),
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

  /** For the program: a key or button by its own name, such as `KeyK`, while the game waits for one (`world.asksForKey`). */
  code(code: string): void {
    this.give("program");
    if (!this.catching) throw new Error("the game isn't waiting for a key");
    this.device = deviceOf(code);
    this.named.emit("code", code);
  }

  tap(at: Point): void {
    this.give("program");
    this.tapped.emit("tap", at);
  }
}
