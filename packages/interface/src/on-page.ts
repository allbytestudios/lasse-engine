// A game that runs on a page, for a program in the same page that plays it.
import type { GameView } from "@lasse-engine/world";
import type { Entry, Result } from "./contract";
import { GameInterface } from "./game-interface";
import type { Playable } from "./without-page";

/** An action has this many steps to come to its end: three minutes of the game. */
const LONGEST = 10_800;

/** Lets a program play the game that `showGame` shows, at its own speed. `close` gives the controls back. While the page can't be seen, the game stands still and so does the program. */
export function playOnPage({ world, hands }: Pick<GameView, "world" | "hands">): Playable & { readonly game: GameInterface; close(): void } {
  const game = new GameInterface(world, hands);
  const failed = (event: ErrorEvent | PromiseRejectionEvent) => game.failed("reason" in event ? event.reason : event.error ?? event.message);
  addEventListener("error", failed);
  addEventListener("unhandledrejection", failed);
  return {
    game,
    look: () => game.look({ ways: true }),
    ask: (question, given) => game.ask(question, given),
    since: (n) => game.since(n, Infinity),
    act: (command) => new Promise((resolve) => {
      const from = game.newest, begun = world.steps;
      let number: number | undefined, result: Result | undefined;
      const end = (over: boolean) => {
        for (const off of offs) off();
        resolve({ ...(result ?? { ok: false, why: "too long", about: "it never came to an end" }), ...(!over && { over: false }) });
      };
      const hear = (entry: Entry) => {
        if ("happened" in entry && entry.happened === "error") return queueMicrotask(() => end(true));
        if (!("action" in entry) || entry.action !== number) return;
        if ("result" in entry) ({ result } = entry);
        if (entry.moment === "ready" || entry.moment === "refused") end(true);
      };
      const offs = [game.on("entry", hear), world.on("step", (step) => {
        if (step - begun <= LONGEST) return;
        end(false);
        game.cancel("it never came to an end");
      })];
      number = game.act(command);
      // What happened at once came before its number was known.
      for (const entry of game.since(from, Infinity).entries) hear(entry);
    }),
    close() {
      removeEventListener("error", failed);
      removeEventListener("unhandledrejection", failed);
      game.destroy();
    },
  };
}
