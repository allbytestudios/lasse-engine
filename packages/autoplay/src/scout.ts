// What Autoplay remembers of a game while it plays: what it saw and tried, and which door leads where. It learns only from what a player can notice.
import type { Action, Can, Entry, Sight } from "@lasse-engine/interface";
import type { Suspect } from "./suspect";

export const nameOf = ({ thing, does }: Can) => `${thing}, ${does}`;
/** What can be done now, and can be reached. */
export const possibleIn = ({ can }: Sight): Can[] => can.filter(({ now, way }) => now === true && way === true);

/** What to do, and under which name it is remembered. */
export interface Idea { command: Action; key?: string }

/** So many lines in a row that were all said before. */
const SAID_BEFORE = 40;
export const endlessTalk: Suspect = { layer: "game", because: "its conversation begins again by itself", check: "Read it on by hand, with each answer once" };

export class Scout {
  private readonly tries = new Map<string, number>();
  readonly offers = new Map<string, { room: string; why: string | undefined; far: boolean }>();
  /** Where something led to. */
  readonly leads = new Map<string, string>();
  readonly rooms = new Set<string>();
  readonly lines = new Set<string>();
  private readonly visits = new Map<string, number>();
  private here: string | undefined;
  private clock = 0;
  private repeated = 0;
  private state: number;

  constructor(seed: number) { this.state = seed >>> 0; }

  /** How much it knows. It only grows, so the same number means that nothing new came. */
  get known(): number { return this.offers.size + this.lines.size + this.rooms.size; }
  /** How many different things were tried. */
  get triedAll(): number { return this.tries.size; }
  tried(key: string): number { return this.tries.get(key) ?? 0; }
  tryOut(key: string): void { this.tries.set(key, this.tried(key) + 1); }

  /** A number from 0 up to 1, the same ones for the same seed. */
  private chance(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }
  /** Gives what was done least. Among those, chance decides. */
  least<T>(all: readonly T[], keyOf: (one: T) => string): T | undefined {
    const fewest = Math.min(...all.map((one) => this.tried(keyOf(one)))), among = all.filter((one) => this.tried(keyOf(one)) === fewest);
    return among[Math.floor(this.chance() * among.length)];
  }

  /** Remembers what can be seen now. */
  see({ room, state, can }: Sight): void {
    this.rooms.add(room);
    if (room !== this.here) this.visits.set((this.here = room), ++this.clock);
    if (state.keys !== "player") return;
    for (const one of can) {
      const key = `${room}: ${nameOf(one)}`, why = one.now !== true ? one.now : one.way === true || one.near ? undefined : String(one.way ?? "nobody knows whether there is a way");
      // What could be reached once is fine, also when something is in the way later.
      const was = this.offers.get(key);
      this.offers.set(key, { room, why, far: (was?.far ?? true) && one.now === true && why !== undefined });
    }
  }

  /** Remembers what was said. It gives a sentence about it if a conversation goes round in a circle. */
  hear(entries: readonly Entry[], { says, state }: Sight): string | undefined {
    for (const entry of entries) {
      if (!("happened" in entry) || entry.happened !== "says") continue;
      this.repeated = this.lines.has(entry.text) ? this.repeated + 1 : 0;
      this.lines.add(entry.text);
    }
    if (state.keys !== "talk") this.repeated = 0;
    return this.repeated > SAID_BEFORE ? `"${says?.text ?? ""}" and what was said before it come again and again` : undefined;
  }

  /** Rooms where something was seen that was never done, and could be. */
  get open(): Set<string> { return new Set([...this.offers].filter(([key, { why }]) => why === undefined && this.tried(key) === 0).map(([, { room }]) => room)); }

  /** The first door of the shortest known way to one of these rooms, and how many doors it has. */
  toward({ room: from }: Sight, wanted: (room: string) => boolean, can: readonly Can[]): { door: Can; doors: number } | undefined {
    const seen = new Set([from]);
    let now = can.flatMap((door) => { const room = this.leads.get(`${from}: ${nameOf(door)}`); return room === undefined ? [] : [{ door, room }]; });
    for (let doors = 1; now.length > 0; doors++) {
      const found = now.find(({ room }) => wanted(room));
      if (found) return { door: found.door, doors };
      now = now.filter(({ room }) => !seen.has(room) && seen.add(room)).flatMap(({ door, room }) => [...this.leads].filter(([key]) => this.offers.get(key)?.room === room).map(([, next]) => ({ door, room: next })));
    }
    return undefined;
  }

  /** Something in the room that it hasn't done, or the way to a room where there is something. Without either, what it did least. */
  explore(sight: Sight): Idea | undefined {
    const { room } = sight, possible = possibleIn(sight), keyOf = (one: Can) => `${room}: ${nameOf(one)}`;
    const fresh = possible.filter((one) => this.tried(keyOf(one)) === 0), { open } = this, known = fresh.length === 0 ? this.toward(sight, (one) => open.has(one), possible)?.door : undefined;
    return this.use(room, known ?? this.least(fresh.length > 0 ? fresh : possible, keyOf));
  }

  /** Goes round through the rooms that it knows, to the one that it hasn't been in for the longest time. */
  roam(sight: Sight, rooms?: readonly string[]): Idea | undefined {
    const all = [...new Set(this.leads.values())].filter((room) => room !== sight.room && (rooms?.includes(room) ?? true)).sort((a, b) => (this.visits.get(a) ?? 0) - (this.visits.get(b) ?? 0));
    for (const room of all) {
      const way = this.toward(sight, (one) => one === room, possibleIn(sight));
      if (way) return this.use(sight.room, way.door);
    }
    return undefined;
  }

  /** The next door on the way to a room. */
  go(sight: Sight, room: string): Idea | undefined { return this.use(sight.room, this.toward(sight, (one) => one === room, possibleIn(sight))?.door); }

  /** Reads on, or gives the answer that it gave least. */
  talk({ says }: Sight): Idea | undefined {
    if (!says) return undefined;
    if (!says.choices?.length || !says.whole) return { command: { do: "next" } };
    const choice = this.least(says.choices, (one) => `says ${says.text}: ${one}`)!;
    return { command: { do: "answer", choice }, key: `says ${says.text}: ${choice}` };
  }

  private use(room: string, one: Can | undefined): Idea | undefined { return one && { command: { do: "use", thing: one.thing, does: one.does }, key: `${room}: ${nameOf(one)}` }; }
}
