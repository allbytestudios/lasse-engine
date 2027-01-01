interface Timer {
  owner: unknown;
  due: number;
  /** The order in which they were made, for those that are due together. */
  id: number;
  every: number | undefined;
  /** Not before this turn, for one that waits no time at all. */
  turn: number;
  call: () => void;
}

/** Waiting in the time of the game: it stands still when the game does, and the same steps always give the same order. */
export class Timers {
  private now = 0;
  private turn = 0;
  private made = 0;
  private waiting: Timer[] = [];

  /** The time of the game, in seconds. */
  get time(): number { return this.now; }

  /** Calls once, after this many seconds. With 0 that is in the next step. Gives a function that cancels it. */
  after(seconds: number, call: () => void, owner?: unknown): () => void {
    if (!(seconds >= 0 && seconds < Infinity)) throw new Error(`a timer can't wait ${seconds} seconds`);
    return this.add(seconds, undefined, call, owner);
  }

  /** Calls again and again. When it is shorter than a step, it calls several times in one. */
  every(seconds: number, call: () => void, owner?: unknown): () => void {
    if (!(seconds >= 0.001 && seconds < Infinity)) throw new Error(`a timer can repeat every 0.001 seconds or more, not every ${seconds}`);
    return this.add(seconds, seconds, call, owner);
  }

  /** Cancels all of one owner, such as a script that is removed. */
  cancel(owner: unknown): void {
    this.waiting = this.waiting.filter((timer) => timer.owner !== owner);
  }

  /** Lets time pass, and calls what is due in the right order. */
  advance(seconds: number): void {
    const end = this.now + seconds;
    this.turn++;
    for (;;) {
      // The tolerance keeps rounding error from making it a step late.
      const at = this.waiting.findIndex(({ due, turn }) => due <= end + 1e-9 && turn <= this.turn);
      if (at < 0) break;
      const [timer] = this.waiting.splice(at, 1) as [Timer];
      this.now = Math.max(this.now, Math.min(timer.due, end)); // so that what it starts counts from when it was due
      if (timer.every !== undefined) this.insert({ ...timer, due: timer.due + timer.every });
      timer.call();
    }
    this.now = end;
  }

  /** Lets time pass only for some of them, while the game stands still. */
  hurry(seconds: number, isIts: (owner: unknown) => boolean): void {
    this.turn++;
    for (const timer of this.waiting) if (isIts(timer.owner)) timer.due -= seconds;
    this.waiting.sort((a, b) => a.due - b.due || a.id - b.id);
    for (;;) {
      const at = this.waiting.findIndex(({ due, turn, owner }) => due <= this.now + 1e-9 && turn <= this.turn && isIts(owner));
      if (at < 0) return;
      const [timer] = this.waiting.splice(at, 1) as [Timer];
      if (timer.every !== undefined) this.insert({ ...timer, due: timer.due + timer.every });
      timer.call();
    }
  }

  private add(seconds: number, every: number | undefined, call: () => void, owner: unknown): () => void {
    const timer: Timer = { owner, due: this.now + seconds, id: this.made++, every, turn: seconds === 0 ? this.turn + 1 : 0, call };
    this.insert(timer);
    return () => void (this.waiting = this.waiting.filter(({ id }) => id !== timer.id));
  }

  private insert(timer: Timer): void {
    const at = this.waiting.findIndex(({ due, id }) => due > timer.due || (due === timer.due && id > timer.id));
    this.waiting.splice(at < 0 ? this.waiting.length : at, 0, timer);
  }
}
