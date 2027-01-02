// The commands of the game as MCP tools. The game defines and carries them out itself, and whatever passes them on only needs this list.
import { describeChecked, type Change, type Checked, type Recording } from "@lasse-engine/world";
import { mistakeIn, type Form } from "./check";
import { CONTRACT, type Action, type Entry, type Result } from "./contract";
import { messageOf, type GameInterface } from "./game-interface";
import type { Recordings } from "./recordings";

export interface Tool { name: string; description: string; inputSchema: { type: "object"; properties: Record<string, Form>; required?: string[]; additionalProperties: false } }

/** What goes with the game on a page: its clock, and a picture of it. */
export interface Around {
  /** What is playing, such as a commit. It is in every answer, so that an old build is noticed. */
  build: string;
  clock?: { paused: boolean; speed: number; pause(): void; resume(): void };
  save?(): unknown;
  picture?(): string;
  /** The game so far, where a program can keep it, and how to play one again. */
  recordings?: Recordings & { now(): Recording; check(recording: Recording): Promise<Checked> };
}

const tool = (name: string, description: string, properties: Record<string, Form> = {}, required: string[] = []): Tool => ({ name, description, inputSchema: { type: "object", properties, ...(required.length > 0 && { required }), additionalProperties: false } });
const number = (description: string, limits: Pick<Form, "minimum" | "exclusiveMinimum" | "maximum"> = {}): Form => ({ type: "number", description, ...limits }), whole = (description: string, minimum: number): Form => ({ type: "integer", description, minimum });
const text = (description: string): Form => ({ type: "string", description }), yesNo = (description: string): Form => ({ type: "boolean", description });
const pair = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } satisfies Form;
const run = { run: yesNo("Run, if the game has a key for it") }, patience = { patience: number("Answer after this many real seconds at the latest, also when it isn't over. Default 60", { exclusiveMinimum: 0, maximum: 600 }) };

/** Those that play. Each answers when its action is over and the game takes input again. */
const playing = [
  tool("press", "Plays: presses keys together, for a moment or for some seconds of the game. While `look` says `asksForKey`, give the one key or button itself, such as \"KeyK\" or \"PadSouth\".", { keys: { type: "array", items: { type: "string" }, minItems: 1, description: "Such as [\"right\", \"run\"]" }, seconds: number("At most 60", { minimum: 0, maximum: 60 }), ...patience }, ["keys"]),
  tool("tap", "Plays: taps a button by its words or name, or a place on the screen.", { button: text("Its words or its name"), x: number("On the screen"), y: number("On the screen"), ...patience }),
  tool("walk", "Plays: walks to a place in the room or to something in it, around what is in the way.", { to: { description: "[x, y], or a name", anyOf: [pair, { type: "string" }] }, near: number("It's enough to come this close", { minimum: 0 }), ...run, ...patience }, ["to"]),
  tool("use", "Plays: walks to something that `look` lists under `can`, and does it there.", { thing: text("Its name"), does: text("Which one, if there are several things to do"), ...run, ...patience }, ["thing"]),
  tool("next", "Plays: goes on to the next line of a conversation.", patience),
  tool("answer", "Plays: gives an answer in a conversation.", { choice: { description: "Its words, or its number counted from 0", anyOf: [{ type: "string" }, { type: "number" }] }, ...patience }, ["choice"]),
  tool("choose", "Plays: moves to a line of the open menu and presses it, or chooses a square of a board. `look` has them under `menu` and `boards`. To leave a menu, press `cancel`.", { item: text("A line of the menu: its words or its name"), square: { ...pair, description: "A square of a board: [column, row], counted from 0 at the upper left" }, grid: text("The name of the board, if there are several"), ...patience }),
  tool("wait", "Lets time of the game pass: until it takes input again, or for some seconds. With `cue`, until an animation comes to the cue with this name, such as \"hit\".", { seconds: number("Of the game. With a cue: at most so long, default 10", { minimum: 0, maximum: 600 }), cue: text("The name of a cue"), ...patience }),
  tool("game", "Plays: does something that only this game has, in one go, such as attacking someone. `own` lists these actions with what each needs.", { action: text("Its name"), with: { type: "object", description: "What it needs, such as { item: \"Potion\" }" }, ...patience }, ["action"]),
];
const others = [
  tool("look", "What a player could notice now: what can be done, buttons, the conversation, pictures, sounds. `state.ready` says whether the game takes input.", { ways: yesNo("Also say whether the player can get to each thing"), pictures: yesNo("Also list every picture. Default false") }),
  tool("own", "What only this game has, described: its actions with what each needs and whether it can be done now, and the questions that it answers."),
  tool("ask", "Asks the game something that `own` lists under `questions`. It changes nothing.", { question: text("Its name"), with: { type: "object", description: "What it needs" } }, ["question"]),
  tool("state", "Whether the game takes input now, and if not, what it waits for."),
  tool("log", "Everything that happened after a line of the log, in order.", { since: whole("The number of a line. Default 0", 0), most: whole("How many lines at most. Default 500. `more` says that there are newer ones", 1) }),
  tool("inside", "For finding faults, not for playing: all nodes, hidden places where something begins, events, and what the game remembers."),
  tool("prepare", "Not playing: sets something up between two steps. The log marks it.", { change: { type: "object", description: "One of { do: \"go\", room, at? }, { do: \"set\", node, values }, { do: \"remember\", key, value }, { do: \"load\", saved }" } }, ["change"]),
  tool("save", "Gives the saved game as it would be now, for `prepare` with { do: \"load\" }."),
  tool("clock", "Not playing: pauses the game, or lets it run slower or faster.", { paused: yesNo("Whether it stands still"), speed: number("1 is normal, at most 10", { exclusiveMinimum: 0, maximum: 10 }) }),
  tool("recording", "Not playing: `keep` stores everything played so far on this page under a name, and it stays there when the page is loaded again. `check` plays a kept one again, out of sight, with the game as it is now: `same` says whether nothing differs, `text` what does. The open game isn't touched, but stands still meanwhile. `list` names all that are kept.", { do: { type: "string", description: "keep, check, list or remove" }, name: text("Its name, except for list. Keeping one again takes the place of the one before") }, ["do"]),
  tool("picture", "A picture of the screen, for what only eyes can judge."),
  tool("cancel", "Ends the action that is going on."),
  tool("release", "Gives the controls back to the person."),
];
export const tools: readonly Tool[] = [...playing, ...others];

