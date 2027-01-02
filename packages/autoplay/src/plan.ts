// The data that Autoplay plays with: what it goes for, how it fights, and in which style. It comes from outside, and nothing in here knows a game or a kind of game.
import type { Action } from "@lasse-engine/interface";

type Simple = number | string | boolean;
/**
 * Something that can be worked out from what a player sees. A text that begins with `$` is something that was picked, such as `$foe.name`. What isn't there gives nothing,
 * and nothing is never more, less or equal to anything.
 */
export type Value = Simple | readonly Value[]
  /** A path in what `look` gives, such as `views.fight.turn`. A `*` takes all of a list: `views.fight.fighters.*.name`. */
  | { see: string }
  /** A setting of the play style. */
  | { dial: string }
  | { add: readonly Value[] } | { minus: readonly [Value, Value] } | { times: readonly Value[] } | { divide: readonly [Value, Value] }
  /** How many there are in a list. `where` and `if` leave some out, as in `Pick`. */
  | { count: Value; where?: Readonly<Record<string, Value>>; if?: Condition }
  /** How many squares two squares are apart, along columns and rows. With `diagonal`, a step can also go across a corner. */
  | { distance: readonly [Value, Value]; diagonal?: boolean }
  /** How many doors a room is away, as far as it knows the way. */
  | { doorsTo: Value }
  /** What the game answers to one of its questions. */
  | { ask: string; with?: Readonly<Record<string, Value>> }
  /** Adds up a number out of what the game reported, such as the damage of each `hit`. `rounds` only counts since so many reports called `round`. `average` is for each of these rounds. */
  | { recent: string; sum: string; where?: Readonly<Record<string, Value>>; round?: string; rounds?: number; average?: boolean };

/** A value with what it has to be. Without any of these, it's enough that it is there and isn't `false`, 0 or empty. */
interface Compared { is?: Value; isNot?: Value; over?: Value; under?: Value; atLeast?: Value; atMost?: Value; /** Is one of these, such as a square among squares. Lists can be in lists. */ in?: Value; notIn?: Value }
export type Condition =
  | { all: readonly Condition[] } | { any: readonly Condition[] } | { not: Condition }
  /** The game reported this since the last action. */
  | { happened: string; where?: Readonly<Record<string, Value>> }
  | ({ value: Value } & Compared) | (Exclude<Value, Simple | readonly Value[]> & Compared);

/** Chooses one out of a list. In `if`, `least`, `most` and `score` it is called `$it`. With nothing to choose from, the rule doesn't fit. Among equals, the first counts. */
export interface Pick {
  from: Value;
  /** Only those with these fields. */
  where?: Readonly<Record<string, Value>>;
  if?: Condition;
  least?: Value;
  most?: Value;
  /** The highest sum wins. A term counts its `weight` if its condition is true, or its `weight` times its `value`. */
  score?: readonly { weight: Value; if?: Condition; value?: Value }[];
}

/** One thing to do. The first rule that fits and isn't refused is the one that counts. */
export interface Rule {
  /** For the diary. Default: what it does. */
  name?: string;
  if?: Condition;
  /** One after the other, so a later one can use an earlier one. */
  pick?: Readonly<Record<string, Pick>>;
  /** A command as in `act`. Texts such as `$foe.name` and values in it are filled in. */
  do?: unknown;
  /** One door on the known way to this room. It doesn't fit while the way isn't known. */
  go?: Value;
  /** Does what it hasn't done yet. */
  explore?: true;
  /** Goes round through known rooms, the longest not visited first. A list keeps it to these. */
  roam?: true | readonly string[];
  /** So often at most: for a goal in the whole run, and for a situation each time that it begins. */
  atMost?: number;
  /** It ends a turn. If nothing else was done in it, that is reported. */
  ends?: true;
}

export interface PlanGoal {
  name: string;
  /** Without it, the goal never ends, such as staying alive. Then it needs `when`. */
  reached?: Condition;
  /** Only after these are reached. */
  after?: readonly string[];
  /** Only while this is true. */
  when?: Condition;
  how: readonly Rule[];
  /** Shows that it gets on, such as experience points, when nothing new is seen for a long time. Every value that it never had before counts. */
  progress?: Value;
  /** It is given up after so many actions for it. */
  atMost?: number;
  /** It is given up after so many actions for it in a row without anything new. Default 60. */
  patience?: number;
}

