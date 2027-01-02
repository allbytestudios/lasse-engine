import { changesBetween, sameBuild } from "./made";
import type { OtherValue } from "./notes";
import type { Recording } from "./recording";
import { World, type ReplayOptions } from "./world";

/** The first moment at which a game isn't the one of its recording any more. It is looked for once a second and at the end. */
export interface Difference {
  step: number;
  /** Whether something that can be seen, or chance, is different. */
  looks: boolean;
  /** What the game knows and has other values for. Older recordings have none of these. */
  values: OtherValue[];
}

/**
 * - `same`: nothing is different.
 * - `not repeatable`: the same build, and yet another game. Something in it doesn't come from its steps, keys and seed, such as `Math.random`. That is a fault of the game or the engine.
 * - `changed`: the build has changed, and so has the game. Whether that is right is for a person or a test to say.
 * - `different`: the game is another one, and the recording doesn't say enough about its build to know why.
 * - `stopped`: the game had an error.
 */
export type Verdict = "same" | "not repeatable" | "changed" | "different" | "stopped";

export interface Checked {
  verdict: Verdict;
  /** Whether it was played with what the recording was made with. */
  build: "same" | "changed" | "unknown";
  /** What has changed since: `build engine`, `scenes/hall`, `scripts/Chest`. */
  changed: string[];
  /** How many steps were played, and how many there are. */
  steps: number;
  of: number;
  first?: Difference;
  /** In which room it ended and what was remembered then, where that is different. Empty when the game still came to the same end. Undefined when that isn't known. */
  end?: OtherValue[];
  error?: string;
}

/** Plays a whole recording without pictures, and says whether it is still the same game, what isn't, and what has changed since. */
export async function checkRecording(options: ReplayOptions, recording: Recording): Promise<Checked> {
  let world: World | undefined, error: string | undefined;
  try {
    world = await World.replay(options, recording);
    while (world.replaying) world.update(0);
  } catch (thrown) {
    // A recording that doesn't fit the game any more ends here too, such as one that sets something on a node that is gone.
    error = thrown instanceof Error ? thrown.message : String(thrown);
  }
  const now = world?.made ?? World.madeFrom(options), build = sameBuild(recording.made, now), first = world?.difference;
  const verdict: Verdict = error !== undefined ? "stopped" : !first ? "same" : build === "same" ? "not repeatable" : build === "changed" ? "changed" : "different";
  const end = error === undefined ? world?.otherAtEnd?.filter(({ what }) => what === "room" || what.startsWith("memory, ")) : undefined;
  return { verdict, build, changed: recording.made ? changesBetween(recording.made, now) : [], steps: world?.steps ?? 0, of: recording.steps, ...(first && { first }), ...(end && { end }), ...(error !== undefined && { error }) };
}

const say = (value: unknown) => (value === undefined ? "nothing" : JSON.stringify(value));

/** The same in sentences, for a log or a person. */
export function describeChecked({ verdict, build, changed, steps, of, first, end, error }: Checked): string {
  const list = (values: readonly OtherValue[]) => [...values.slice(0, 10).map(({ what, expected, came }) => `  ${what}: expected ${say(expected)}, came ${say(came)}`), ...(values.length > 10 ? [`  and ${values.length - 10} more`] : [])];
  return [
    { same: "It is the same game.", "not repeatable": "The build is the same, but the game isn't: something in it doesn't come from its steps, keys and seed.", changed: "The build has changed, and so has the game.", different: "It is another game. The recording doesn't say enough about its build to know why.", stopped: `The game stopped after step ${steps} of ${of}: ${error}` }[verdict],
    build === "unknown" ? "Whether the build is the same isn't known." : build === "same" ? "It was played with the same build." : `Changed since: ${changed.join(", ")}.`,
    ...(first ? [`First different after step ${first.step} of ${of}${first.looks ? ", also in what is seen or in chance" : ""}${first.values.length > 0 ? ":" : "."}`, ...list(first.values)] : []),
    ...(first && end ? (end.length > 0 ? ["At the end:", ...list(end)] : ["It still came to the same room, and remembers the same."]) : []),
  ].join("\n");
}
