// Makes one picture of a project's files that a closed frame can run. Needs no page.
import { compile, explainError } from "@lasse-engine/studio/src/tools";
import type { GameOptions, NodeFile, ProjectFile } from "@lasse-engine/world";

/** The endings of the files that belong to a game. */
export const endings = { code: ".ts", scene: ".scene", settings: "game.json" } as const;

/** What a `game.json` can have: everything of a project except its scenes, which have their own files. All of it can be left out. */
export interface GameFile extends Partial<Omit<ProjectFile, "scenes">>, Partial<Pick<GameOptions, "images" | "screen" | "keys" | "touch">> {
  /** The sounds themselves. `sounds` gives them their names and says how loud they are, as in every project. */
  recordings?: NonNullable<GameOptions["sounds"]>;
  /** The scene that Run starts when none was chosen yet. */
  start?: string;
}

/** The text of files, by path. */
export type Texts = Readonly<Record<string, string>>;

export interface Build {
  /** Counts up with each change, and comes with everything that a run of it says. */
  number: number;
  /** The folder that the game is in, such as "battle/", or "". */
  folder: string;
  /** The files it was made from, as they were. */
  texts: Texts;
  scripts: { path: string; code: string }[];
  game: GameFile;
  scenes: Record<string, NodeFile>;
}

/** Something in a file that keeps a build from being made, or a run from going on. */
export interface Mistake { message: string; path?: string; line?: number }

export class BuildError extends Error {
  constructor(readonly mistake: Mistake) {
    super(`${mistake.path ?? "build"}: ${mistake.message}`);
  }
}

const isGameFile = (path: string) => path.endsWith(endings.code) || path.endsWith(endings.scene) || path === endings.settings || path.endsWith(`/${endings.settings}`);

/** The folder of the game that a file belongs to: the nearest one around it with a `game.json`, or the whole project. */
export function folderOf(path: string, paths: readonly string[]): string {
  for (let end = path.lastIndexOf("/"); end >= 0; end = path.lastIndexOf("/", end - 1)) {
    const folder = path.slice(0, end + 1);
    if (paths.includes(folder + endings.settings)) return folder;
    if (end === 0) break;
  }
  return "";
}

/** The files of the game in this folder. Another game in a folder of its own isn't a part of it. */
export const filesOf = (folder: string, paths: readonly string[]): string[] => paths.filter((path) => isGameFile(path) && path.startsWith(folder) && folderOf(path, paths) === folder);

/** `battle/fight.scene` is the scene `fight` of the game in `battle/`. */
export const sceneName = (path: string, folder: string): string => path.slice(folder.length, -endings.scene.length);

/** Compiles and checks every file, so that a mistake is found before anything is replaced. Throws a `BuildError`. */
export function makeBuild(number: number, folder: string, texts: Texts): Build {
  const build: Build = { number, folder, texts: { ...texts }, scripts: [], game: {}, scenes: {} };
  for (const [path, source] of Object.entries(texts)) {
    if (path.endsWith(endings.code)) {
      const made = compile(source, "loops", { above: [] });
      if ("error" in made) throw new BuildError({ path, message: made.stopped ? `${made.error}.` : `${explainError(made.error) ?? `This can't be read: ${made.error}.`} The mistake could also be just before this.`, ...(made.line !== undefined && { line: made.line }) });
      build.scripts.push({ path, code: made.code });
    } else if (path.endsWith(endings.scene)) build.scenes[sceneName(path, folder)] = readObject(path, source) as NodeFile;
    else build.game = readObject(path, source) as GameFile;
  }
  if (Object.keys(build.scenes).length === 0) throw new BuildError({ message: "There is no scene to run yet." });
  return build;
}

/** Looks for what keeps a file of data from being read. Undefined when nothing does. */
export function jsonMistake(source: string): { message: string; line?: number } | undefined {
  try {
    const read: unknown = JSON.parse(source);
    return typeof read === "object" && read !== null && !Array.isArray(read) ? undefined : { message: "This file has to begin with { and end with }.", line: 1 };
  } catch (error) {
    const { message } = error as Error, line = message.match(/line (\d+)/)?.[1], at = message.match(/position (\d+)/)?.[1];
    const found = line !== undefined ? Number(line) : at !== undefined ? source.slice(0, Number(at)).split("\n").length : /end of/.test(message) ? source.trimEnd().split("\n").length : undefined;
    return { message: "This can't be read. Look for a missing comma, quote or bracket here or just before, or a comma too many.", ...(found !== undefined && { line: found }) };
  }
}

function readObject(path: string, source: string): object {
  const mistake = jsonMistake(source);
  if (mistake) throw new BuildError({ path, ...mistake });
  return JSON.parse(source) as object;
}

/** Which files are different now from what this build was made of, also new and removed ones. */
export function changedSince(build: Build, texts: Texts): string[] {
  return [...new Set([...Object.keys(build.texts), ...Object.keys(texts)])].filter((path) => build.texts[path] !== texts[path]);
}
