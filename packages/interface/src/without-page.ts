// A game with its interface and nothing else: no page, no pictures, and as fast as the computer can. For tests and for programs that play.
import { defaultKeys, Hands, World, type Recording, type WorldOptions } from "@lasse-engine/world";
import type { Action, Entry, Result, Sight } from "./contract";
import { GameInterface } from "./game-interface";

/** What a program needs for playing, wherever the game is. */
export interface Playable {
  look(): Sight | Promise<Sight>;
  /** Ends when the action is over and the game takes input again. `over: false` means that it didn't come to that. */
  act(command: Action): Result | Promise<Result>;
  /** Asks something that the game itself can answer (`look().questions`). */
  ask(question: string, given?: Readonly<Record<string, unknown>>): Result | Promise<Result>;
  /** The log after a line. */
  since(n: number): { entries: Entry[]; last: number } | Promise<{ entries: Entry[]; last: number }>;
}

export interface WithoutPage extends Playable {
  readonly world: World;
  readonly game: GameInterface;
  /** The game so far, for watching it or playing it again. */
  readonly recording: Recording;
}

/** An action has this many steps to come to its end: three minutes of the game. */
const LONGEST = 10_800;

/** Opens a game without a page. After an error of the game, every further action is refused. */
export async function openWithoutPage({ actions = Object.keys(defaultKeys), ...options }: Omit<WorldOptions, "keys" | "taps" | "points"> & { /** What can be pressed. */ actions?: readonly string[] }): Promise<WithoutPage> {
  const hands = new Hands(actions), world = await World.open({ screen: { width: 800, height: 600 }, ...options, keys: hands.keys, taps: hands.taps, points: hands.points }), game = new GameInterface(world, hands);
  let broken = false;
  return {
    world, game,
    get recording() { return world.recording; },
    look: () => game.look({ ways: true }),
    ask: (question, given) => game.ask(question, given),
    since: (n) => game.since(n, Infinity),
    act(command) {
      if (broken) return { ok: false, why: "cancelled", about: "the game has stopped with an error" };
      let from = game.newest, result: Result | undefined, over = false;
      const number = game.act(command);
      const read = () => {
        const { entries, last } = game.since(from, Infinity);
        from = last;
        for (const entry of entries) {
          if (!("action" in entry) || entry.action !== number) continue;
          if ("result" in entry) ({ result } = entry);
          if (entry.moment === "ready" || entry.moment === "refused") over = true;
        }
      };
      read();
      for (let i = 0; !over && i < LONGEST; i++) {
        try {
          world.update(1 / 60);
        } catch (error) {
          broken = true;
          game.failed(error);
        }
        read();
      }
      if (!over) game.cancel("it never came to an end");
      return { ...(result ?? { ok: false, why: "too long", about: "it never came to an end" }), ...(!over && { over: false }) };
    },
  };
}
