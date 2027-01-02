// The files of a project as they are now. Code tabs, running scenes, notebooks and tests all use the same ones, so there is never a second copy.
import { Emitter } from "@lasse-engine/core";
import { BuildError, changedSince, filesOf, folderOf, makeBuild, type Build } from "./build";
import { afterMoves, namesIn, type Doubt, type Named } from "./names";
import { around, lastOf, resolve } from "./paths";

/** Where changed files are kept. Only what is different from the project itself is saved. Names that begin with // are not paths: they are files that someone made, and the list of what has moved. */
export interface ChangeStore {
  load(name: string): Promise<string | undefined>;
  save(name: string, text: string | undefined): void | Promise<void>;
}

export interface FilesOptions {
  /** Every file of the project, by path. */
  paths: readonly string[];
  /** Gives a file as it is in the project, before anyone changed it. */
  load(path: string): Promise<string>;
  /** Without it, changes are gone when the page closes. */
  store?: ChangeStore;
  /** The ones of `paths` that are ready-made. They are locked against changes by accident, until someone unlocks them. */
  given?: readonly string[];
}

/** A file, wherever it is by now. */
export interface FileHere {
  /** Never changes: the path that it had in the project at first, or something that begins with // for one that was made later. */
  readonly key: string;
  readonly path: string;
}

interface Entry {
  readonly key: string;
  path: string;
  /** It is one of the project's own, and was here at first. */
  readonly start?: string;
  text?: string;
  /** As the project has it. */
  original?: string;
  /** The same, with the names of the files that have moved since. */
  first?: string;
  loading?: Promise<void>;
}

/** What is kept about the places of files. Texts are kept on their own. */
interface Kept {
  /** Where the project's own files are now, by their first path. Null for one that was deleted. */
  moved: Record<string, string | null>;
  /** The files that someone made, by their key. */
  made: Record<string, string>;
  /** Folders with nothing in them. All others are there because of their files. */
  folders: string[];
  /** Which file was at a path before. */
  was: Record<string, string>;
  /** The number of the next file that is made. It is never used twice. */
  next: number;
  /** The ready-made files that someone unlocked, by their key. */
  unlocked: string[];
}
const LIST = "//list";

/** The new path of each file that has moved, and undefined for one that is gone. */
export type Moves = ReadonlyMap<string, string | undefined>;

