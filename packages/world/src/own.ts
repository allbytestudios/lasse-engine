// What a game adds to what a program can see and do: views, questions and actions of its own.
import type { AnyScript } from "./script";

/** Plays, through the same keys and taps as a person. */
export type PlayerCommand =
  /** Presses keys together, for a moment or for some seconds of the game. */
  | { do: "press"; keys: string | readonly string[]; seconds?: number }
  /** Taps a button, by its words or its name, or a place on the screen. */
  | { do: "tap"; button: string }
  | { do: "tap"; x: number; y: number }
  /** Walks to a place in the room, or to something in `look().can` or its name. `near`: it's enough to come this close. */
  | { do: "walk"; to: readonly [number, number] | string; near?: number; run?: boolean }
  /** Walks to something that `look().can` names, and does it there. `does` chooses when there are several things to do. */
  | { do: "use"; thing: string; does?: string; run?: boolean }
  /** The next line of a conversation. */
  | { do: "next" }
  /** Answers, by the words or by the number, counted from 0. */
  | { do: "answer"; choice: string | number }
  /** Moves to a line of the open menu, by its words or its name, and presses it. */
  | { do: "choose"; item: string }
  /** Chooses a square of a board, by its column and row. `grid` is the name of the board, if there are several. */
  | { do: "choose"; square: readonly [number, number]; grid?: string }
  /** Lets time of the game pass, until it takes input again or for some seconds. With `cue`, until an animation comes to the cue with this name, and for `seconds` at most. */
  | { do: "wait"; seconds?: number; cue?: string };

/** What has to be given along. With `?` at the end it can be left out. A list has the words that can be given. */
export type Need = "text" | "number" | "yes or no" | "square" | "text?" | "number?" | "yes or no?" | "square?" | readonly string[];
export type Needs = Readonly<Record<string, Need>>;
type Kind<One> = One extends "text" ? string : One extends "number" ? number : One extends "yes or no" ? boolean : One extends "square" ? readonly [number, number] : One extends readonly (infer Word)[] ? Word : never;
/** What comes with these needs. */
export type Given<These extends Needs> = { readonly [Name in keyof These]: These[Name] extends `${infer One}?` ? Kind<One> | undefined : Kind<These[Name]> };

/** One step of an action: a command like any other, or waiting until something is so, for at most some seconds (default 10). */
export type OwnStep = PlayerCommand | { do: "wait"; until(): boolean; seconds?: number };

export interface ActionOptions<These extends Needs, Owner = unknown> {
  /** What it does, in a sentence, for whoever plays by program. */
  about: string;
  needs?: These;
  /** Whether it can be done now, with this. A text says why not. It is asked again each time, so it must not change anything. Without `given`, it is about the action as such. */
  can?(given?: Given<These>): boolean | string;
  /** What a player would do for it, step by step. Each `yield` is one command, and gives what it ended with. A step that fails ends the whole action. What it returns is in the result. */
  steps(this: Owner, given: Given<These>): Generator<OwnStep, Readonly<Record<string, unknown>> | void, { readonly [more: string]: unknown }>;
}
export interface QuestionOptions<These extends Needs> { about: string; needs?: These; answer(given: Given<These>): unknown }

interface Entry { owner: AnyScript; name: string }
export interface OwnView extends Entry { read(): unknown }
export interface OwnQuestion extends Entry { about: string; needs: Needs; answer(given: Given<Needs>): unknown }
export interface OwnAction extends Entry { about: string; needs: Needs; now(given?: Given<Needs>): true | string; steps(given: Given<Needs>): Generator<OwnStep, Readonly<Record<string, unknown>> | void, { readonly [more: string]: unknown }> }

const kinds = new Set(["text", "number", "yes or no", "square"]);
export const optional = (need: Need): boolean => typeof need === "string" && need.endsWith("?");

/** The views, questions and actions that the scripts of this room have added. Each is there for as long as its script. */
export class Own {
  private readonly all = { view: new Map<string, OwnView>(), question: new Map<string, OwnQuestion>(), action: new Map<string, OwnAction>() };

  get views(): readonly OwnView[] { return [...this.all.view.values()]; }
  get questions(): readonly OwnQuestion[] { return [...this.all.question.values()]; }
  get actions(): readonly OwnAction[] { return [...this.all.action.values()]; }

  /** For the scripts: see `Script.addView`, `addQuestion` and `addAction`. */
  addView(owner: AnyScript, name: string, read: () => unknown): () => void { return this.add("view", { owner, name, read }); }
  addQuestion<These extends Needs>(owner: AnyScript, name: string, { about, needs, answer }: QuestionOptions<These>): () => void {
    return this.add("question", { owner, name, about, needs: this.checked(name, needs), answer: answer as OwnQuestion["answer"] });
  }
  addAction<These extends Needs, Owner extends AnyScript>(owner: Owner, name: string, { about, needs, can = () => true, steps }: ActionOptions<These, Owner>): () => void {
    const now = (given?: Given<Needs>) => {
      const answer = can(given as Given<These> | undefined);
      return answer === true ? true : answer === false ? "not now" : answer;
    };
    return this.add("action", { owner, name, about, needs: this.checked(name, needs), now, steps: (given) => steps.call(owner, given as Given<These>) });
  }

  /** For the world: a script is gone. */
  forget(owner: AnyScript): void {
    for (const some of Object.values(this.all)) for (const [name, one] of some) if (one.owner === owner) some.delete(name);
  }

  private add(what: "view" | "question" | "action", one: OwnView | OwnQuestion | OwnAction): () => void {
    const some = this.all[what] as Map<string, Entry>;
    if (some.has(one.name)) throw new Error(`there is already ${what === "action" ? "an" : "a"} ${what} "${one.name}", from the script on "${some.get(one.name)!.owner.node.name}"`);
    some.set(one.name, one);
    return () => { if (some.get(one.name) === one) some.delete(one.name); };
  }
  private checked(name: string, needs: Needs = {}): Needs {
    for (const [key, need] of Object.entries(needs)) if (typeof need === "string" ? !kinds.has(need.replace(/\?$/, "")) : need.length === 0) throw new Error(`"${name}" can't need ${JSON.stringify(need)} for "${key}". There is ${[...kinds].map((one) => `"${one}"`).join(", ")}, each also with "?" at the end, and a list of words`);
    return needs;
  }
}
