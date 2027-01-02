// What the code tabs and the scene tabs of a project share: its files, which scene Run starts, and what went wrong last.
import { Emitter } from "@lasse-engine/core";
import { BuildError, endings, folderOf, type Build, type Files, type Mistake, type Settings } from "@lasse-engine/player";

export class Bench extends Emitter<{
  /** Someone wants to run this scene, by its path. */
  run: string;
  /** What keeps the files from running, or stopped the run. Undefined once it's over. */
  mistake: Mistake | undefined;
  /** The files were changed from outside, and whatever runs with them begins again. */
  again: void;
}> {
  mistake: Mistake | undefined;
  /** The scene that was run last in each game, by the folder of the game. */
  private readonly last = new Map<string, string>();
  /** How the scene tab begins a scene, by its path: values for its settings, such as how far the game is. */
  readonly starts = new Map<string, Settings>();
  private readonly wanted = new Set<string>();

  constructor(readonly files: Files) {
    super();
    files.on("arranged", (moves) => {
      const scenes = [...this.last.values()].map((scene) => (moves.has(scene) ? moves.get(scene) : scene));
      this.last.clear();
      for (const scene of scenes) if (scene !== undefined && files.paths.includes(scene)) this.last.set(folderOf(scene, files.paths), scene);
      // It may be about a file that is somewhere else now.
      if (this.mistake) this.show(undefined);
    });
  }

  /** The path of the scene that Run starts from this file: the last one that was played, or else the one where the game starts. */
  async sceneFor(path: string): Promise<string> {
    if (path.endsWith(endings.scene)) return path;
    const last = this.last.get(folderOf(path, this.files.paths));
    // Its tab makes the build, and says what is wrong next to the scene that is still there.
    if (last !== undefined) return last;
    const { folder, game: { start }, scenes } = await this.build(path), all = Object.keys(scenes);
    if (start !== undefined && !(start in scenes)) throw this.wrong({ path: `${folder}${endings.settings}`, message: `The game starts with "${start}", but there is no such scene. There is ${all.map((name) => `"${name}"`).join(", ")}.` });
    return `${folder}${start ?? all[0]!}${endings.scene}`;
  }

  async build(path: string): Promise<Build> {
    try {
      const build = await this.files.build(path);
      this.show(undefined);
      return build;
    } catch (error) {
      throw error instanceof BuildError ? this.wrong(error.mistake) : error;
    }
  }

  played(build: Build, scene: string): void { this.last.set(build.folder, scene); }

  /** Runs it in its tab, also if that is only opening now. */
  ask(scene: string): void {
    this.wanted.add(scene);
    this.emit("run", scene);
  }

  /** For the tab of a scene: whether someone wants it to run. It only counts once. */
  take(scene: string): boolean { return this.wanted.delete(scene); }

  show(mistake: Mistake | undefined): void {
    this.mistake = mistake;
    this.emit("mistake", mistake);
  }

  private wrong(mistake: Mistake): BuildError {
    this.show(mistake);
    return new BuildError(mistake);
  }
}
