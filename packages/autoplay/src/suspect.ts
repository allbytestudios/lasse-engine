// Whose fault is it? Names the layer where the search should begin, what speaks for it, and how to make sure. See docs/engine/LAYERS.md, section 5.
import type { Action, Entry, Result, Sight } from "@lasse-engine/interface";

/**
 * - `data`: what was given to Autoplay for this game, such as its goals.
 * - `autoplay`: the code of Autoplay, which is the same for every game.
 * - `game`: the rules, rooms and scripts of this game.
 * - `engine`: the engine, with the interface that programs play through.
 * - `setup`: nothing can be said, because the page was closed, paused or an old build.
 * - `nobody`: it belongs to playing, such as a conversation that began on the way.
 */
export type Layer = "data" | "autoplay" | "game" | "engine" | "setup" | "nobody";

export interface Suspect {
  layer: Layer;
  /** What speaks for it. */
  because: string;
  /** What would show that it is another layer. */
  check: string;
}

const sameByHand = "Do the same with the keys, without Autoplay. If it works then, it isn't the game", smallScene = "Build it in a small scene without this game. If it happens there too, it is the engine";

/** For an action that failed. `from` says who chose it: the data for this game, or Autoplay itself. `before` is what was seen right before it. */
export function suspectOf(command: Action, result: Result, { from = "autoplay", before }: { from?: "data" | "autoplay"; before?: Sight } = {}): Suspect | undefined {
  if (result.ok && result.over !== false) return undefined;
  const { why, about = "" } = result, own = command.do === "game", step = typeof result.step === "number";
  const is = (layer: Layer, because: string, check: string): Suspect => ({ layer, because, check });
  if (result.setup !== undefined) return is("setup", String(result.setup), "Open the page again, compare the builds, and play it once more");
  if (why === "broken") return is("game", about, "The message names the action whose code it is");
  if (result.over === false && why === undefined) return is("engine", "every action has to end, and this one didn't", sameByHand);
  switch (why) {
    case "no effect": return is("game", "the input arrived, and the game did nothing with it", smallScene);
    case "too long": return own ? is("game", `its own action waits for something that doesn't come: ${about}`, sameByHand) : is("engine", "every action has to end in time, and this one didn't", sameByHand);
    case "unknown": case "bad command":
      // The names in the steps of the game's own action come from the game.
      if (own && step) return is("game", `its own action asks for something that isn't there: ${about}`, sameByHand);
      return from === "data" ? is("data", `it names something that isn't there or isn't allowed: ${about}`, "Look at what `look` lists at that moment, and compare the names") : is("autoplay", `it asked for something that it wasn't offered: ${about}`, "Compare the command with what `look` gave right before it");
    case "not now": {
      if (own && step) return is("game", `its own action said that it can be done, and then couldn't go on: ${about}`, sameByHand);
      if (command.do === "use" && before?.can.some(({ thing, does, now }) => thing === command.thing && (command.does ?? does) === does && now === true)) return is("engine", `\`look\` said that it can be done, and the action was refused: ${about}`, "See whether what the game answers in `can` changes without any time passing. Then it is the game");
      return is(from, `it was chosen although it isn't possible now: ${about}`, "See what `look` said about it right before");
    }
    case "no way": return is(from, `nobody can get there from here: ${about}`, "See whether a person gets there. If so, it is the engine. If nobody should ever be shut in there, it is the room");
    case "blocked": return is("nobody", "something came into the way", "If it happens every time, see what stands there");
    default: return is("nobody", about || "something else began first, or it was taken back", "If it happens every time, see what begins there");
  }
}

/** Whether the game can't go on after an action. `entries` is what happened since, and `sight` what is seen now. */
export function endOf(command: Action, result: Result, { entries, before, sight }: { entries: readonly Entry[]; before: Sight; sight: Sight }): { what: "error" | "hangs"; about: string; suspect: Suspect } | undefined {
  const error = entries.find((entry) => "happened" in entry && entry.happened === "error");
  if (error && "message" in error) return { what: "error", about: error.message, suspect: { layer: "game", because: "its code was running when it stopped", check: "Play the recording again, without Autoplay. If a small scene without this game stops as well, it is the engine" } };
  // `next` says with `over` whether the conversation is.
  if (result.over !== false || command.do === "next") return undefined;
  return { what: "hangs", about: `${command.do} never came to an end`, suspect: sight.state.waitsFor === "story" ? { layer: "game", because: "something that happens by itself never gets to its end", check: "See in `state` and in the log which event began last" } : suspectOf(command, { ok: false, over: false }, { before })! };
}

/** One line for a report. */
export const describeSuspect = ({ layer, because, check }: Suspect): string => `First suspect: ${{ data: "the data for Autoplay", autoplay: "Autoplay itself", game: "the game", engine: "the engine", setup: "the setup", nobody: "nobody" }[layer]}, because ${because}. To be sure: ${check}.`;
