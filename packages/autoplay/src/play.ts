// Plays a game to reach something, with a plan that comes from outside. It writes down why it did what it did, and notices when it gets nowhere. What holds for one game or one kind of game is in the plan.
import type { Action, Playable, Result, Sight } from "@lasse-engine/interface";
import { mistakesIn, type Plan, type PlanGoal, type Rule, type Situation } from "./plan";
import { endlessTalk, nameOf, possibleIn, Scout, type Idea } from "./scout";
import { describeSuspect, endOf, suspectOf, type Layer, type Suspect } from "./suspect";
import { Mistake, Weigher } from "./weigh";

/** One decision, and what came of it. */
export interface Decision {
  /** The step of the game at which it was made, as in the log. */
  step: number;
  room: string;
  /** The goal or the situation that it was made for. */
  for: string;
  rule: string;
  /** What was looked at for it. */
  saw: Record<string, unknown>;
  /** The rules before it, and why they weren't taken. */
  passed: { rule: string; why: string }[];
  did: Action;
  result: "done" | string;
}

/**
 * - `error`, `hangs`, `endless talk`: as in `explore`.
 * - `loop`: a goal was given up, because nothing new came any more.
 * - `too long`: a goal or a situation took more actions than it may.
 * - `stuck`: none of the rules fitted for a long time.
 * - `wasted turn`: a turn was ended without anything done in it.
 * - `refused`: the same was refused for the same reason several times.
 * - `bad data`: something in the plan couldn't be worked out.
 */
export interface PlayFinding {
  what: "error" | "hangs" | "endless talk" | "loop" | "too long" | "stuck" | "wasted turn" | "refused" | "bad data";
  /** The goal or the situation. */
  for: string;
  room: string;
  step: number;
  about: string;
  suspect: Suspect;
  /** The last decisions before it. All of them are in the diary. */
  after: Decision[];
}

export interface Run {
  end: "every goal" | "lost" | "stuck" | "enough" | "the game" | "stopped";
  persona: string;
  actions: number;
  steps: number;
  rooms: string[];
  reached: { goal: string; actions: number; step: number }[];
  missed: string[];
  findings: PlayFinding[];
  diary: Decision[];
  /** Paths in the plan that never had a value in this run: misspelled, or it never came to that. */
  never: string[];
}

export interface PlayOptions {
  /** Which play style. Default: the first one. */
  persona?: string;
  seed?: number;
  /** At most so many actions. Default 2000. */
  most?: number;
  stop?(): boolean;
  /** Hears of every decision before it is done. */
  onDecision?(decision: Omit<Decision, "result">): void;
}

/** So often it waits for a second before it says that nothing fits, and while the game shows something by itself. */
const WAITS = 15, SHOWS = 120;
/** So often the same can be refused for the same reason. */
const REFUSED = 3;
const LAST = 6;

interface Choice extends Idea { /** Who named what to do. */ from?: "data" | "autoplay"; for: string; rule: string; id: string; ends?: boolean }

