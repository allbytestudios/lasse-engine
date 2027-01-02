/** How something gets from one value to another: evenly, starting slowly, ending slowly, or both. */
export type Curve = "even" | "slow-start" | "slow-end" | "smooth";

const curves: Record<Curve, (part: number) => number> = {
  "even": (part) => part,
  "slow-start": (part) => part * part,
  "slow-end": (part) => part * (2 - part),
  "smooth": (part) => part * part * (3 - 2 * part),
};

/** The names of what is a number in something. */
export type Numbers<Of> = { [Key in keyof Of as Of[Key] extends number ? Key : never]?: number };

export interface TweenOptions {
  /** Default `smooth`. */
  curve?: Curve;
  /**
   * Calls when it is over, with whether it got there. `arrived` is false when something else took over all of it, or when what it changes was removed: with `replaced`, in the next step.
   * So whoever waits for it never waits for ever. Not when it is cancelled, or when whoever began it was removed.
   */
  then?(arrived: boolean, replaced?: boolean): void;
}

interface Tween {
  owner: unknown;
  target: Record<string, unknown>;
  values: { key: string; from: number; to: number }[];
  passed: number;
  seconds: number;
  curve: (part: number) => number;
  then: TweenOptions["then"];
}

/** Changes numbers bit by bit in the time of the game, such as where something is or how much of it can be seen. */
export class Tweens {
  private running: Tween[] = [];
  /** Who has to hear that something won't arrive any more. Not at once, because that could be in the middle of a removal. */
  private late: { owner: unknown; call: () => void }[] = [];
  /** While one says that it is there: how long ago in this step that was. What it starts goes on from then, so nothing is lost between two in a row. */
  private over = 0;

  /** The last one that is asked for a value is the one that changes it. Gives a function that cancels it, and then the values stay as they are at that moment. */
  add<Target extends object>(owner: unknown, target: Target, to: Numbers<Target>, seconds: number, { curve = "smooth", then }: TweenOptions = {}): () => void {
    if (!(seconds >= 0 && seconds < Infinity)) throw new Error(`a change can't take ${seconds} seconds`);
    if (!Object.hasOwn(curves, curve)) throw new Error(`there is no curve "${curve}". There is ${Object.keys(curves).join(", ")}`);
    const thing = target as Record<string, unknown>;
    const values = Object.entries(to as Record<string, number>).map(([key, value]) => {
      const from = thing[key];
      if (typeof from !== "number") throw new Error(`"${key}" isn't a number that can be changed`);
      if (!Number.isFinite(value)) throw new Error(`"${key}" can't become ${value}`);
      return { key, from, to: value };
    });
    for (const other of this.running) if (other.target === thing) other.values = other.values.filter(({ key }) => !values.some((mine) => mine.key === key));
    this.lose((other) => other.values.length === 0);
    const tween: Tween = { owner, target: thing, values, passed: this.over, seconds, curve: curves[curve], then };
    this.running.push(tween);
    return () => void (this.running = this.running.filter((other) => other !== tween));
  }

  /** Cancels all of one owner, such as a script that is removed, and all that change a node that is removed. */
  cancel(ownerOrTarget: unknown): void {
    this.running = this.running.filter(({ owner }) => owner !== ownerOrTarget);
    this.late = this.late.filter(({ owner }) => owner !== ownerOrTarget);
    this.lose(({ target }) => target === ownerOrTarget);
  }

  /** Calls it at the beginning of the next step, unless its owner is removed before. */
  soon(owner: unknown, call: () => void): void { this.late.push({ owner, call }); }
  /** For the world: whoever would still hear of something was in a room that is gone. */
  forget(): void { this.late = []; }

  private lose(isIt: (tween: Tween) => boolean): void {
    const { running } = this;
    this.running = running.filter((tween) => !isIt(tween));
    for (const { owner, then } of running.filter(isIt)) if (then) this.soon(owner, () => then(false, true));
  }

  /** With `isIts` only those of some owners go on. */
  advance(dt: number, isIts: (owner: unknown) => boolean = () => true): void {
    for (const one of this.late.filter(({ owner }) => isIts(owner))) {
      // The one before it may have removed its owner.
      if (!this.late.includes(one)) continue;
      this.late = this.late.filter((other) => other !== one);
      one.call();
    }
    for (const tween of [...this.running]) {
      // One that ended before it may have cancelled it.
      if (!this.running.includes(tween) || !isIts(tween.owner)) continue;
      tween.passed += dt;
      const done = tween.passed >= tween.seconds - 1e-9, part = done ? 1 : tween.curve(tween.passed / tween.seconds);
      for (const { key, from, to } of tween.values) tween.target[key] = done ? to : from + (to - from) * part;
      if (!done) continue;
      this.running = this.running.filter((other) => other !== tween);
      this.over = Math.max(0, tween.passed - tween.seconds);
      try {
        tween.then?.(true);
      } finally {
        this.over = 0;
      }
    }
  }
}
