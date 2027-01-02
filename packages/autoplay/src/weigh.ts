// Works out the values and conditions of a plan, out of what a player sees.
import type { Entry, Playable, Sight } from "@lasse-engine/interface";
import { isValue, type Condition, type Pick, type Value } from "./plan";

interface Reported { happened: "report"; name: string; value?: unknown }
type Names = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const same = (a: unknown, b: unknown): boolean => a === b || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((one, i) => same(one, b[i])) : isObject(a) && isObject(b) && JSON.stringify(a) === JSON.stringify(b));
/** Whether something is in a list, or in a list of this list. */
const holds = (all: unknown, one: unknown): boolean => Array.isArray(all) && all.some((other) => same(other, one) || holds(other, one));
const square = (value: unknown): readonly [number, number] | undefined => (Array.isArray(value) && value.length === 2 && value.every((one) => typeof one === "number") ? (value as unknown as [number, number]) : undefined);

/** `*` takes all of a list. Whatever isn't there is left out. */
function along(from: unknown, path: readonly string[]): unknown {
  const [name, ...rest] = path;
  if (name === undefined) return from;
  if (name === "*") return Array.isArray(from) ? from.map((one) => along(one, rest)).filter((one) => one !== undefined) : undefined;
  return (isObject(from) || Array.isArray(from)) && Object.hasOwn(from, name) ? along((from as Record<string, unknown>)[name], rest) : undefined;
}

/** Something in the plan can't be worked out. `inGame` is a question whose own code stopped. */
export class Mistake extends Error { constructor(about: string, readonly inGame = false) { super(about); } }

export class Weigher {
  /** Paths that were asked for, and whether there was ever anything. */
  private readonly asked = new Map<string, boolean>();
  /** What it looked at since `forget`, for the diary. */
  private seen = new Map<string, unknown>();
  private readonly reports: Reported[] = [];
  private fresh: readonly Reported[] = [];
  sight!: Sight;

  constructor(private readonly game: Playable, private readonly dials: Names, private readonly doorsTo: (room: string) => number | undefined) {}

  hear(sight: Sight, news: readonly Entry[]): void {
    this.sight = sight;
    this.fresh = news.flatMap((entry) => ("happened" in entry && entry.happened === "report" ? [entry] : []));
    this.reports.push(...this.fresh);
  }
  forget(): void { this.seen = new Map(); }
  get saw(): Record<string, unknown> { return Object.fromEntries(this.seen); }
  /** Whether something that the plan names was there. */
  was(what: string, there: boolean): void { this.asked.set(what, (this.asked.get(what) ?? false) || there); }
  /** Paths where there never was anything: misspelled, or it never came to that. */
  get never(): string[] { return [...this.asked].filter(([, was]) => !was).map(([path]) => path); }

  async value(given: Value, names: Names = {}): Promise<unknown> {
    if (typeof given === "string") return given.startsWith("$") ? this.look(given, names) : given;
    if (typeof given !== "object") return given;
    if (Array.isArray(given)) return Promise.all(given.map((one: Value) => this.value(one, names)));
    const numbers = async (all: readonly Value[], count: (a: number, b: number) => number) => {
      const found = await Promise.all(all.map((one) => this.value(one, names)));
      return found.every((one) => typeof one === "number") ? found.reduce(count) : undefined;
    };
    if ("see" in given) return this.look(given.see, names);
    if ("dial" in given) return this.note(`dial ${given.dial}`, this.dials[given.dial]);
    if ("add" in given) return numbers(given.add, (a, b) => a + b);
    if ("minus" in given) return numbers(given.minus, (a, b) => a - b);
    if ("times" in given) return numbers(given.times, (a, b) => a * b);
    if ("divide" in given) return numbers(given.divide, (a, b) => (b === 0 ? Number.NaN : a / b));
    if ("count" in given) return (await this.those({ from: given.count, ...(given.where && { where: given.where }), ...(given.if && { if: given.if }) }, names)).length;
    if ("distance" in given) {
      const [a, b] = (await Promise.all(given.distance.map((one) => this.value(one, names)))).map(square);
      if (!a || !b) return undefined;
      const x = Math.abs(a[0] - b[0]), y = Math.abs(a[1] - b[1]);
      return given.diagonal ? Math.max(x, y) : x + y;
    }
    if ("doorsTo" in given) {
      const room = await this.value(given.doorsTo, names);
      return this.note(`doors to ${String(room)}`, room === this.sight.room ? 0 : this.doorsTo(String(room)));
    }
    if ("ask" in given) {
      const answer = await this.game.ask(given.ask, await this.fill(given.with ?? {}, names) as Record<string, unknown>);
      if (!answer.ok) throw new Mistake(`the question "${given.ask}": ${answer.about ?? "no answer"}`, answer.why === "broken");
      return answer.answer;
    }
    return this.recent(given as Extract<Value, { recent: string }>, names);
  }

