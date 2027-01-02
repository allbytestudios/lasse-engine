// Puts a new version of a file in its place in one go, so that it is never half written.
import { rename } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

/** On Windows a file can't be replaced while another program has it open, such as one that looks for viruses. That is over in a moment. */
const HELD = ["EPERM", "EBUSY", "EACCES"], TRIES = 8;

/** Gives false when the file was changed by someone else while this waited. Then nothing has happened. */
export async function putInPlace(beside, place, isStill, move = rename) {
  for (let i = 0; ; i++) {
    try {
      await move(beside, place);
      return true;
    } catch (error) {
      if (!HELD.includes(error.code) || i === TRIES) throw error;
    }
    await wait(Math.min(200, 10 * 2 ** i)); // about a second in all
    if (!(await isStill())) return false;
  }
}
