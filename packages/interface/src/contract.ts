// What a program can ask of a running game, and what it hears back. This is the whole agreement between the two: nothing in it says who is asking, or why.
import type { Change, PlayerCommand, Inside, Look, Needs } from "@lasse-engine/world";

/** Counts up when something here changes its meaning. */
export const CONTRACT = 1;

/** Plays, through the same keys and taps as a person. */
export type Action =
  | PlayerCommand
  /** One that the game itself has added (`Script.addAction`), such as `{ do: "game", action: "use item", with: { item: "Potion" } }`. `look().actions` has them. */
  | { do: "game"; action: string; with?: Readonly<Record<string, unknown>> };

/** Sets something up without playing. It is marked in the log, and never shows that a player can do it. */
export type Preparation = { do: "prepare"; change: Change };

/** Why an action was refused, or ended without what was asked for. */
export type Why =
  /** The command itself is wrong. */
  | "bad command"
  /** Another action is going on. */
  | "busy"
  /** The game doesn't take this now. `state.waitsFor` says what it waits for. */
  | "not ready"
  /** Nothing here is called that. */
  | "unknown"
  /** It is there, and can't be done now. */
  | "not now"
  /** Nobody can get there. */
  | "no way"
  /** The way was free before, and now something is in it. */
  | "blocked"
  /** Something else began first: a conversation, an event, another room. */
  | "interrupted"
  /** It was carried out, and the game did nothing. */
  | "no effect"
  /** It took more steps than it may. */
  | "too long"
  /** The code that the game has for this action has a mistake. */
  | "broken"
  /** Whoever gave the command took it back, or the game was closed. */
  | "cancelled";

/** How things are for someone who wants to do something. */
export interface State {
  step: number;
  /** Seconds of the game. */
  time: number;
  room: string;
  /** Whether the game takes input now. */
  ready: boolean;
  /** Without input: for the room that is changing, or for something that happens by itself. */
  waitsFor?: "room" | "story";
  /** What the keys are for now: `player` for walking, `talk` for a conversation, or a name that the game chose, such as `menu`. */
  keys: string;
  /** Who has the controls. */
  holder: "person" | "program";
  /** The action that is going on. */
  action?: number;
}

/** The end of an action. */
export interface Result {
  ok: boolean;
  why?: Why;
  /** In words. */
  about?: string;
  /** Anything else worth knowing, such as where the player came to. */
  [more: string]: unknown;
}

/** One line of the log. The step and the number of the action are the same in all logs, so that they can be put next to each other. */
export type Entry = { n: number; step: number } & (
  /** Every action is received, then accepted or refused. An accepted one is done once, and then ready once. */
  | { action: number; moment: "received"; command: Action }
  | { action: number; moment: "accepted" }
  | { action: number; moment: "refused"; result: Result }
  | { action: number; moment: "done"; result: Result }
  | { action: number; moment: "ready"; state: State }
  /** Something was set up without playing. */
  | { prepared: Change }
  /** What happened in the game, whoever did it. */
  | { happened: "room"; room: string }
  | { happened: "event"; event: string; what: "begins" | "ends" }
  | { happened: "says"; who?: string; text: string; choices?: readonly string[] }
  | { happened: "used"; thing: string; does: string }
  /** An animation came to a cue with a name, such as the moment of a hit. */
  | { happened: "cue"; cue: string; of: string; animation: string; frame: number }
  | { happened: "report"; name: string; value?: unknown }
  | { happened: "keys"; keys: string }
  | { happened: "error"; message: string }
);
/** `Entry` without what the log itself adds. */
export type News = Entry extends infer One ? (One extends unknown ? Omit<One, "n" | "step"> : never) : never;

/** Something that can be done in the room. */
export interface Can {
  /** Its name, with the names of what it is in. */
  thing: string;
  does: string;
  by: "use" | "enter";
  x: number;
  y: number;
  /** True, or why not. */
  now: true | string;
  /** Whether the player already stands right for it. */
  near: boolean;
  /** Whether the player can get there, or why not. Only when it was asked for. */
  way?: true | string;
}

/** What someone who plays could notice now. */
export interface Sight extends Look {
  /** The last cue of an animation that came, and in which step. */
  cue?: { cue: string; of: string; step: number };
  state: State;
  can: Can[];
  /** The buttons on the screen, by their words. */
  buttons: { button: string; name: string; on: boolean }[];
  /** The boards on the screen, if there are any. */
  boards?: Board[];
  /** What the game itself has added to this, by name (`Script.addView`). */
  views?: Record<string, unknown>;
  /** The actions that the game itself has added. */
  actions?: Own[];
  /** The questions that the game answers (`Script.addQuestion`). */
  questions?: Omit<Own, "now">[];
}

/** An action or a question of the game's own. */
export interface Own { name: string; about: string; needs: Needs; /** True, or why not. */ now: true | string }

/** A board of squares. A square is its column and its row, counted from 0 at the upper left. */
export interface Board {
  grid: string;
  columns: number;
  rows: number;
  /** What is where. */
  things: { thing: string; square: readonly [number, number]; /** Columns and rows, when it covers more than one square. That one is its upper left then. */ size?: readonly [number, number] }[];
  /** One line for each row, when the squares aren't all alike: "." is an empty one, a space is none, and the other signs are in `kinds`. */
  squares?: string[];
  kinds?: Readonly<Record<string, { name?: string; blocks?: boolean; hides?: boolean; cost?: number }>>;
  /** The marked squares, by the name of the mark. */
  marks: { mark: string; squares: readonly (readonly [number, number])[]; text?: string }[];
  /** The squares that can be chosen now. */
  choices: readonly (readonly [number, number])[];
}

/** What only the inside of the game knows. It is for finding faults, and nobody should play with it. */
export interface Hidden {
  state: State;
  nodes: Inside[];
  /** What can be done but not noticed before, such as a place where something begins. */
  secret: Can[];
  events: { name: string; about: string; done: boolean; ready: boolean }[];
  memory: Record<string, unknown>;
}