/** While something is true, such as a fight, these rules are all that counts, and not the goals. */
export interface Situation {
  name: string;
  when: Condition;
  rules: readonly Rule[];
  /** After so many actions in it, the run ends, and it is reported. Default 500. */
  atMost?: number;
}

export interface Plan {
  /** The most important one first. */
  goals: readonly PlanGoal[];
  situations?: readonly Situation[];
  /** What to answer. `to` is a part of what was said. Otherwise it gives the answer that it gave least. */
  answers?: readonly { to: string; answer: string | number }[];
  /** The run is over then. */
  lost?: Condition;
  /** Play styles: each gives every dial a value. */
  personas: Readonly<Record<string, Readonly<Record<string, Simple>>>>;
}

const comparing = ["is", "isNot", "over", "under", "atLeast", "atMost", "in", "notIn"];
/** What each kind of value can have besides its own name. */
const values: Record<string, readonly string[]> = { see: [], dial: [], add: [], minus: [], times: [], divide: [], count: ["where", "if"], distance: ["diagonal"], doorsTo: [], ask: ["with"], recent: ["sum", "where", "round", "rounds", "average"] };
const places = ["step", "time", "room", "ready", "keys", "player", "sees", "says", "menu", "asksForKey", "hears", "cue", "state", "can", "buttons", "boards", "views", "actions", "questions"];
const commands = ["press", "tap", "walk", "use", "next", "answer", "choose", "wait", "game"] satisfies Action["do"][];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const isValue = (value: unknown): value is Exclude<Value, Simple | readonly Value[]> => isObject(value) && Object.keys(value).some((key) => key in values);

