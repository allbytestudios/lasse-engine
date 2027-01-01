// Whose turn it is. It knows nothing of boards, and what someone does in a turn belongs to the game.

interface Entry { who: string; every: number; /** When the next turn comes. */ at: number; /** Settles who is first at the same time. */ order: number; acted: boolean; free: boolean }
/** Everything there is to know, as plain data that can be saved. */
export interface TurnsState { rounds: boolean; time: number; count: number; now?: string; entries: Entry[] }

/** The order of turns. Each one has a time between its turns, so the quick ones come more often. With `rounds`, everyone has one turn before anyone has a second. */
export class Turns {
  private state: TurnsState;

  constructor({ rounds = false }: { rounds?: boolean } = {}) { this.state = { rounds, time: 0, count: 0, entries: [] }; }

  /** Goes on from what was saved. */
  static from(saved: TurnsState): Turns {
    const turns = new Turns();
    turns.state = structuredClone(saved);
    return turns;
  }
  save(): TurnsState { return structuredClone(this.state); }

  /** Everyone who takes turns, in the order in which they came. */
  get all(): string[] { return this.state.entries.map(({ who }) => who); }
  has(who: string): boolean { return this.state.entries.some((one) => one.who === who); }
  /** Whose turn it is. Undefined before the first one, and when that one has left. */
  get now(): string | undefined { return this.state.now; }

  /** `every` is the time between two turns. The first one comes after that time, and for a newcomer in this round, so before those who had theirs. */
  add(who: string, { every }: { every: number }): void {
    if (this.has(who)) throw new Error(`"${who}" takes turns already`);
    const { state } = this;
    state.entries.push({ who, every: time(every), at: state.time + every, order: state.count++, acted: false, free: false });
  }
  remove(who: string): void {
    const { state } = this;
    this.entry(who);
    state.entries = state.entries.filter((one) => one.who !== who);
    if (state.now === who) delete state.now;
  }
  /** Makes someone quicker or slower. The turn they are waiting for moves along. */
  change(who: string, { every }: { every: number }): void {
    const one = this.entry(who), { time: now } = this.state;
    if (one.at > now) one.at = now + ((one.at - now) * time(every)) / one.every;
    one.every = time(every);
  }
  /** Lets someone wait longer for the next turn. With `ignoresRound` that turn comes at its time, even if others have had none in this round. */
  delay(who: string, by: number, { ignoresRound = false } = {}): void {
    if (!(by >= 0 && Number.isFinite(by))) throw new Error(`a delay can't be ${by}`);
    const one = this.entry(who);
    one.at += by;
    one.free = ignoresRound;
  }
  /** Puts someone before all others who wait. It gives no extra turn: with rounds, one who had a turn still waits for the next round. */
  first(who: string): void {
    const { entries } = this.state, one = this.entry(who);
    one.at = Math.min(...entries.map(({ at }) => at));
    one.order = Math.min(...entries.map(({ order }) => order)) - 1;
  }

  /** Goes on to the next turn and says whose it is. Undefined when there is nobody. */
  next(): string | undefined { return advance(this.state); }
  /** Whose turns come next, as it looks now. It changes nothing. */
  ahead(count: number): string[] {
    const copy = this.save();
    return copy.entries.length === 0 ? [] : Array.from({ length: count }, () => advance(copy)!);
  }

  private entry(who: string): Entry {
    const found = this.state.entries.find((one) => one.who === who);
    if (!found) throw new Error(`"${who}" takes no turns. There is ${this.all.map((one) => `"${one}"`).join(", ") || "nobody"}`);
    return found;
  }
}

function advance(state: TurnsState): string | undefined {
  const { entries, rounds } = state;
  if (entries.length === 0) return undefined;
  if (rounds && entries.every(({ acted }) => acted)) for (const one of entries) one.acted = false;
  const next = entries.filter(({ acted, free }) => !rounds || !acted || free).reduce((a, b) => (b.at < a.at || (b.at === a.at && b.order < a.order) ? b : a));
  state.time = Math.max(state.time, next.at);
  Object.assign(next, { at: state.time + next.every, order: state.count++, acted: true, free: false });
  return (state.now = next.who);
}

function time(every: number): number {
  if (!(every > 0 && Number.isFinite(every))) throw new Error(`the time between turns has to be above 0, not ${every}`);
  return every;
}