/** After this many real milliseconds without a step, the game counts as standing still. */
const STILL = 4000;

/** Some can be told in two ways, and both at once would leave it open which one counts. */
function either(name: string, given: Record<string, unknown>): string | undefined {
  const has = (key: string) => given[key] !== undefined;
  if (name === "tap" && (has("button") ? has("x") || has("y") : !has("x") || !has("y"))) return "it needs either \"button\", or \"x\" and \"y\"";
  if (name === "choose" && has("item") === has("square")) return "it needs either \"item\" or \"square\"";
  if (name === "choose" && has("grid") && !has("square")) return "\"grid\" goes with \"square\"";
  if (name === "recording") {
    if (!["keep", "check", "list", "remove"].includes(String(given.do))) return `do: expected "keep", "check", "list" or "remove", not ${JSON.stringify(given.do)}`;
    if ((given.do === "list") === has("name")) return given.do === "list" ? "\"list\" has no name" : "it needs \"name\"";
  }
  return undefined;
}

/** Carries out a tool. The answer is always plain data. `ok: false` with `setup` means that nothing can be said about the game itself. */
export async function callTool(game: GameInterface, around: Around, name: string, given: Record<string, unknown>): Promise<Record<string, unknown>> {
  const all = { contract: CONTRACT, build: around.build }, known = tools.find((one) => one.name === name);
  if (!known) return { ...all, ok: false, why: "unknown", about: `there is no tool "${name}". There is ${tools.map((one) => one.name).join(", ")}` };
  const wrong = mistakeIn(given, known.inputSchema) ?? either(name, given);
  if (wrong !== undefined) return { ...all, ok: false, why: "bad command", about: `${name}: ${wrong}` };
  try {
    if (playing.includes(known)) {
      const { patience: seconds = 60, ...rest } = given;
      return { ...all, ...await play(game, around, { do: name, ...rest } as Action, Number(seconds) * 1000) };
    }
    switch (name) {
      case "look": {
        // What the actions and questions need is in `own`, because it stays the same.
        const { sees, questions, actions, ...sight } = game.look({ ways: given.ways === true });
        return { ...all, ok: true, ...sight, ...(actions && { actions: actions.map(({ name, now }) => ({ name, now })) }), ...(questions && { questions: questions.map(({ name }) => name) }), ...(given.pictures === true && { sees }) };
      }
      case "own": {
        const { actions = [], questions = [], views = {} } = game.look();
        return { ...all, ok: true, actions, questions, views: Object.keys(views) };
      }
      case "ask": return { ...all, ...game.ask(String(given.question), given.with as Record<string, unknown> | undefined) };
      case "state": return { ...all, ok: true, ...game.state, newest: game.newest, ...(around.clock && { paused: around.clock.paused, speed: around.clock.speed }) };
      case "log": {
        const found = game.since(Number(given.since ?? 0), Number(given.most ?? 500));
        return { ...all, ok: true, ...found, ...(found.last < game.newest && { more: true }) };
      }
      case "inside": return { ...all, ok: true, ...game.inside() };
      case "prepare": return { ...all, ...game.prepare(given.change as Change), state: game.state };
      case "save": return around.save ? { ...all, ok: true, saved: around.save() } : { ...all, ok: false, why: "not now", about: "this game can't be saved from here" };
      case "picture": return around.picture ? { ...all, ok: true, picture: around.picture() } : { ...all, ok: false, why: "not now", about: "there is no picture here" };
      case "recording": {
        const { recordings } = around, called = String(given.name);
        if (!recordings) return { ...all, ok: false, why: "not now", about: "this game keeps no recordings here" };
        if (given.do === "list") return { ...all, ok: true, names: recordings.names() };
        if (given.do === "keep") {
          const now = recordings.now();
          return { ...all, ok: true, kept: called, steps: now.steps, letters: recordings.write(called, now) };
        }
        const found = recordings.read(called);
        if (!found) return { ...all, ok: false, why: "unknown", about: `there is no recording "${called}". There is ${recordings.names().map((one) => `"${one}"`).join(", ") || "none"}` };
        if (given.do === "remove") return recordings.remove(called), { ...all, ok: true, removed: called };
        const checked = await recordings.check(found);
        // `ok` is only that it could be checked. What the game did is in `same`.
        return { ...all, ok: true, same: checked.verdict === "same", text: describeChecked(checked), ...checked, build: around.build, sameBuild: checked.build };
      }
      case "clock": {
        const { clock } = around;
        if (!clock) return { ...all, ok: false, why: "not now", about: "this game has no clock here" };
        if (given.speed !== undefined) clock.speed = Number(given.speed);
        if (given.paused === true) clock.pause();
        else if (given.paused === false) clock.resume();
        return { ...all, ok: true, paused: clock.paused, speed: clock.speed };
      }
      case "cancel": game.cancel(); break;
      case "release": game.release(); break;
    }
    return { ...all, ok: true, state: game.state };
  } catch (error) {
    return { ...all, ok: false, why: "bad command", about: messageOf(error), state: game.state };
  }
}