  private async recent({ recent, sum, where, round, rounds = Infinity, average }: Extract<Value, { recent: string }>, names: Names): Promise<unknown> {
    const wanted = await this.fill(where ?? {}, names) as Names, begins = round === undefined ? [] : this.reports.flatMap(({ name }, i) => (name === round ? [i] : []));
    const from = begins.length > rounds ? begins[begins.length - rounds]! : 0;
    const total = this.reports.slice(from).filter(({ name, value }) => name === recent && this.fits(value, wanted)).reduce((all, { value }) => all + (Number(along(value, sum.split("."))) || 0), 0);
    return this.note(`recent ${recent}, ${sum}`, average ? total / Math.max(1, Math.min(begins.length, rounds)) : total);
  }

  async holds(given: Condition, names: Names = {}): Promise<boolean> {
    if ("all" in given) { for (const one of given.all) if (!(await this.holds(one, names))) return false; return true; }
    if ("any" in given) { for (const one of given.any) if (await this.holds(one, names)) return true; return false; }
    if ("not" in given) return !(await this.holds(given.not, names));
    if ("happened" in given) {
      const wanted = await this.fill(given.where ?? {}, names) as Names;
      return this.fresh.some(({ name, value }) => name === given.happened && this.fits(value, wanted));
    }
    const { is, isNot, over, under, atLeast, atMost, in: within, notIn, ...plain } = given as { value?: Value } & Record<string, Value | undefined>;
    const own = await this.value(plain.value ?? (plain as unknown as Value), names), other = (one: Value) => this.value(one, names);
    const number = async (one: Value | undefined, test: (a: number, b: number) => boolean) => {
      if (one === undefined) return true;
      const that = await other(one);
      return typeof own === "number" && typeof that === "number" && test(own, that);
    };
    if ([is, isNot, over, under, atLeast, atMost, within, notIn].every((one) => one === undefined)) return Array.isArray(own) ? own.length > 0 : Boolean(own);
    return (is === undefined || (own !== undefined && same(own, await other(is)))) && (isNot === undefined || !same(own, await other(isNot)))
      && (await number(over, (a, b) => a > b)) && (await number(under, (a, b) => a < b)) && (await number(atLeast, (a, b) => a >= b)) && (await number(atMost, (a, b) => a <= b))
      && (within === undefined || holds(await other(within), own)) && (notIn === undefined || !holds(await other(notIn), own));
  }

  /** The best one, or nothing. */
  async pick(given: Pick, names: Names): Promise<unknown> {
    const all = await this.those(given, names), { least, most, score } = given;
    if (least === undefined && most === undefined && score === undefined) return all[0];
    let best: unknown, highest = -Infinity;
    for (const it of all) {
      const own = { ...names, it };
      let points = 0;
      for (const { weight, if: when, value } of score ?? []) {
        if (when && !(await this.holds(when, own))) continue;
        const worth = value === undefined ? 1 : await this.value(value, own), by = await this.value(weight, own);
        if (typeof worth === "number" && typeof by === "number") points += worth * by;
      }
      if (!score) {
        const found = await this.value((least ?? most)!, own);
        if (typeof found !== "number") continue;
        points = least === undefined ? found : -found;
      }
      if (points > highest) [best, highest] = [it, points];
    }
    return best;
  }

  private async those({ from, where, if: when }: Pick, names: Names): Promise<unknown[]> {
    const all = await this.value(from, names), wanted = await this.fill(where ?? {}, names) as Names, found: unknown[] = [];
    for (const it of Array.isArray(all) ? all : []) if (this.fits(it, wanted) && (!when || (await this.holds(when, { ...names, it })))) found.push(it);
    return found;
  }

  /** The same with everything in it worked out. */
  async fill(given: unknown, names: Names): Promise<unknown> {
    if (isValue(given) || (typeof given === "string" && given.startsWith("$"))) {
      const found = await this.value(given, names);
      if (found === undefined) throw new Mistake(`${typeof given === "string" ? given : JSON.stringify(given)} gave nothing`);
      return found;
    }
    if (Array.isArray(given)) return Promise.all(given.map((one) => this.fill(one, names)));
    if (isObject(given)) return Object.fromEntries(await Promise.all(Object.entries(given).map(async ([key, one]) => [key, await this.fill(one, names)] as const)));
    return given;
  }

  private fits(one: unknown, wanted: Names): boolean { return Object.entries(wanted).every(([key, value]) => same(along(one, key.split(".")), value)); }
  private look(path: string, names: Names): unknown {
    const [begin, ...rest] = path.split("."), found = begin!.startsWith("$") ? along(names[begin!.slice(1)], rest) : along(this.sight, [begin!, ...rest]);
    this.was(path, found !== undefined && !(path.includes("*") && Array.isArray(found) && found.length === 0));
    return path.startsWith("$it") ? found : this.note(path, found);
  }
  private note<T>(what: string, value: T): T {
    this.seen.set(what, value);
    return value;
  }
}