export async function play(game: Playable, plan: Plan, { persona = Object.keys(plan.personas ?? {})[0] ?? "", seed = 1, most = 2000, stop, onDecision }: PlayOptions = {}): Promise<Run> {
  const mistakes = mistakesIn(plan), dials = plan.personas?.[persona];
  if (!dials && mistakes.length === 0) mistakes.push(`there is no persona "${persona}". There is ${Object.keys(plan.personas).map((name) => `"${name}"`).join(", ")}`);
  if (mistakes.length > 0) throw new Error(`The plan has ${mistakes.length === 1 ? "a mistake" : `${mistakes.length} mistakes`}:\n${mistakes.join("\n")}`);

  const scout = new Scout(seed), findings: PlayFinding[] = [], diary: Decision[] = [], reached: Run["reached"] = [], told = new Set<string>();
  let sight = await game.look(), { last } = await game.since(0);
  const weigher = new Weigher(game, dials!, (room) => scout.toward(sight, (one) => one === room, possibleIn(sight))?.doors);
  const goals = plan.goals.map((goal) => ({ goal, actions: 0, idle: 0, given: false, known: 0, places: [] as string[], values: new Set<string>() }));
  const isReached = (name: string) => reached.some(({ goal }) => goal === name);
  const find = (what: PlayFinding["what"], whose: string, about: string, suspect: Suspect, key = about) => {
    if (told.has(`${what} ${whose} ${key}`)) return;
    told.add(`${what} ${whose} ${key}`);
    findings.push({ what, for: whose, room: sight.room, step: sight.step, about, suspect, after: diary.slice(-LAST) });
  };
  /** Works something out. A mistake in the data is reported, and then `otherwise` counts. */
  const safely = async <T>(whose: string, work: () => Promise<T>, otherwise: T): Promise<T> => {
    try { return await work(); } catch (error) {
      if (!(error instanceof Mistake)) throw error;
      const about = error.message, game = error.inGame;
      find("bad data", whose, about, { layer: game ? "game" : "data", because: game ? "the code of its own question has a mistake" : "the plan asks for something that can't be worked out", check: "Compare the plan with what `look` gives at that step" });
      return otherwise;
    }
  };

  // ---- Which rule ----

  const used = new Map<string, number>(), refused = new Set<string>(), refusals = new Map<string, number>();
  let situation: Situation | undefined, inSituation = 0, didInTurn = 0, passed: Decision["passed"] = [];
  const first = async (rules: readonly Rule[], whose: string): Promise<Choice | undefined> => {
    passed = [];
    for (const [i, rule] of rules.entries()) {
      const id = `${whose} ${i}`, way = isCommand(rule.do) ? rule.do.do : rule.go !== undefined ? "go" : rule.explore ? "explore" : "roam", name = rule.name ?? `${i + 1}: ${way}`;
      const idea = await safely<Idea | string>(`${whose}, ${name}`, () => fits(rule, id), "it has a mistake");
      if (typeof idea !== "string") return { ...idea, for: whose, rule: name, id, from: rule.do === undefined ? "autoplay" : "data", ...(rule.ends && { ends: true }) };
      passed.push({ rule: name, why: idea });
    }
    return undefined;
  };
  /** What to do for a rule, or why it doesn't fit. */
  const fits = async (rule: Rule, id: string): Promise<Idea | string> => {
    if (refused.has(id)) return "it was refused just now";
    if (rule.atMost !== undefined && (used.get(id) ?? 0) >= rule.atMost) return `it was done ${rule.atMost} ${rule.atMost === 1 ? "time" : "times"} already`;
    const names: Record<string, unknown> = {};
    for (const [name, pick] of Object.entries(rule.pick ?? {})) if ((names[name] = await weigher.pick(pick, names)) === undefined) return `there is nothing for "${name}"`;
    if (rule.if && !(await weigher.holds(rule.if, names))) return "its condition isn't true";
    if (rule.do !== undefined) {
      const command = await weigher.fill(rule.do, names) as Action;
      if (command.do !== "use") return { command };
      const { thing, does } = command, one = sight.can.find((can) => can.thing === thing && (does === undefined || can.does === does));
      weigher.was(`the thing "${thing}"${does === undefined ? "" : `, ${does}`}`, one !== undefined);
      if (!one) return `there is no "${thing}"${does === undefined ? "" : ` to ${does}`} here`;
      if (one.now !== true) return one.now;
      return one.way === true || one.near ? { command, key: `${sight.room}: ${nameOf(one)}` } : String(one.way ?? "nobody knows whether there is a way");
    }
    if (sight.state.keys !== "player") return "nobody can walk now";
    if (rule.go !== undefined) {
      const room = String(await weigher.value(rule.go, names));
      return room === sight.room ? "it is there" : scout.go(sight, room) ?? `it doesn't know a way to "${room}"`;
    }
    return (rule.explore ? scout.explore(sight) : scout.roam(sight, Array.isArray(rule.roam) ? rule.roam : undefined)) ?? "there is nothing of that here";
  };
  const talk = (): Choice | undefined => {
    const { says } = sight, idea = scout.talk(sight);
    if (!says || !idea) return undefined;
    const known = idea.command.do === "answer" ? plan.answers?.find(({ to }) => says.text.includes(to)) : undefined;
    return { ...idea, ...(known && { command: { do: "answer", choice: known.answer } as Action }), for: "talk", rule: known ? `answer to "${known.to}"` : idea.command.do, id: "talk" };
  };
  const choose = async (): Promise<Choice | undefined> => {
    passed = [];
    if (sight.says) return talk();
    let now: Situation | undefined;
    for (const one of plan.situations ?? []) if (await safely(one.name, () => weigher.holds(one.when), false)) { now = one; break; }
    if (now !== situation) {
      // Another fight begins from the beginning.
      for (const id of used.keys()) if (now && id.startsWith(`${now.name} `)) used.delete(id);
      [situation, inSituation, didInTurn] = [now, 0, 0];
    }
    if (situation) return first(situation.rules, situation.name);
    if (sight.state.keys === "story" || sight.state.keys === "loading") return undefined;
    const before: Decision["passed"] = [];
    for (const { goal, given } of goals) {
      if (given || isReached(goal.name) || !(goal.after ?? []).every(isReached)) continue;
      if (goal.when && !(await safely(goal.name, () => weigher.holds(goal.when!), false))) continue;
      const choice = await first(goal.how, goal.name);
      before.push(...passed.map(({ rule, why }) => ({ rule: `${goal.name}, ${rule}`, why })));
      if (choice) return passed = before, choice;
    }
    passed = before;
    return sight.menu ? { command: { do: "press", keys: ["cancel"] }, for: "menu", rule: "close it", id: "menu" } : undefined;
  };

  // ---- Playing ----

  const start = sight.step;
  let actions = 0, waits = 0, end: Run["end"] | undefined;
  weigher.hear(sight, []);
  const settle = async () => {
    for (const { goal } of goals) {
      if (!goal.reached || isReached(goal.name) || !(goal.after ?? []).every(isReached)) continue;
      if (await safely(goal.name, () => weigher.holds(goal.reached!), false)) reached.push({ goal: goal.name, actions, step: sight.step });
    }
    if (goals.every(({ goal }) => !goal.reached || isReached(goal.name))) end = "every goal";
    else if (plan.lost && (await safely("lost", () => weigher.holds(plan.lost!), false))) end = "lost";
  };
  await settle();
  while (!end) {
    if (stop?.()) { end = "stopped"; break; }
    if (actions >= most) { end = "enough"; break; }
    scout.see(sight);
    weigher.forget();
    const choice = await choose(), saw = weigher.saw, command: Action = choice?.command ?? { do: "wait", seconds: 1 }, before = sight, why = passed;
    if (!choice) {
      const showing = !situation && ["story", "loading"].includes(sight.state.keys), whose = situation?.name ?? openGoal(goals, isReached)?.goal.name ?? "the plan";
      if (++waits > (showing ? SHOWS : WAITS)) {
        const about = why.length > 0 ? why.map(({ rule, why }) => `${rule}: ${why}`).join("; ") : "no goal is open";
        if (showing) find("hangs", whose, "something that happens by itself doesn't end", { layer: "game", because: `it is showing something for more than ${SHOWS} seconds`, check: "See in `state` and in the log which event began last" });
        else find("stuck", whose, about, !situation && sight.state.keys === "player" && sight.can.length === 0 && why.length > 0
          ? { layer: "game", because: "nothing in the room can be used", check: "See whether a person finds something to do there. If so, the game doesn't tell of it with `offer`" }
          : { layer: "data", because: "the game waits for the player, and none of the rules fits", check: "See in `look` at that step what could be done. If a person can't do anything either, it is the game" });
        end = "stuck";
        break;
      }
    } else waits = 0;

    const decision = choice && { step: sight.step, room: sight.room, for: choice.for, rule: choice.rule, saw: short(saw), passed: why, did: command };
    if (decision) onDecision?.(decision);
    if (choice?.key !== undefined) scout.tryOut(choice.key);
    const result: Result = await game.act(command), news = await game.since(last);
    ({ last } = news);
    sight = await game.look();
    weigher.hear(sight, news.entries);
    actions++;
    if (decision) diary.push({ ...decision, result: result.ok ? "done" : `${result.why ?? "not done"}${result.about === undefined ? "" : `: ${result.about}`}` });
    if (choice && choice.key !== undefined && command.do === "use" && sight.room !== before.room) scout.leads.set(choice.key, sight.room);

    const over = endOf(command, result, { entries: news.entries, before, sight }), endless = scout.hear(news.entries, sight);
    if (over) find(over.what, choice?.for ?? "the plan", over.about, over.suspect);
    if (endless) find("endless talk", choice?.for ?? "talk", endless, endlessTalk);
    if (over || endless) { end = "the game"; break; }

    if (!choice) refused.clear();
    else {
      if (result.ok) {
        refused.clear();
        used.set(choice.id, (used.get(choice.id) ?? 0) + 1);
        if (choice.ends) {
          if (situation && didInTurn === 0) find("wasted turn", choice.for, `nothing was done before "${choice.rule}". ${why.map(({ rule, why }) => `${rule}: ${why}`).join("; ")}`, { layer: "data", because: "the rules before it didn't fit, or were refused", check: "If one of them should have fitted, compare it with what was seen. If the game refused it wrongly, it is the game" }, choice.rule);
          didInTurn = 0;
        } else if (choice.id !== "talk") didInTurn++;
      } else {
        refused.add(choice.id);
        const key = `${choice.id} ${result.why ?? ""} ${result.about ?? ""}`, times = (refusals.get(key) ?? 0) + 1;
        refusals.set(key, times);
        const suspect = suspectOf(command, result, { from: choice.from ?? "autoplay", before });
        if (suspect && (times >= REFUSED || result.why === "unknown" || result.why === "bad command" || result.why === "broken")) find("refused", choice.for, `${choice.rule}: ${result.why ?? ""}${result.about === undefined ? "" : `, ${result.about}`}`, suspect, key);
      }
    }

    await settle();
    if (end) break;
    if (situation && choice?.for === situation.name && ++inSituation >= (situation.atMost ?? 500)) {
      find("too long", situation.name, `it isn't over after ${inSituation} actions`, { layer: "data", because: "these rules don't bring it to an end", check: "See in the diary whether anything gets on. If the same rules did it before, see what changed in the game" });
      end = "stuck";
      break;
    }
    const own = goals.find(({ goal }) => goal.name === choice?.for);
    if (own) {
      await watch(own);
      // Nothing is left that could still be reached. The findings say why.
      if (!goals.some(({ goal }) => goal.reached && !isReached(goal.name) && canCome(goal.name))) end = "stuck";
    }
  }

  /** Whether a goal wasn't given up, and none that has to come before it. */
  function canCome(name: string): boolean {
    const own = goals.find(({ goal }) => goal.name === name);
    return own !== undefined && (isReached(name) || (!own.given && (own.goal.after ?? []).every(canCome)));
  }

  /** Whether a goal still gets on. */
  async function watch(own: (typeof goals)[number]): Promise<void> {
    const { goal } = own, known = scout.known + scout.triedAll + reached.length, value = goal.progress === undefined ? undefined : JSON.stringify(await safely(goal.name, () => weigher.value(goal.progress!), undefined));
    const isNew = known > own.known || (value !== undefined && !own.values.has(value));
    own.known = known;
    if (value !== undefined) own.values.add(value);
    own.actions++;
    own.idle = isNew ? 0 : own.idle + 1;
    if (isNew) own.places = [];
    own.places.push(sight.room);
    // One that never ends, such as staying alive, isn't meant to get anywhere.
    if (!goal.reached) return;
    if (goal.atMost !== undefined && own.actions >= goal.atMost) {
      own.given = true;
      return find("too long", goal.name, `it isn't reached after ${own.actions} actions`, { layer: "data", because: "it may take no more than that", check: "See in the diary what the actions went to" });
    }
    if (own.idle < (goal.patience ?? 60)) return;
    own.given = true;
    const counts = new Map<string, number>();
    for (const room of own.places) counts.set(room, (counts.get(room) ?? 0) + 1);
    const undone = [...scout.offers].filter(([key, { why }]) => why === undefined && scout.tried(key) === 0).map(([key]) => key), closed = [...scout.offers].filter(([key, { why }]) => why !== undefined && scout.tried(key) === 0).map(([key, { why }]) => `${key} (${why})`);
    find("loop", goal.name, `nothing new came in ${own.idle} actions, in ${[...counts].sort(([, a], [, b]) => b - a).map(([room, times]) => `"${room}" (${times})`).join(", ")}. ${undone.length > 0 ? `Never done: ${undone.slice(0, 5).join("; ")}` : "Everything that was ever possible was done"}${closed.length > 0 ? `. Not possible so far: ${closed.slice(0, 5).join("; ")}` : ""}`, undone.length > 0
      ? { layer: "data", because: "there was something left to do, and no rule did it", check: "Add a rule that explores. If that gets on, it was the plan" }
      : { layer: "game", because: "everything that it ever offered was done, and the goal isn't reached", check: "See whether `reached` is right: then a person should find the way on. If a person does, the game doesn't tell of it with `offer`" });
  }

  return {
    end: end ?? "stuck", persona, actions, steps: sight.step - start, rooms: [...scout.rooms], reached, missed: goals.filter(({ goal }) => goal.reached && !isReached(goal.name)).map(({ goal }) => goal.name), findings, diary, never: weigher.never,
  };
}

