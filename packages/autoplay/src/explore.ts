// Plays any game without knowing it: does everything that it can find at least once, and says what went wrong on the way.
import type { Action, Can, Entry, Playable, Result, Sight } from "@lasse-engine/interface";
import { describeSuspect, suspectOf, type Suspect } from "./suspect";

// TODO: playing to win needs work before other games can build on it. Which goals follow each other (such as story, then training, then a boss) and how someone
// plays (fast, careful, everything) depend on the kind of game. They must come in from outside, as data or from a library of their own, and never become
// defaults here: another game can't safely follow them. What belongs here is only what holds for every game. See docs/engine/AUTOPLAY.md, "What stays outside".

/** What a game wants from whoever plays it. Only the game knows this. */
export interface Goal {
  name: string;
  /** Asked after every action, with what a player can notice now and what happened since. */
  reached(sight: Sight, happened: readonly Entry[]): boolean;
}

export interface ExploreOptions {
  goals?: readonly Goal[];
  /** At most so many actions. Default 1000. */
  most?: number;
  /** It ends after this many actions in a row without anything new. Default 60. */
  patience?: number;
  /** Another number takes other turns. The same one plays the same. */
  seed?: number;
  /** Asked before every action. Once it is true, it ends. */
  stop?(): boolean;
  /** Hears of every action before it begins. */
  onAction?(command: Action): void;
}

/**
 * Something that a person should look at:
 * - `error`: the game stopped with an error.
 * - `hangs`: an action never ended, or the game never takes input again.
 * - `stuck`: the game takes input, and nothing can be done.
 * - `no way out`: nothing that can be done in a room leads out of it, though there is more to do elsewhere.
 * - `endless talk`: a conversation goes on and on with what was said before.
 * - `out of reach`: something could be used, and the player never got there.
 * - `no effect`: it was done, and the game did nothing.
 * - `refused`: it could be done according to what was seen, and was refused.
 * - `bad goal`: a goal that was given along has a mistake.
 */
export interface Finding {
  what: "error" | "hangs" | "stuck" | "no way out" | "endless talk" | "out of reach" | "no effect" | "refused" | "bad goal";
  room: string;
  step: number;
  about: string;
  /** In which layer to look first. It is a beginning, and no verdict. */
  suspect: Suspect;
  /** The last actions before it. */
  after: Action[];
}

export interface Tour {
  /** Why it ended. */
  end: "nothing new" | "every goal" | "enough" | "the game" | "stopped";
  actions: number;
  /** Steps of the game. */
  steps: number;
  rooms: string[];
  /** What was done, as `room: thing, does`. */
  done: string[];
  /** What was seen and never done, with the last reason. */
  left: { what: string; why: string }[];
  reached: { goal: string; actions: number; step: number }[];
  missed: string[];
  findings: Finding[];
}

/** So many lines in a row that were all said before. */
const SAID_BEFORE = 40;
/** So often it waits for a second before it says that nothing can be done. */
const WAITS = 15;
/** So often everything in a room was done without getting out. */
const ROUNDS = 3;

/** Where to look first for what shows in the rooms and not in a single action. */
const inGame: Record<"error" | "stuck" | "no way out" | "endless talk" | "out of reach", Suspect> = {
  error: { layer: "game", because: "its code was running when it stopped", check: "Play the recording again, without Autoplay. If a small scene without this game stops as well, it is the engine" },
  stuck: { layer: "game", because: "it takes input and offers nothing that can be done", check: "See whether a person finds something to do there. If so, the game doesn't tell of it with `offer`" },
  "no way out": { layer: "game", because: "everything in the room was done, and nothing leads out", check: "See whether a person gets out. If so, the game doesn't tell of that way with `offer`. It can also be meant, such as at the end of a story" },
  "endless talk": { layer: "game", because: "its conversation begins again by itself", check: "Read it on by hand, with each answer once" },
  "out of reach": { layer: "game", because: "the room has no way to it that was ever open", check: "See whether a person gets there. If so, it is the engine that doesn't find the way" },
};

const nameOf = ({ thing, does }: Can) => `${thing}, ${does}`;

