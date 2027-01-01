// The files of a project as they are now. Code tabs, running scenes, notebooks and tests all use the same ones, so there is never a second copy.
import { Emitter } from "@lasse-engine/core";
import { BuildError, changedSince, filesOf, folderOf, makeBuild, type Build } from "./build";

/** Where changed files are kept. Only what is different from the project itself is saved. */
export interface ChangeStore {
  load(path: string): Promise<string | undefined>;
  save(path: string, text: string | undefined): void | Promise<void>;
}

export interface FilesOptions {
  /** Every file of the project, by path. */
  paths: readonly string[];
  /** Gives a file as it is in the project, before anyone changed it. */
  load(path: string): Promise<string>;
  /** Without it, changes are gone when the page closes. */
  store?: ChangeStore;
}

export class Files extends Emitter<{ change: string }> {
  private readonly loading = new Map<string, Promise<void>>();
  private readonly originals = new Map<string, string>();
  private readonly texts = new Map<string, string>();
  private readonly builds = new Map<string, Build>();

  constructor(private readonly options: FilesOptions) { super(); }

  get paths(): readonly string[] { return this.options.paths; }

  /** The text of a file as it is now. */
  async open(path: string): Promise<string> {
    let loading = this.loading.get(path);
    if (!loading) {
      loading = Promise.all([this.options.load(path), this.options.store?.load(path)]).then(([original, changed]) => {
        // Files from Windows have other line ends than an editor gives.
        original = original.replaceAll("\r\n", "\n");
        this.originals.set(path, original);
        this.texts.set(path, changed ?? original);
      });
      this.loading.set(path, loading);
      loading.catch(() => this.loading.delete(path)); // it can be tried again
    }
    await loading;
    return this.texts.get(path)!;
  }

  /** The text of a file that is open. */
  textOf(path: string): string {
    const text = this.texts.get(path);
    if (text === undefined) throw new Error(`${path} isn't open`);
    return text;
  }

  /** Changes a file that is open. */
  write(path: string, text: string): void {
    if (this.textOf(path) === text) return;
    this.texts.set(path, text);
    void this.options.store?.save(path, this.isChanged(path) ? text : undefined);
    this.emit("change", path);
  }

  /** Whether it is different from the project's own version. */
  isChanged(path: string): boolean { return this.texts.get(path) !== this.originals.get(path); }

  /** Goes back to the project's own version. */
  reset(path: string): void { this.write(path, this.originals.get(path)!); }

  /** The files that are different from the project's own versions. Opens all of them. */
  async allChanged(): Promise<string[]> {
    await Promise.all(this.paths.map((path) => this.open(path)));
    return this.paths.filter((path) => this.isChanged(path));
  }

  /** A build of the game that this file belongs to. Without a change since the last one, it is the same build. Throws a `BuildError`. */
  async build(path: string): Promise<Build> {
    const folder = folderOf(path, this.paths), mine = filesOf(folder, this.paths);
    try {
      await Promise.all(mine.map((one) => this.open(one)));
    } catch (error) {
      console.warn("A file of the game couldn't be loaded", error);
      throw new BuildError({ message: "A file of this game couldn't be loaded. Check the connection, and try again." });
    }
    const texts = Object.fromEntries(mine.map((one) => [one, this.texts.get(one)!])), last = this.builds.get(folder);
    if (last && changedSince(last, texts).length === 0) return last;
    const build = makeBuild((last?.number ?? 0) + 1, folder, texts);
    this.builds.set(folder, build);
    return build;
  }

  /** The files that were changed after this build. */
  changedSince(build: Build): string[] {
    return changedSince(build, Object.fromEntries(Object.keys(build.texts).map((path) => [path, this.texts.get(path)!])));
  }
}
