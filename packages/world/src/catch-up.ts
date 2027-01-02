import type { World } from "./world";

/** It took longer than it may to play a recording up to its end. */
export class TooLong extends Error {}

/** So long it plays without letting anything else have a turn, in milliseconds. */
const TURN = 30;

/** Plays the recording that a world follows up to its end, as fast as it can and without pictures. The page stays alive meanwhile. */
export async function catchUp(world: World, most = 8000): Promise<void> {
  const begun = performance.now(), { port1, port2 } = new MessageChannel();
  try {
    while (world.replaying) {
      for (const from = performance.now(); world.replaying && performance.now() - from < TURN;) world.update(0);
      if (!world.replaying) return;
      if (performance.now() - begun > most) throw new TooLong(`after ${Math.round(most / 1000)} seconds only step ${world.steps} was reached`);
      // Unlike a timer, this also comes at once when the page can't be seen.
      await new Promise((next) => { port1.onmessage = next; port2.postMessage(undefined); });
    }
  } finally {
    port1.close();
  }
}