/** All mistakes that can be found without a game, each with its place. An empty list means that it can be played. */
export function mistakesIn(plan: unknown): string[] {
  const all: string[] = [], dials = new Map<string, string>(), no = (where: string, about: string) => void all.push(`${where}: ${about}`);
  const only = (one: Record<string, unknown>, where: string, known: readonly string[]) => { for (const key of Object.keys(one)) if (!known.includes(key)) no(where, `"${key}" is not something it has. There is ${known.map((name) => `"${name}"`).join(", ")}`); };
  const listOf = (value: unknown, where: string): unknown[] => (Array.isArray(value) ? value : (no(where, "expected a list [ ]"), []));
  const reference = (text: string, where: string, picked: ReadonlySet<string>) => {
    const name = /^\$([^.]*)/.exec(text)?.[1];
    if (name !== undefined && !picked.has(name)) no(where, `nothing called "$${name}" was picked${picked.size === 0 ? "" : `. There is ${[...picked].map((one) => `"$${one}"`).join(", ")}`}`);
  };
  const fields = (given: unknown, where: string, picked: ReadonlySet<string>) => {
    if (given === undefined) return;
    if (!isObject(given)) return no(where, "expected { }");
    for (const [key, one] of Object.entries(given)) value(one, `${where}, ${key}`, picked);
  };
  const value = (given: unknown, where: string, picked: ReadonlySet<string>, more: readonly string[] = []): void => {
    if (typeof given === "string") return reference(given, where, picked);
    if (typeof given === "number" || typeof given === "boolean") return;
    if (Array.isArray(given)) return given.forEach((one, i) => value(one, `${where}[${i}]`, picked));
    const kinds = isObject(given) ? Object.keys(given).filter((key) => key in values) : [];
    if (!isObject(given) || kinds.length !== 1) return no(where, kinds.length > 1 ? `it can't be ${kinds.map((kind) => `"${kind}"`).join(" and ")} at once` : `expected a value, not ${JSON.stringify(given)}. There is ${Object.keys(values).map((kind) => `"${kind}"`).join(", ")}`);
    const kind = kinds[0]!, own = given[kind];
    only(given, where, [kind, ...values[kind]!, ...more]);
    switch (kind) {
      case "see": {
        if (typeof own !== "string") return no(where, "\"see\" needs a path, such as \"views.fight.turn\"");
        if (own.startsWith("$")) return reference(own, where, picked);
        const begin = own.split(".")[0]!;
        if (!places.includes(begin)) no(where, `a path can't begin with "${begin}". What a game adds itself is in "views". There is also ${places.filter((one) => one !== "views").map((one) => `"${one}"`).join(", ")}`);
        return;
      }
      case "dial": return typeof own === "string" ? void dials.set(own, where) : no(where, "\"dial\" needs a name");
      case "add": case "times": return listOf(own, where).forEach((one, i) => value(one, `${where}[${i}]`, picked));
      case "minus": case "divide": case "distance": {
        const two = listOf(own, where);
        if (two.length !== 2) no(where, `"${kind}" needs two values`);
        return two.forEach((one, i) => value(one, `${where}[${i}]`, picked));
      }
      case "count":
        value(own, where, picked);
        fields(given.where, where, picked);
        if (given.if !== undefined) condition(given.if, where, new Set([...picked, "it"]));
        return;
      case "doorsTo": return value(own, where, picked);
      case "ask": return fields(given.with, where, picked);
      case "recent":
        if (typeof own !== "string" || typeof given.sum !== "string") no(where, "\"recent\" needs the name of a report, and in \"sum\" the field that is added up");
        if ((given.rounds !== undefined || given.average !== undefined) && typeof given.round !== "string") no(where, "\"rounds\" and \"average\" need \"round\", the name of the report that begins one");
        return fields(given.where, where, picked);
    }
  };
  const condition = (given: unknown, where: string, picked: ReadonlySet<string>): void => {
    if (!isObject(given)) return no(where, `expected a condition { }, not ${JSON.stringify(given)}`);
    if ("all" in given || "any" in given) {
      const key = "all" in given ? "all" : "any";
      only(given, where, [key]);
      return listOf(given[key], where).forEach((one, i) => condition(one, `${where}, ${key} ${i + 1}`, picked));
    }
    if ("not" in given) return only(given, where, ["not"]), condition(given.not, `${where}, not`, picked);
    if ("happened" in given) return only(given, where, ["happened", "where"]), fields(given.where, where, picked);
    if ("value" in given) only(given, where, ["value", ...comparing]), value(given.value, where, picked);
    else value(given, where, picked, comparing);
    for (const key of comparing) if (given[key] !== undefined) value(given[key], `${where}, ${key}`, picked);
  };
  /** A command, in which some things are filled in later. */
  const filled = (given: unknown, where: string, picked: ReadonlySet<string>): void => {
    if (typeof given === "string") reference(given, where, picked);
    else if (isValue(given)) value(given, where, picked);
    else if (Array.isArray(given)) given.forEach((one, i) => filled(one, `${where}[${i}]`, picked));
    else if (isObject(given)) for (const [key, one] of Object.entries(given)) filled(one, `${where}, ${key}`, picked);
  };
  const count = (given: unknown, where: string) => { if (given !== undefined && !(Number.isInteger(given) && (given as number) > 0)) no(where, `expected a whole number over 0, not ${JSON.stringify(given)}`); };
  const rules = (given: unknown, where: string) => listOf(given, where).forEach((rule, i) => {
    const at = `${where}, rule ${i + 1}`, ways = ["do", "go", "explore", "roam"];
    if (!isObject(rule)) return no(at, "expected { }");
    only(rule, at, ["name", "if", "pick", ...ways, "atMost", "ends"]);
    const way = ways.filter((key) => key in rule), picked = new Set<string>();
    if (way.length !== 1) no(at, `it needs one of ${ways.map((key) => `"${key}"`).join(", ")}`);
    for (const [name, pick] of Object.entries(isObject(rule.pick) ? rule.pick : {})) {
      const here = `${at}, pick ${name}`, withIt = new Set([...picked, "it"]);
      if (!isObject(pick)) { no(here, "expected { }"); continue; }
      only(pick, here, ["from", "where", "if", "least", "most", "score"]);
      value(pick.from, `${here}, from`, picked);
      fields(pick.where, `${here}, where`, picked);
      if (pick.if !== undefined) condition(pick.if, here, withIt);
      if (["least", "most", "score"].filter((key) => key in pick).length > 1) no(here, "it can only have one of \"least\", \"most\" and \"score\"");
      for (const key of ["least", "most"]) if (pick[key] !== undefined) value(pick[key], `${here}, ${key}`, withIt);
      if (pick.score !== undefined) listOf(pick.score, `${here}, score`).forEach((term, n) => {
        const part = `${here}, score ${n + 1}`;
        if (!isObject(term)) return no(part, "expected { }");
        only(term, part, ["weight", "if", "value"]);
        value(term.weight, `${part}, weight`, withIt);
        if (term.if !== undefined) condition(term.if, part, withIt);
        if (term.value !== undefined) value(term.value, `${part}, value`, withIt);
        if (term.if === undefined && term.value === undefined) no(part, "it needs \"if\" or \"value\", or it is the same for all");
      });
      picked.add(name);
    }
    if (rule.if !== undefined) condition(rule.if, `${at}, if`, picked);
    if (rule.do !== undefined) {
      const command = isObject(rule.do) ? rule.do.do : undefined;
      if (!commands.includes(command as never)) no(at, `"do" needs a command, such as { "do": "use", "thing": "door" }. There is ${commands.map((one) => `"${one}"`).join(", ")}`);
      filled(rule.do, at, picked);
    }
    if (rule.go !== undefined) value(rule.go, at, picked);
    count(rule.atMost, `${at}, atMost`);
  });

  if (!isObject(plan)) return ["the plan: expected { }"];
  only(plan, "the plan", ["goals", "situations", "answers", "lost", "personas"]);
  const none = new Set<string>(), goals = listOf(plan.goals, "goals").filter(isObject), names = goals.map(({ name }) => name);
  goals.forEach((goal, i) => {
    const where = `goal ${typeof goal.name === "string" ? `"${goal.name}"` : i + 1}`;
    only(goal, where, ["name", "reached", "after", "when", "how", "progress", "atMost", "patience"]);
    if (typeof goal.name !== "string" || goal.name === "") no(where, "it needs a name");
    else if (names.indexOf(goal.name) !== i) no(where, "there are two with this name");
    if (goal.reached !== undefined) condition(goal.reached, `${where}, reached`, none);
    else if (goal.when === undefined) no(where, "it needs \"reached\", or \"when\" if it never ends");
    if (goal.when !== undefined) condition(goal.when, `${where}, when`, none);
    if (goal.after !== undefined) for (const one of listOf(goal.after, `${where}, after`)) {
      const other = goals.find(({ name }) => name === one);
      if (!other || one === goal.name) no(`${where}, after`, `there is no other goal "${String(one)}". There is ${names.map((name) => `"${String(name)}"`).join(", ")}`);
      else if (other.reached === undefined) no(`${where}, after`, `"${String(one)}" has no "reached", so this would never begin`);
    }
    rules(goal.how, where);
    if (goal.progress !== undefined) value(goal.progress, `${where}, progress`, none);
    count(goal.atMost, `${where}, atMost`);
    count(goal.patience, `${where}, patience`);
  });
  // Two that wait for each other.
  const ends = (name: unknown, before: readonly unknown[]): boolean => before.includes(name) || listIn(goals.find((goal) => goal.name === name)?.after).some((one) => ends(one, [...before, name]));
  for (const { name, after } of goals) if (listIn(after).some((one) => ends(one, [name]))) no(`goal "${String(name)}", after`, "it waits for itself");
  if (goals.length > 0 && goals.every(({ reached }) => reached === undefined)) no("goals", "none of them has \"reached\", so it would never end");
  if (plan.situations !== undefined) listOf(plan.situations, "situations").forEach((one, i) => {
    const where = `situation ${isObject(one) && typeof one.name === "string" ? `"${one.name}"` : i + 1}`;
    if (!isObject(one)) return no(where, "expected { }");
    only(one, where, ["name", "when", "rules", "atMost"]);
    count(one.atMost, `${where}, atMost`);
    if (typeof one.name !== "string") no(where, "it needs a name");
    condition(one.when, `${where}, when`, none);
    rules(one.rules, where);
  });
  if (plan.answers !== undefined) listOf(plan.answers, "answers").forEach((one, i) => { if (!isObject(one) || typeof one.to !== "string" || !["string", "number"].includes(typeof one.answer)) no(`answer ${i + 1}`, "it needs \"to\", a part of what is said, and \"answer\""); });
  if (plan.lost !== undefined) condition(plan.lost, "lost", none);
  if (!isObject(plan.personas) || Object.keys(plan.personas).length === 0) no("personas", "it needs at least one, such as { \"usual\": { } }");
  else for (const [name, given] of Object.entries(plan.personas)) {
    if (!isObject(given)) { no(`persona "${name}"`, "expected { }"); continue; }
    for (const [dial, where] of dials) if (given[dial] === undefined) no(`persona "${name}"`, `it has no dial "${dial}", which is used in ${where}`);
  }
  return all;
}
const listIn = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