export async function explore(game: Playable, { goals = [], most = 1000, patience = 60, seed = 1, stop, onAction }: ExploreOptions = {}): Promise<Tour> {
  const tries = new Map<string, number>(), offers = new Map<string, { room: string; why: string | undefined; far: boolean }>(), leads = new Map<string, string>(), rooms = new Set<string>(), lines = new Set<string>();
  const findings: Finding[] = [], reached: Tour["reached"] = [], path: Action[] = [], told = new Set<string>();
  let state = seed >>> 0, sight = await game.look(), last = (await game.since(0)).last, idle = 0, waits = 0, repeated = 0, actions = 0, end: Tour["end"] = "enough";
  const first = sight.step;
  /** A number from 0 up to 1, the same ones for the same seed. */
  const chance = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  const tried = (key: string) => tries.get(key) ?? 0;
  /** Gives what was done least. Among those, chance decides. */
  const least = <T>(all: readonly T[], keyOf: (one: T) => string): T | undefined => {
    const fewest = Math.min(...all.map((one) => tried(keyOf(one)))), among = all.filter((one) => tried(keyOf(one)) === fewest);
    return among[Math.floor(chance() * among.length)];
  };
  const find = (what: Finding["what"], about: string, suspect: Suspect, key = about) => {
    if (told.has(`${what} ${key}`)) return;
    told.add(`${what} ${key}`);
    findings.push({ what, room: sight.room, step: sight.step, about, suspect, after: path.slice(-8) });
  };
  /** Rooms where something was seen that was never done, and could be. */
  const open = () => new Set([...offers].filter(([key, { why }]) => why === undefined && tried(key) === 0).map(([, { room }]) => room));
  /** The first door of the shortest known way to one of these rooms. */
  const toward = (wanted: ReadonlySet<string>, can: readonly Can[]): Can | undefined => {
    const seen = new Set([sight.room]);
    let now = can.flatMap((one) => { const room = leads.get(`${sight.room}: ${nameOf(one)}`); return room === undefined ? [] : [{ one, room }]; });
    while (now.length > 0) {
      const found = now.find(({ room }) => wanted.has(room));
      if (found) return found.one;
      now = now.filter(({ room }) => !seen.has(room) && seen.add(room)).flatMap(({ one, room }) => [...leads].filter(([key]) => offers.get(key)?.room === room).map(([, next]) => ({ one, room: next })));
    }
    return undefined;
  };

  /** What to do now, and under which name it is remembered. */
  const choose = (): { command: Action; key?: string } | undefined => {
    const { room, says, menu, boards = [], buttons, can, state: { keys } } = sight;
    if (says) {
      if (!says.choices?.length || !says.whole) return { command: { do: "next" } };
      const choice = least(says.choices, (one) => `says ${says.text}: ${one}`)!;
      return { command: { do: "answer", choice }, key: `says ${says.text}: ${choice}` };
    }
    if (menu) {
      const item = least(menu.items.filter(({ on }) => on), ({ name }) => `menu ${menu.menu}: ${name}`);
      // One that was seen through is left again.
      return item && tried(`menu ${menu.menu}: ${item.name}`) < 2 ? { command: { do: "choose", item: item.name }, key: `menu ${menu.menu}: ${item.name}` } : { command: { do: "press", keys: ["cancel"] } };
    }
    const board = least(boards.filter(({ choices }) => choices.length > 0), ({ grid }) => `board ${grid}`);
    if (board) {
      const square = least(board.choices, (one) => `board ${board.grid}: ${one.join()}`)!;
      return { command: { do: "choose", square, grid: board.grid }, key: `board ${board.grid}: ${square.join()}` };
    }
    const button = least(buttons.filter(({ on }) => on), ({ name }) => `button ${room}: ${name}`);
    if (button && (keys !== "player" || tried(`button ${room}: ${button.name}`) === 0)) return { command: { do: "tap", button: button.name }, key: `button ${room}: ${button.name}` };
    if (keys !== "player") return undefined;
    const possible = can.filter(({ now, way }) => now === true && way === true), keyOf = (one: Can) => `${room}: ${nameOf(one)}`;
    const fresh = possible.filter((one) => tried(keyOf(one)) === 0), known = fresh.length === 0 ? toward(open(), possible) : undefined, one = known ?? least(fresh.length > 0 ? fresh : possible, keyOf);
    return one && { command: { do: "use", thing: one.thing, does: one.does }, key: keyOf(one) };
  };

  for (; actions < most; actions++) {
    if (stop?.()) { end = "stopped"; break; }
    const before = { room: sight.room, known: offers.size + lines.size + rooms.size, tries: tries.size };
    rooms.add(sight.room);
    if (sight.state.keys === "player") for (const one of sight.can) {
      const key = `${sight.room}: ${nameOf(one)}`, why = one.now !== true ? one.now : one.way === true || one.near ? undefined : String(one.way ?? "nobody knows whether there is a way");
      // What could be reached once is fine, also when something is in the way later.
      const was = offers.get(key);
      offers.set(key, { room: sight.room, why, far: (was?.far ?? true) && one.now === true && why !== undefined });
    }
    const next = choose(), command: Action = next?.command ?? { do: "wait", seconds: 1 };
    waits = next ? 0 : waits + 1;
    if (waits > WAITS) {
      find("stuck", sight.can.length === 0 ? "there is nothing to do here" : `nothing can be done: ${sight.can.map((one) => `${nameOf(one)} (${one.now === true ? one.way : one.now})`).join("; ")}`, inGame.stuck);
      break;
    }
    if (next?.key !== undefined) tries.set(next.key, tried(next.key) + 1);
    path.push(command);
    onAction?.(command);
    const saw = sight, result: Result = await game.act(command), news = await game.since(last);
    ({ last } = news);
    sight = await game.look();

    const error = news.entries.find((entry) => "happened" in entry && entry.happened === "error");
    if (error && "message" in error) {
      find("error", error.message, inGame.error);
      end = "the game";
    } else if (result.over === false && command.do !== "next") {
      // `next` says with `over` whether the conversation is.
      const { waitsFor } = sight.state;
      find("hangs", `${command.do} never came to an end`, waitsFor === "story" ? { layer: "game", because: "something that happens by itself never gets to its end", check: "See in `state` and in the log which event began last" } : suspectOf(command, { ok: false, over: false }, { before: saw })!);
      end = "the game";
    }
    for (const entry of news.entries) {
      if (!("happened" in entry) || entry.happened !== "says") continue;
      repeated = lines.has(entry.text) ? repeated + 1 : 0;
      lines.add(entry.text);
    }
    if (sight.state.keys !== "talk") repeated = 0;
    if (repeated > SAID_BEFORE) {
      find("endless talk", `"${sight.says?.text ?? ""}" and what was said before it come again and again`, inGame["endless talk"]);
      end = "the game";
    }
    for (const goal of goals) if (!reached.some((one) => one.goal === goal.name)) try {
      if (goal.reached(sight, news.entries)) reached.push({ goal: goal.name, actions: actions + 1, step: sight.step });
    } catch (error) {
      const about = `"${goal.name}": ${error instanceof Error ? error.message : String(error)}`;
      find("bad goal", about, { layer: "data", because: "the goal itself has a mistake, and the game wasn't asked", check: "Call it with what `look` gives at that moment" }, goal.name);
    }
    if (news.entries.some((entry) => "moment" in entry && entry.moment === "refused") && (command.do === "use" || result.why === "unknown" || result.why === "bad command")) find("refused", `${next?.key ?? command.do}: ${result.about ?? ""}`, suspectOf(command, result, { before: saw })!);
    if (end === "the game") { actions++; break; }
    if (goals.length > 0 && reached.length === goals.length) { end = "every goal"; actions++; break; }

    if (command.do === "use" && next?.key !== undefined) {
      if (result.why === "no effect") find("no effect", next.key, suspectOf(command, result)!);
      if (sight.room !== before.room) leads.set(next.key, sight.room);
    }
    // Everything here was done several times, and none of it leads out.
    if (sight.room === before.room && sight.state.keys === "player" && rooms.size > 1) {
      const here = sight.can.filter(({ now, way }) => now === true && way === true).map((one) => `${sight.room}: ${nameOf(one)}`);
      if (here.length > 0 && here.every((key) => tried(key) >= ROUNDS && !leads.has(key)) && [...open()].some((room) => room !== sight.room)) {
        find("no way out", `nothing in "${sight.room}" leads out of it`, inGame["no way out"]);
        break;
      }
    }
    idle = offers.size + lines.size + rooms.size > before.known || tries.size > before.tries ? 0 : idle + 1;
    if (idle >= patience) { end = "nothing new"; actions++; break; }
  }
  for (const [key, { far, why, room }] of offers) if (far && tried(key) === 0) findings.push({ what: "out of reach", room, step: sight.step, about: `${key} (${why})`, suspect: inGame["out of reach"], after: [] });
  if (end === "enough" && actions < most) end = "the game";
  return {
    end, actions, steps: sight.step - first, rooms: [...rooms], done: [...offers.keys()].filter((key) => tried(key) > 0), left: [...offers].filter(([key]) => tried(key) === 0).map(([what, { why }]) => ({ what, why: why ?? "there was no time for it" })),
    reached, missed: goals.map(({ name }) => name).filter((name) => !reached.some(({ goal }) => goal === name)), findings,
  };
}

/** The same in sentences. */
export function describeTour({ end, actions, steps, rooms, done, left, reached, missed, findings }: Tour): string {
  return [
    `${actions} actions in ${Math.round(steps / 60)} seconds of the game: ${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}, ${done.length} things done. It ended because ${{ "nothing new": "nothing new came any more", "every goal": "every goal was reached", enough: "it had done enough actions", "the game": "it couldn't go on", stopped: "it was stopped" }[end]}.`,
    ...reached.map(({ goal, actions }) => `Reached after ${actions} actions: ${goal}`), ...missed.map((goal) => `Not reached: ${goal}`),
    ...findings.map(({ what, room, step, about, suspect }) => `${what.toUpperCase()} in "${room}", step ${step}: ${about}\n  ${describeSuspect(suspect)}`),
    ...left.map(({ what, why }) => `Never done: ${what} (${why})`),
  ].join("\n");
}