function play(game: GameInterface, around: Around, command: Action, patience: number): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const from = game.newest, of = (entry: Entry, action: number) => "action" in entry && entry.action === action;
    let action = -1, result: Result | undefined, moved = performance.now(), { step } = game.state;
    const end = (more: object = {}) => {
      clearInterval(watch);
      clearTimeout(timer);
      stop();
      const { entries } = game.since(from);
      resolve({ action, ...(result ?? { ok: false }), ...more, state: game.state, happened: entries.filter((entry) => !("action" in entry)), newest: game.newest });
    };
    const hear = (entry: Entry) => {
      if (!("action" in entry)) return;
      if ("result" in entry) ({ result } = entry);
      if (entry.moment === "ready" || entry.moment === "refused") end();
    };
    // The first entries come before the number is known.
    const early: Entry[] = [], stop = game.on("entry", (entry) => { if (action < 0) early.push(entry); else if (of(entry, action)) hear(entry); });
    const watch = setInterval(() => {
      const now = game.state.step;
      if (now !== step) [step, moved] = [now, performance.now()];
      else if (performance.now() - moved > STILL) end({ over: false, setup: around.clock?.paused ? "the game is paused" : "the game stands still: its page may be closed, hidden or stuck" });
    }, 250);
    const timer = setTimeout(() => end({ over: false, about: result ? "the action is over, and the game doesn't take input yet" : "the action is still going on" }), patience);
    action = game.act(command);
    for (const entry of early) if (of(entry, action)) hear(entry);
  });
}
