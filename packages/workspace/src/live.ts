// Keeps the files of an open project the same as a folder somewhere else, through the program in scripts/live.mjs. See docs/engine/LIVE.md.
import { Emitter } from "@lasse-engine/core";
import { Files } from "@lasse-engine/player";

/** One file in the folder. Without a text it is gone. */
interface Change { path: string; text?: string; version: number }
interface All { title: string; files: Record<string, { text: string; version: number }> }

/** What the page needs from the other side. */
export interface Line {
  /** Tells everything at first and each time the connection is back, and then each change. Gives a function that ends it. */
  listen(hear: { all(all: All): void; change(change: Change): void; lost(): void }): () => void;
  /** Changes a file, if `version` is still the newest. Otherwise it gives the one that is there. */
  send(change: Change): Promise<{ version: number; old?: boolean; text?: string }>;
}

/** The program that also serves this page. */
export const lineTo = (address = "/live"): Line => ({
  listen({ all, change, lost }) {
    const source = new EventSource(address);
    source.addEventListener("all", ({ data }) => all(JSON.parse(data as string) as All));
    source.addEventListener("change", ({ data }) => change(JSON.parse(data as string) as Change));
    source.addEventListener("error", lost);
    return () => source.close();
  },
  async send(change) {
    const answer = await fetch(address, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
    const data = (await answer.json()) as { version: number; error?: string };
    if (answer.status === 400) throw new Refusal(data.error);
    if (!answer.ok) throw new Error(data.error);
    return data;
  },
});
/** The other side won't ever take this one, so there is no use in trying again. */
export class Refusal extends Error {}

/** After this long without typing, what someone typed goes to the folder. In milliseconds. */
const QUIET = 400, AGAIN = 2000;

export class Live extends Emitter<{
  /** These files came in from the folder. */
  received: string[];
  /** Something about the connection, or what isn't sent yet, is different. */
  state: void;
}> {
  connected = true;
  /** Files that were changed here and in the folder at the same time. Someone has to choose: `choose`. */
  readonly conflicts = new Set<string>();
  /** Why a file can't be kept in the folder, by path. */
  readonly refused = new Map<string, string>();
  private readonly offs: (() => void)[];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending = false;
  private ended = false;
  private receiving = false;
  /** On its way to the folder. */
  private flying: Change | undefined;

  private constructor(readonly title: string, readonly files: Files, private readonly line: Line, private readonly known: Map<string, { text?: string; version: number }>) {
    super();
    const later = (wait = QUIET) => {
      if (this.receiving) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.send(), wait);
      this.emit("state", undefined);
    };
    this.offs = [files.on("change", (path) => { this.refused.delete(path); later(); }), files.on("arranged", () => later(0))];
  }

  /** Opens the folder. The promise waits until it is there. */
  static open(line: Line = lineTo()): Promise<Live> {
    return new Promise((done, failed) => {
      let live: Live | undefined, begun = false;
      const early: Change[] = [];
      const stop = line.listen({
        all: ({ title, files }) => {
          if (live) return live.hearAll(files);
          if (begun) return;
          begun = true;
          const paths = Object.keys(files);
          Files.start({ paths, load: (path) => Promise.resolve(files[path]!.text) }).then(async (own) => {
            await Promise.all(paths.map((path) => own.open(path)));
            live = new Live(title, own, line, new Map(Object.entries(files)));
            live.offs.push(stop);
            live.hear(early);
            done(live);
          }).catch(failed);
        },
        change: (change) => (live ? live.hear([change]) : early.push(change)),
        lost: () => {
          if (!begun) {
            stop();
            failed(new Error("There is no folder to open here."));
          } else if (live) {
            live.connected = false;
            live.emit("state", undefined);
          }
        },
      });
    });
  }

  /** What is different here from the folder. */
  get unsent(): string[] {
    const { files, known } = this, { paths } = files;
    return [...paths.filter((path) => files.textOf(path) !== known.get(path)?.text), ...[...known].flatMap(([path, { text }]) => (text !== undefined && !paths.includes(path) ? [path] : []))];
  }

  private hearAll(all: All["files"]): void {
    this.connected = true;
    // A program that was started again may count from another number, so its own numbers count from now on.
    const gone = [...this.known].filter(([path, { text }]) => text !== undefined && !(path in all)).map(([path]) => ({ path, version: 0 }));
    this.hear([...Object.entries(all).map(([path, one]) => ({ path, ...one })), ...gone], true);
    this.emit("state", undefined);
    void this.send();
  }

  private hear(changes: Change[], always = false): void {
    const { files, known } = this, news = new Map<string, string | undefined>();
    for (const { path, text, version } of changes) {
      const before = known.get(path);
      if (!always && before && version <= before.version) continue;
      const here = files.paths.includes(path) ? files.textOf(path) : undefined;
      known.set(path, { version, ...(text !== undefined && { text }) });
      // Our own change came back before the answer did. More may have been typed since.
      const own = this.flying?.path === path && this.flying.text === text;
      if (here === text) this.conflicts.delete(path);
      else if (own) continue;
      else if (text !== before?.text || !before) {
        // What someone typed here isn't thrown away.
        if (here !== before?.text) this.conflicts.add(path);
        else news.set(path, text);
      }
    }
    // A project can't be empty, so someone chooses what happens to its last file.
    const left = files.paths.filter((path) => !news.has(path) || news.get(path) !== undefined).length + [...news].filter(([path, text]) => text !== undefined && !files.paths.includes(path)).length;
    if (left === 0) {
      const last = [...news.keys()].at(-1)!;
      news.delete(last);
      this.conflicts.add(last);
    }
    this.take(news);
  }

  private take(news: ReadonlyMap<string, string | undefined>): void {
    if (news.size > 0) {
      this.receiving = true;
      try {
        this.files.receive(news);
      } finally {
        this.receiving = false;
      }
      this.emit("received", [...news.keys()]);
    }
    this.emit("state", undefined);
  }

  /** Ends a conflict: with what is here, or with what is in the folder. */
  choose(path: string, which: "mine" | "theirs"): void {
    if (!this.conflicts.delete(path)) return;
    if (which === "theirs") this.take(new Map([[path, this.known.get(path)?.text]]));
    else void this.send();
    this.emit("state", undefined);
  }

  /** Sends what is different, one file after the other. */
  async send(): Promise<void> {
    if (this.sending || this.ended) return;
    this.sending = true;
    clearTimeout(this.timer);
    try {
      for (;;) {
        const path = this.unsent.find((one) => !this.conflicts.has(one) && !this.refused.has(one));
        if (path === undefined || !this.connected || this.ended) break;
        const text = this.files.paths.includes(path) ? this.files.textOf(path) : undefined, before = this.known.get(path);
        try {
          this.flying = { path, version: before?.text === undefined ? 0 : before.version, ...(text !== undefined && { text }) };
          const answer = await this.line.send(this.flying);
          if (answer.old) this.hear([{ path, version: answer.version, ...(answer.text !== undefined && { text: answer.text }) }], true);
          // The news about someone else's change may have been faster than this answer.
          else if (answer.version >= (this.known.get(path)?.version ?? 0)) this.known.set(path, { version: answer.version, ...(text !== undefined && { text }) });
        } catch (error) {
          if (error instanceof Refusal) this.refused.set(path, error.message);
          else {
            this.timer = setTimeout(() => void this.send(), AGAIN);
            break;
          }
        } finally {
          this.flying = undefined;
        }
      }
    } finally {
      this.sending = false;
    }
    if (!this.ended) this.emit("state", undefined);
  }

  destroy(): void {
    this.ended = true;
    clearTimeout(this.timer);
    for (const off of this.offs) off();
  }
}