const isCommand = (given: unknown): given is { do: string } => typeof given === "object" && given !== null && "do" in given;
const openGoal = <T extends { goal: PlanGoal; given: boolean }>(goals: readonly T[], isReached: (name: string) => boolean) => goals.find(({ goal, given }) => goal.reached && !given && !isReached(goal.name));
/** Long lists say little in a diary. */
const short = (saw: Record<string, unknown>) => Object.fromEntries(Object.entries(saw).map(([path, value]) => { const text = JSON.stringify(value) ?? "nothing"; return [path, text.length > 160 ? `${text.slice(0, 157)}...` : value === undefined ? "nothing" : value]; }));

const inWords = ({ step, room, for: whose, rule, did, result, saw, passed }: Decision) => [
  `step ${step}, "${room}", ${whose}, ${rule}: ${JSON.stringify(did)} -> ${result}`,
  ...(passed.length > 0 ? [`    not: ${passed.map(({ rule, why }) => `${rule} (${why})`).join("; ")}`] : []),
  ...(Object.keys(saw).length > 0 ? [`    saw: ${Object.entries(saw).map(([path, value]) => `${path} = ${typeof value === "string" ? value : JSON.stringify(value)}`).join("; ")}`] : []),
].join("\n");
/** The diary in sentences. `from` and `to` are steps of the game. */
export const describeDiary = ({ diary }: Pick<Run, "diary">, { from = 0, to = Infinity }: { from?: number; to?: number } = {}): string => diary.filter(({ step }) => step >= from && step <= to).map(inWords).join("\n");

