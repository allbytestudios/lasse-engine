/**
 * Something that a story waits for: a number of seconds, something that calls `then` when it is over, or several at once.
 * What it gives is a function that cancels it, as `after`, `tween`, `talk` and `Walk.to` do.
 */
export type Wait = number | ((then: (result?: any) => void) => (() => void) | void) | readonly Wait[];
/** The steps of a story. Each `yield` waits, and gives what the step ended with, such as the answer in a conversation. */
export type Steps = Generator<Wait, void, any>;

export interface StoryOptions {
  /** The player can go on walking and using things meanwhile. Without it, all keys belong to the story, as in a conversation. */
  free?: boolean;
  /** Calls when it is over. Not when it is cancelled. */
  then?(): void;
}

interface Running {
  owner: unknown;
  free: boolean;
  steps: Steps;
  /** Its own code is running right now. */
  inside: boolean;
  cancel: (() => void) | undefined;
  over: boolean;
  /** Gives the keys back. */
  release(): void;
}

/** What stories wait with. Whatever ends without an answer can see here that nobody but a story would hear of it. */
export const waits = new WeakSet<object>();

/** What happens step by step, such as two people who meet and talk. It takes the time of the game, so it stands still when the game does. */
export class Stories {
  private running: Running[] = [];

  /** `after` waits for some seconds, in the time of the game. `takeKeys` takes the keys from the player, and gives a function that gives them back. */
  constructor(private readonly after: (seconds: number, call: () => void) => () => void, private readonly takeKeys: () => () => void) {}

  /** Whether one of them keeps the player from doing something. */
  get open(): boolean { return this.running.some(({ free }) => !free); }

  /** For the scripts: see `Script.story`. */
  start(owner: unknown, steps: Steps, { free = false, then }: StoryOptions = {}): () => void {
    const story: Running = { owner, free, steps, inside: false, cancel: undefined, over: false, release: free ? () => {} : this.takeKeys() };
    this.running.push(story);
    const go = (result: unknown): void => {
      // A step that is over at once doesn't call the next one from inside it, so a story can have any number of them.
      for (let more = true; more && !story.over;) {
        more = false;
        let step: IteratorResult<Wait, void>;
        story.inside = true;
        try {
          step = steps.next(result);
        } catch (error) {
          this.end(story);
          throw error;
        } finally {
          story.inside = false;
        }
        // It has cancelled itself, such as by removing its own node.
        if (story.over) return void steps.return();
        if (step.done) {
          this.end(story);
          then?.();
          return;
        }
        let inside = true;
        story.cancel = undefined;
        let cancel: () => void;
        try {
          cancel = this.wait(step.value, (given) => {
            if (story.over) return;
            result = given;
            if (inside) more = true;
            else go(given);
          });
        } catch (error) {
          this.stop(story);
          throw error;
        }
        inside = false;
        if (story.over) cancel();
        else if (!more) story.cancel = cancel;
      }
    };
    go(undefined);
    return () => this.stop(story);
  }

  /** Cancels all of one owner, such as a script that is removed. */
  cancel(owner: unknown): void {
    for (const story of this.running.filter((one) => one.owner === owner)) this.stop(story);
  }

  private stop(story: Running): void {
    if (story.over) return;
    this.end(story);
    story.cancel?.();
    // What it has in "finally" still happens.
    if (!story.inside) story.steps.return();
  }

  private end(story: Running): void {
    story.over = true;
    story.release();
    this.running = this.running.filter((other) => other !== story);
  }

  /** Waits for one thing outside a story, and gives a function that cancels it. */
  wait(step: Wait, done: (result?: unknown) => void): () => void {
    let over = false;
    const once = (result?: unknown) => {
      if (over) return;
      over = true;
      done(result);
    };
    waits.add(once);
    if (typeof step === "number") return this.after(step, once);
    if (typeof step === "function") return step(once) ?? (() => {});
    if (!Array.isArray(step)) throw new Error("a story can wait for seconds, for a function that calls what it is given, or for a list of them");
    const results: unknown[] = step.map(() => undefined);
    let left = step.length;
    if (left === 0) once(results);
    const cancels = (step as readonly Wait[]).map((one, i) => this.wait(one, (result) => {
      results[i] = result;
      if (--left === 0) once(results);
    }));
    return () => {
      over = true;
      for (const cancel of cancels) cancel();
    };
  }
}
