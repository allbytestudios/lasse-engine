// What a game was made from, so that a recording can say whether it is played again with the same one.
import type { ProjectFile } from "./files";
import type { Scripts } from "./script";

/** What a game was made from. */
export interface Made {
  /** Names of builds, as whoever shows the game gave them: `{ engine: "4850d0d", game: "1.2" }`. */
  build?: { [what: string]: string };
  /** A short number for each part: `scenes/hall`, `talk`, `scripts/Chest`. It is another one when that part has changed. */
  parts: { [part: string]: string };
}

const known = new WeakMap<object, string>();

/** Large files are only read once. */
function shortOf(part: unknown): string {
  const isKept = (typeof part === "object" && part !== null) || typeof part === "function", before = isKept ? known.get(part) : undefined;
  if (before !== undefined) return before;
  const text = typeof part === "function" ? String(part) : (JSON.stringify(part) ?? "");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  const short = (hash >>> 0).toString(36);
  if (isKept) known.set(part, short);
  return short;
}

export function madeFrom(project: ProjectFile, scripts: Scripts, build?: Readonly<Record<string, string>>): Made {
  const { scenes, ...more } = project, parts: Made["parts"] = {};
  for (const [name, part] of Object.entries(more)) if (part !== undefined) parts[name] = shortOf(part);
  for (const [name, scene] of Object.entries(scenes)) parts[`scenes/${name}`] = shortOf(scene);
  for (const [name, script] of Object.entries(scripts)) parts[`scripts/${name}`] = shortOf(script);
  return { ...(build && Object.keys(build).length > 0 && { build: { ...build } }), parts };
}

/** Everything that isn't the same in both: `build engine`, `scenes/hall`. What only one of them names a build of isn't known, so it isn't in here. */
export function changesBetween(before: Made, now: Made): string[] {
  const builds = Object.keys(before.build ?? {}).filter((what) => now.build?.[what] !== undefined && now.build[what] !== before.build![what]);
  const parts = [...new Set([...Object.keys(before.parts), ...Object.keys(now.parts)])].filter((part) => before.parts[part] !== now.parts[part]);
  return [...builds.map((what) => `build ${what}`), ...parts];
}

/** Whether all of it is the same. Without names of builds on both sides nobody can know, because then only the files and the scripts themselves were compared. */
export function sameBuild(before: Made | undefined, now: Made): "same" | "changed" | "unknown" {
  if (!before) return "unknown";
  if (changesBetween(before, now).length > 0) return "changed";
  const [one, other] = [before.build ?? {}, now.build ?? {}], names = new Set([...Object.keys(one), ...Object.keys(other)]);
  return names.size > 0 && [...names].every((what) => one[what] === other[what]) ? "same" : "unknown";
}