/** What came of it, in sentences. */
export function describeRun({ end, persona, actions, steps, rooms, reached, missed, findings, never }: Run): string {
  return [
    `"${persona}": ${actions} actions in ${Math.round(steps / 60)} seconds of the game, ${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}. It ended because ${{ "every goal": "every goal was reached", lost: "it lost", stuck: "it got no further", enough: "it had done enough actions", "the game": "the game couldn't go on", stopped: "it was stopped" }[end]}.`,
    ...reached.map(({ goal, actions }) => `Reached after ${actions} actions: ${goal}`), ...missed.map((goal) => `Not reached: ${goal}`),
    ...findings.map((one) => `${one.what.toUpperCase()} for "${one.for}" in "${one.room}", step ${one.step}: ${one.about}\n  ${describeSuspect(one.suspect)}${one.after.length > 0 ? `\n  Before it:\n${one.after.map(inWords).join("\n").replace(/^/gm, "  ")}` : ""}`),
    ...(never.length > 0 ? [`Never there in this run, so look whether they are spelled right: ${never.join(", ")}`] : []),
  ].join("\n");
}

export interface Trials { persona: string; won: number; lost: number; other: number; /** On average, of the won ones. */ actions: number; /** How often each layer was suspected. */ suspects: Partial<Record<Layer, number>>; runs: Run[] }
/** Plays the same beginning several times with each play style, such as one fight. `open` gets another number each time, for the chance of the game. */
export async function trials(open: (seed: number) => Promise<Playable>, plan: Plan, { personas = Object.keys(plan.personas), times = 10, ...options }: { personas?: readonly string[]; times?: number } & Omit<PlayOptions, "persona" | "seed"> = {}): Promise<Trials[]> {
  const all: Trials[] = [];
  for (const persona of personas) {
    const runs: Run[] = [], suspects: Trials["suspects"] = {};
    for (let seed = 1; seed <= times; seed++) runs.push(await play(await open(seed), plan, { ...options, persona, seed }));
    for (const { findings } of runs) for (const { suspect: { layer } } of findings) suspects[layer] = (suspects[layer] ?? 0) + 1;
    const won = runs.filter(({ end }) => end === "every goal"), lost = runs.filter(({ end }) => end === "lost").length;
    all.push({ persona, won: won.length, lost, other: runs.length - won.length - lost, actions: won.length === 0 ? 0 : Math.round(won.reduce((sum, { actions }) => sum + actions, 0) / won.length), suspects, runs });
  }
  return all;
}
