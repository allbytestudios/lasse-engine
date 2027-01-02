import { Emitter } from "@lasse-engine/core";
import type { Hold } from "./control";
import type { OfferOptions } from "./offers";
import type { ActionOptions, Needs, QuestionOptions } from "./own";
import type { SpeakOptions } from "./dialogue";
import type { AnyNode, Character, Node } from "./nodes";
import type { Numbers, TweenOptions } from "./tweens";
import type { Steps, StoryOptions } from "./stories";
import type { TalkOptions } from "./talk";
import type { World } from "./world";

/**
 * What a node does. Extend it, and attach it to a node in the scene file. Its fields are settings: the file can give them another value.
 * Several small scripts on one node work better than one long one.
 */
export abstract class Script<On extends AnyNode = Node, Signals extends object = object> extends Emitter<Signals> {
  /** What it is attached to, and the world that is in. The engine sets them before `ready`. */
  readonly node!: On;
  readonly world!: World;

  /** A name for this node that no other one in the game has. Use it to keep something in `world.memory` while the player is in another room. */
  get key(): string {
    const names: string[] = [];
    for (let node: AnyNode = this.node; node.parent; node = node.parent) names.unshift(node.name);
    return [this.world.room, ...names].join("/");
  }

  /** Calls once, after this many seconds of the game. It waits while the game is paused, and is cancelled with its node. Gives a function that cancels it. */
  after(seconds: number, call: () => void): () => void {
    return this.world.timers.after(seconds, call, this);
  }

  /** The same, again and again. */
  every(seconds: number, call: () => void): () => void {
    return this.world.timers.every(seconds, call, this);
  }

  /**
   * Changes numbers of a node bit by bit, such as `this.tween(this.node, { alpha: 0, y: 20 }, 0.5)`. It goes on by itself in the time of the game, and is cancelled
   * with its node. Gives a function that cancels it.
   */
  tween<Target extends object>(target: Target, to: Numbers<Target>, seconds: number, options?: TweenOptions): () => void {
    return this.world.tweens.add(this, target, to, seconds, options);
  }

  /**
   * Starts a conversation: `this.talk({ who: "Ben", lines: ["Hello!", "Tea?"], choices: ["Yes", "No"], then: (choice) => … })`. The player can't do anything else until
   * it is over. There is one at a time: `world.talk.open` says if there is one. It is cancelled with its node. Gives a function that cancels it.
   */
  talk(options: TalkOptions): () => void {
    return this.world.talk.start(this, options);
  }

  /**
   * Starts a dialogue of the project by its name: `this.speak("ben", { beside: [player, this.node] })`. It takes something that fits now and wasn't said last.
   * Gives a function that cancels it, or undefined when there is nothing to say.
   */
  speak(dialogue: string, options?: SpeakOptions): (() => void) | undefined {
    return this.world.dialogues.start(this, dialogue, options);
  }

  /**
   * Lets things happen one after the other. Each `yield` waits: for seconds, for something that calls what it is given, or for a list of those at once.
   *
   *     this.story(function* () {
   *       yield (then) => walk.to({ x: 40, y: 10 }, { then });
   *       yield 0.5;
   *       const answer = yield (then) => ben.talk({ lines: ["Tea?"], choices: ["Yes", "No"], then });
   *     });
   *
   * The player can't do anything else until it is over, unless it is `free`. It is cancelled with its node. Gives a function that cancels it.
   */
  story(steps: (this: this) => Steps, options?: StoryOptions): () => void {
    return this.world.stories.start(this, steps.call(this), options);
  }

  /**
   * Takes the keys from the player, for something that isn't walking, such as a fight or a menu: `const keys = this.takeKeys("fight", (action) => …)`. `press` hears what
   * is pressed, and `keys.isDown` says what is held. Whatever comes later has them first, such as a conversation in the fight, and then they come back here by themselves.
   * `keys.release()` gives them back. That also happens when its node is removed.
   */
  takeKeys(name: string, press?: (action: string) => void): Hold {
    return this.world.takeKeys(this, name, press);
  }

  /**
   * Waits for the next key or button, whatever it does in the game, so that a player can choose one: `this.nextKey((code) => …)`. Until then the keys do nothing else, and
   * the mouse and taps go on as always. `code` is a name such as `KeyK`, `PadSouth` or `StickUp`. Another `nextKey` takes its place. It is cancelled with its node. Gives a function that
   * cancels it. What the keys do is in `world.keyMap`.
   */
  nextKey(then: (code: string) => void): () => void {
    return this.world.askForKey(this, then);
  }

  /**
   * Says what the player can do here: `this.offer({ does: "open", can: () => !this.open, then: (who) => … })`. Without more, they stand in the Area called `reach`, look
   * at this node and press `use`. With `by: "enter"`, walking into an area is enough. Whoever plays by program sees the same. It ends with its node. Gives a function
   * that takes it back.
   */
  offer(options: OfferOptions): () => void { return this.world.offers.add(this, options); }

  /**
   * Adds to what a program can see, for what only this game has: `this.addView("fight", () => ({ turn: "fox", health: "9/13" }))`. It is in `look().views`, and read again each
   * time, so it must not change anything. **Only what a player can see or hear belongs in it.** It ends with its node. Gives a function that takes it back.
   */
  addView(name: string, read: () => unknown): () => void { return this.world.own.addView(this, name, read); }

  /** Lets a program ask something that a player could find out without doing anything, such as how far someone can walk: `this.addQuestion("reach", { about: "…", answer: () => squares })`. It must not change anything. */
  addQuestion<const These extends Needs = {}>(name: string, options: QuestionOptions<These>): () => void { return this.world.own.addQuestion(this, name, options); }

  /**
   * Adds something that a program can do in one go, though a player needs several steps for it. It only presses what a player presses:
   *
   *     this.addAction("use item", {
   *       about: "Uses something from the bag", needs: { item: "text", on: "square" },
   *       can: () => !this.acted || "has acted",
   *       *steps({ item, on }) {
   *         yield { do: "choose", item: "Items" };
   *         yield { do: "choose", item };
   *         yield { do: "choose", square: on };
   *         yield { do: "wait", until: () => this.acted };
   *       },
   *     });
   *
   * It carries out and never decides: what has to be chosen is in `needs`. It ends with its node. Gives a function that takes it back.
   */
  addAction<const These extends Needs = {}>(name: string, options: ActionOptions<These, this>): () => void { return this.world.own.addAction(this, name, options); }

  /** Tells whoever shows this scene that something has happened, such as `this.report("finished", { winner: "fox" })`. */
  report(name: string, value?: unknown): void { this.world.emit("report", { name, value }); }

  /** Once, when the whole scene is there. */
  ready(): void {}
  /** In every update. `dt` is how many seconds have passed. */
  update(_dt: number): void {}
  /** When someone comes from another room to this node, before `ready`. */
  arrive(_who: Character): void {}
  /** When its node is removed. */
  removed(): void {}
}

/** A script of any kind, whatever it is attached to and can tell its listeners. */
export type AnyScript = Script<any, any>;
export type ScriptClass<Made extends AnyScript = AnyScript> = new () => Made;
/** The scripts a project has, by the name its scene files use. */
export type Scripts = Readonly<Record<string, ScriptClass>>;