export class Files extends Emitter<{
  /** The text of a file is another one. */
  change: string;
  /** Files are in another place, new, or gone. Comes before the changes in their texts. */
  arranged: Moves;
  /** A ready-made file was locked or unlocked. */
  lock: string;
}> {
  private entries: Entry[] = [];
  private empty = new Set<string>();
  private was = new Map<string, string>();
  private next = 1;
  private readonly given: ReadonlySet<string>;
  private unlocked = new Set<string>();
  private readonly builds = new Map<string, Build>();

  private constructor(private readonly options: FilesOptions) {
    super();
    this.given = new Set(options.given);
    for (const path of this.given) if (!options.paths.includes(path)) throw new Error(`${path} can't be ready-made, because the project doesn't have it`);
  }

  /** Opens the files of a project, where they were at the last visit. */
  static async start(options: FilesOptions): Promise<Files> {
    const files = new Files(options), kept = readKept(await options.store?.load(LIST)), { moved, made } = kept;
    files.next = kept.next;
    files.was = new Map(Object.entries(kept.was));
    // The project may have changed since then. Its own files come first, and nobody loses what they made because its place is taken.
    const taken = new Set<string>();
    const place = (path: string) => {
      let free = path;
      for (let i = 2; taken.has(free.toLowerCase()); i++) free = path.replace(/(\.[^./]*)?$/, `-${i}$1`);
      taken.add(free.toLowerCase());
      return free;
    };
    const stays = options.paths.filter((path) => !Object.hasOwn(moved, path)), goes = options.paths.filter((path) => typeof moved[path] === "string");
    files.entries = [
      ...stays.map((path) => ({ key: path, start: path, path: place(path) })), ...goes.map((path) => ({ key: path, start: path, path: place(moved[path]!) })),
      ...Object.entries(made).map(([key, path]) => ({ key, path: place(path) })),
    ];
    for (const folder of kept.folders) files.empty.add(folder);
    files.tidyFolders();
    if (goes.length > 0) {
      await files.openAll();
      files.findFirsts();
    }
    files.unlocked = new Set(kept.unlocked.filter((key) => files.given.has(key)));
    // Someone changed it before the project said that it is ready-made. Their version stays theirs.
    await Promise.all(files.entries.filter(({ key }) => files.isLockedKey(key)).map(async (entry) => {
      if ((await options.store?.load(entry.key)) === undefined) return;
      await files.load(entry);
      if (entry.text !== entry.first) files.unlocked.add(entry.key);
    }));
    return files;
  }

  get paths(): readonly string[] { return this.entries.map(({ path }) => path); }
  /** Every file, with what stays the same when it moves. */
  get all(): readonly FileHere[] { return this.entries; }
  /** All folders, such as "animals/", also the ones with nothing in them. */
  get folders(): readonly string[] {
    const found = new Set(this.empty);
    for (const path of [...this.paths, ...this.empty]) for (let folder = around(path); folder !== ""; folder = around(folder)) found.add(folder);
    return [...found].sort();
  }

  private at(path: string): Entry | undefined { return this.entries.find((one) => one.path === path); }

  /** The text of a file as it is now. */
  async open(path: string): Promise<string> {
    const entry = this.at(path);
    if (!entry) throw new Error(`there is no file ${path}`);
    await this.load(entry);
    return entry.text!;
  }

  private load(entry: Entry): Promise<void> {
    const { start, key } = entry, { load, store } = this.options;
    if (entry.text !== undefined) return Promise.resolve();
    entry.loading ??= Promise.all([start === undefined ? undefined : load(start), store?.load(key)]).then(([original, changed]) => {
      // Files from Windows have other line ends than an editor gives.
      original = original?.replaceAll("\r\n", "\n");
      entry.original = entry.first = original;
      entry.text = changed ?? original ?? "";
    });
    entry.loading.catch(() => delete entry.loading); // it can be tried again
    return entry.loading;
  }

  private openAll(): Promise<unknown> { return Promise.all(this.entries.map((entry) => this.load(entry))); }

  /** The text of a file that is open. */
  textOf(path: string): string {
    const text = this.at(path)?.text;
    if (text === undefined) throw new Error(`${path} isn't open`);
    return text;
  }

  /** Changes a file that is open. A ready-made one has to be unlocked first. */
  write(path: string, text: string): void {
    if (this.textOf(path) === text) return;
    this.checkLock(path);
    this.keepText(this.at(path)!, text);
    this.emit("change", path);
  }

  /**
   * Takes over what changed in the place that the project comes from, such as a folder that others work in too. A file without a text is gone. Locks don't matter, and it counts as
   * the project's own version from now on. Nothing else may have changed the same files here. The last file stays, because a project can't be empty.
   */
  receive(news: ReadonlyMap<string, string | undefined>): void {
    const gone = new Map<string, undefined>(), changed: string[] = [];
    let isNew = false;
    for (const [path, text] of news) {
      const entry = this.at(path);
      if (text === undefined) {
        if (entry) gone.set(path, undefined);
      } else if (!entry) {
        this.entries.push({ key: `//${this.next++}`, path, text });
        isNew = true;
      } else if (entry.text !== text) {
        entry.text = text;
        if (entry.start !== undefined) entry.original = entry.first = text;
        changed.push(path);
      }
    }
    const left = this.entries.filter(({ path }) => !gone.has(path));
    if (left.length > 0) this.entries = left;
    else gone.clear();
    if (isNew || gone.size > 0) this.arranged(gone);
    for (const path of changed) this.emit("change", path);
  }

  private keepText(entry: Entry, text: string): void {
    entry.text = text;
    void this.options.store?.save(entry.key, text === entry.original ? undefined : text);
  }

  /** Whether it is different from the project's own version. A file that someone made has no other version. */
  isChanged(path: string): boolean {
    const { start, text, first } = this.at(path) ?? {};
    return start !== undefined && text !== first;
  }

  /** Goes back to the project's own version. What it names is still found where it is now. A ready-made file is locked again. */
  reset(path: string): void {
    const { first, key } = this.at(path)!;
    if (first === undefined) return;
    if (!this.isLocked(path)) this.write(path, first);
    if (this.unlocked.delete(key)) this.lockChanged(path);
  }

  // ---- Ready-made files ----

  /** Whether the project says that this file is ready-made, locked or not. */
  isGiven(path: string): boolean { return this.given.has(this.at(path)?.key ?? ""); }

  /** Whether it can't be changed, renamed, moved or deleted now. A folder is locked when something in it is. */
  isLocked(path: string): boolean {
    return path.endsWith("/") ? this.entries.some((one) => one.path.startsWith(path) && this.isLockedKey(one.key)) : this.isLockedKey(this.at(path)?.key ?? "");
  }
  private isLockedKey(key: string): boolean { return this.given.has(key) && !this.unlocked.has(key); }

  /** Lets someone change a ready-made file. `reset` locks it again. */
  unlock(path: string): void {
    if (path.endsWith("/") || !this.isLocked(path)) return;
    this.unlocked.add(this.at(path)!.key);
    this.lockChanged(path);
  }

  private lockChanged(path: string): void {
    this.keepList();
    this.emit("lock", path);
  }
  private checkLock(path: string): void {
    if (this.isLocked(path)) throw new Error(`${path} ${path.endsWith("/") ? "has ready-made files in it" : "is ready-made"}. Unlock ${path.endsWith("/") ? "them" : "it"} first.`);
  }

  // ---- Finding files ----

  /**
   * The file that a notebook means with a path: seen from the notebook `from`, or else from the project. It is found wherever it is by now. With `first`, the file that was there at first counts more than
   * one that is there now, which is right for what the writer of a lesson has named.
   */
  find(path: string, from = "", { first = false } = {}): string | undefined {
    const begin = this.at(from)?.start ?? from, places = [resolve(begin, path), resolve(from, path), path];
    const started = (place: string) => this.entries.find(({ start }) => start === place), here = (place: string) => this.at(place);
    const before = (place: string) => this.entries.find(({ key }) => key === this.was.get(place));
    for (const look of first ? [started, here, before] : [here, started, before]) {
      for (const place of places) {
        const found = place === undefined ? undefined : look(place);
        if (found) return found.path;
      }
    }
    return undefined;
  }

  /** Where other files name this one, or something in this folder. */
  async usesOf(path: string): Promise<(Named & { path: string })[]> {
    await this.openAll();
    const { paths } = this, isIt = (one: string) => one === path || (path.endsWith("/") && one.startsWith(path));
    return this.entries.filter((one) => !isIt(one.path)).flatMap((one) => namesIn(one.path, one.text!, paths).filter(({ target, sure }) => sure && isIt(target)).map((name) => ({ ...name, path: one.path })));
  }

  // ---- Making, moving and deleting. A folder is written with a / at its end. ----

  /** Why there can't be a file or a folder with this path. `moving` is the one that would get it. */
  problemWith(path: string, moving?: string): string | undefined {
    const isFolder = path.endsWith("/"), parts = (isFolder ? path.slice(0, -1) : path).split("/"), name = lastOf(path);
    if (parts.some((part) => part === "")) return "It needs a name.";
    if (!parts.every((part) => /^[\w-]+(\.[\w-]+)*$/.test(part))) return "A name can have letters from a to z, digits, - and _.";
    if (!isFolder && !/.\.[a-z]+$/i.test(name)) return "A file needs an ending, such as .ts.";
    if (moving?.endsWith("/") && path !== moving && path.startsWith(moving)) return "A folder can't be inside itself.";
    const low = path.toLowerCase(), isMoving = (one: string) => moving !== undefined && (one === moving || (moving.endsWith("/") && one.startsWith(moving)));
    // On many computers, Bear.ts and bear.ts are the same file.
    if ((isFolder ? this.folders : this.paths).some((one) => one.toLowerCase() === low && !isMoving(one))) return `There is already ${isFolder ? "a folder" : "a file"} called ${name} here.`;
    const inFolder = this.folders.find((one) => path.toLowerCase().startsWith(one.toLowerCase()) && !path.startsWith(one) && !isMoving(one));
    if (inFolder !== undefined) return `There is already a folder called ${lastOf(inFolder)}, with other capital letters.`;
    return undefined;
  }

  private check(path: string, moving?: string): void {
    const problem = this.problemWith(path, moving);
    if (problem !== undefined) throw new Error(problem);
  }

  make(path: string, text = ""): void {
    this.check(path);
    const entry: Entry = { key: `//${this.next++}`, path };
    this.entries.push(entry);
    this.keepText(entry, text);
    this.arranged(new Map());
  }

  makeFolder(path: string): void {
    this.check(path);
    this.empty.add(path);
    this.arranged(new Map());
  }

  /** Renames or moves a file, or a folder with everything in it. Whatever names them is changed too. Gives the files that were changed, and the places that may still have an old name. */
  async move(from: string, to: string): Promise<{ changed: string[]; doubts: Doubt[] }> {
    this.checkLock(from);
    await this.openAll();
    const moves = new Map(this.entries.filter(({ path }) => path === from || (from.endsWith("/") && path.startsWith(from))).map(({ path }) => [path, to + path.slice(from.length)]));
    if (from.endsWith("/") !== to.endsWith("/") || (moves.size === 0 && !this.folders.includes(from))) throw new Error(`There is no ${from} that could move.`);
    if (from === to) return { changed: [], doubts: [] };
    this.check(to, from);
    const { texts, doubts } = afterMoves(Object.fromEntries(this.entries.map(({ path, text }) => [path, text!])), moves), changed: string[] = [];
    for (const entry of this.entries) {
      const text = texts[entry.path]!, next = moves.get(entry.path);
      if (next !== undefined) {
        this.was.set(entry.path, entry.key);
        entry.path = next;
      }
      if (text === entry.text) continue;
      this.keepText(entry, text);
      changed.push(entry.path);
    }
    if (from.endsWith("/")) this.empty = new Set([...this.empty].map((one) => (one.startsWith(from) ? to + one.slice(from.length) : one)));
    // A folder that had only this stays.
    if (around(from) !== "") this.empty.add(around(from));
    this.findFirsts();
    this.arranged(moves);
    for (const path of changed) this.emit("change", path);
    return { changed, doubts };
  }

  /** Deletes a file, or a folder with everything in it. */
  remove(path: string): void {
    this.checkLock(path);
    const gone = this.entries.filter((one) => one.path === path || (path.endsWith("/") && one.path.startsWith(path)));
    if (gone.length === this.entries.length) throw new Error("A project needs at least one file.");
    this.entries = this.entries.filter((one) => !gone.includes(one));
    for (const { key } of gone) void this.options.store?.save(key, undefined);
    if (path.endsWith("/")) for (const one of [...this.empty]) if (one.startsWith(path)) this.empty.delete(one);
    if (around(path) !== "") this.empty.add(around(path));
    this.arranged(new Map(gone.map((one) => [one.path, undefined])));
  }

  /** What is different from the project as it was at first. Opens all files. */
  async differences(): Promise<{ changed: string[]; moved: string[]; made: string[]; deleted: string[]; folders: string[] }> {
    await this.openAll();
    const { entries } = this, own = entries.filter(({ start }) => start !== undefined);
    return {
      changed: own.filter(({ text, first }) => text !== first).map(({ path }) => path), moved: own.filter(({ start, path }) => start !== path).map(({ path }) => path),
      made: entries.filter(({ start }) => start === undefined).map(({ path }) => path), deleted: this.options.paths.filter((path) => !own.some(({ start }) => start === path)),
      folders: [...this.empty],
    };
  }

  /** Brings back the project as it was at first. */
  async startAgain(): Promise<void> {
    await this.openAll();
    const before = this.entries, moves = new Map<string, string | undefined>(), changed: string[] = [];
    this.entries = this.options.paths.map((path) => before.find(({ start }) => start === path) ?? { key: path, start: path, path });
    for (const entry of before) {
      if (entry.path !== entry.start) moves.set(entry.path, entry.start);
      if (entry.start === undefined) void this.options.store?.save(entry.key, undefined);
      else {
        entry.path = entry.start;
        if (entry.text !== entry.original) changed.push(entry.path);
        this.keepText(entry, (entry.first = entry.original!));
      }
    }
    this.empty.clear();
    this.was.clear();
    const lockedAgain = before.filter(({ key }) => this.unlocked.has(key));
    this.unlocked.clear();
    this.arranged(moves);
    for (const path of changed) this.emit("change", path);
    for (const { path } of lockedAgain) this.emit("lock", path);
  }

  private arranged(moves: Moves): void {
    this.tidyFolders();
    this.keepList();
    this.emit("arranged", moves);
  }

  private keepList(): void {
    const own = this.options.paths.map((path) => [path, this.entries.find(({ start }) => start === path)?.path ?? null] as const);
    const kept: Kept = {
      moved: Object.fromEntries(own.filter(([path, now]) => path !== now)), made: Object.fromEntries(this.entries.filter(({ start }) => start === undefined).map(({ key, path }) => [key, path])),
      folders: [...this.empty], was: Object.fromEntries(this.was), next: this.next, unlocked: [...this.unlocked],
    };
    void this.options.store?.save(LIST, JSON.stringify(kept));
  }

  /** A folder with something in it needs no one to remember it. */
  private tidyFolders(): void {
    for (const folder of this.empty) if ([...this.paths, ...this.empty].some((one) => one !== folder && one.startsWith(folder))) this.empty.delete(folder);
  }

  /** What the project's own versions look like with the files where they are now. */
  private findFirsts(): void {
    const own = this.entries.filter(({ original }) => original !== undefined);
    const { texts } = afterMoves(Object.fromEntries(own.map(({ start, original }) => [start!, original!])), new Map(own.map(({ start, path }) => [start!, path])));
    for (const entry of own) entry.first = texts[entry.start!]!;
  }

  // ---- Builds ----

  /** A build of the game that this file belongs to. Without a change since the last one, it is the same build. Throws a `BuildError`. */
  async build(path: string): Promise<Build> {
    const folder = folderOf(path, this.paths);
    try {
      await Promise.all(filesOf(folder, this.paths).map((one) => this.open(one)));
    } catch (error) {
      console.warn("A file of the game couldn't be loaded", error);
      throw new BuildError({ message: "A file of this game couldn't be loaded. Check the connection, and try again." });
    }
    const texts = this.textsIn(folder), last = this.builds.get(folder);
    if (last && changedSince(last, texts).length === 0) return last;
    const build = makeBuild((last?.number ?? 0) + 1, folder, texts);
    this.builds.set(folder, build);
    return build;
  }

  /** Loads the files of the game that this one belongs to, for `textsWith`. */
  async openWith(path: string): Promise<void> { await Promise.all(filesOf(folderOf(path, this.paths), this.paths).map((one) => this.open(one))); }
  /** The texts of the game that this file belongs to, as far as they are open. */
  textsWith(path: string): Record<string, string> { return this.textsIn(folderOf(path, this.paths)); }

  private textsIn(folder: string): Record<string, string> {
    return Object.fromEntries(filesOf(folder, this.paths).flatMap((path) => (this.at(path)!.text === undefined ? [] : [[path, this.at(path)!.text!]])));
  }

  /** The files that were changed, moved, made or deleted after this build. */
  changedSince(build: Build): string[] { return changedSince(build, this.textsIn(build.folder)); }
}

/** What a browser kept may be old, or damaged. */
function readKept(text: string | undefined): Kept {
  const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
  let data: unknown;
  try {
    data = JSON.parse(text ?? "{}");
  } catch { /* Nothing can be read. */ }
  const { moved, made, folders, was, next, unlocked } = isObject(data) ? data : {};
  const pick = <T>(value: unknown, fits: (one: unknown) => one is T) => Object.fromEntries(Object.entries(isObject(value) ? value : {}).filter((one): one is [string, T] => fits(one[1])));
  const isText = (one: unknown): one is string => typeof one === "string" && one !== "";
  return {
    moved: pick(moved, (one): one is string | null => one === null || isText(one)), made: pick(made, isText), was: pick(was, isText),
    folders: Array.isArray(folders) ? folders.filter((one): one is string => isText(one) && one.endsWith("/")) : [],
    next: Number.isSafeInteger(next) ? (next as number) : 1, unlocked: Array.isArray(unlocked) ? unlocked.filter(isText) : [],
  };
}
