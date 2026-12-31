import type { ProgressStore, TopicRecord } from "./progress";
import { openRecords, type Records } from "@lasse-engine/studio/src/tools";

/** Someone who uses this browser. A name to tell people apart, not a login: anyone here can choose it. */
export interface Person {
  id: string;
  name: string;
}

/** Whoever uses this browser without giving a name. */
export const NOBODY = "";

const CURRENT = "jacquard:person";
const UNSAVED = "jacquard:unsaved:";

/** The people who learn in this browser, and what each has done. Nothing is sent anywhere. */
export class Device {
  private constructor(private readonly records: Records, private readonly list: Person[], private chosen: string) {}

  static async open(records?: Records): Promise<Device> {
    records ??= await openRecords();
    const list = Object.values(await records.all("person/")) as Person[];
    list.sort((a, b) => a.name.localeCompare(b.name));
    const saved = read(CURRENT);
    return new Device(records, list, list.find(({ id }) => id === saved)?.id ?? NOBODY);
  }

  /** False when the browser blocks storage, so that a page can warn that progress will be lost. */
  get lasting(): boolean {
    return this.records.lasting;
  }

  get people(): readonly Person[] {
    return this.list;
  }

  /** Who is learning now, or undefined when they gave no name. */
  get person(): Person | undefined {
    return this.list.find(({ id }) => id === this.chosen);
  }

  /** Switches to someone else, or to `NOBODY`. Open their progress again afterwards. */
  choose(id: string): void {
    this.chosen = this.list.some((person) => person.id === id) ? id : NOBODY;
    write(CURRENT, this.chosen);
  }

  /** Adds someone and switches to them. `keep` gives them the progress made so far without a name. */
  async add(name: string, { keep = false } = {}): Promise<Person> {
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const person = { id, name: cleanName(name) };
    await this.records.put(`person/${id}`, person);
    if (keep) {
      for (const kind of KINDS) {
        const from = prefix(NOBODY, kind), to = prefix(id, kind);
        await this.saveWaiting(from);
        for (const [topic, record] of Object.entries(await this.records.all(from))) {
          await this.records.put(to + topic, record);
          await this.records.remove(from + topic);
        }
      }
      for (const key of studioKeys(NOBODY)) {
        write(key.replace("::", `:${id}:`), read(key)!);
        write(key, "");
      }
    }
    this.list.push(person);
    this.choose(id);
    return person;
  }

  async rename(id: string, name: string): Promise<void> {
    const person = this.list.find((item) => item.id === id);
    if (!person) return;
    const renamed = { id, name: cleanName(name) };
    await this.records.put(`person/${id}`, renamed);
    person.name = renamed.name;
  }

  /** Deletes someone with all their progress and changed game files. This can't be undone, so ask first. */
  async remove(id: string): Promise<void> {
    for (const kind of KINDS) {
      const start = prefix(id, kind);
      for (const key of keysFrom(WAITING[kind] + start)) write(key, "");
      for (const topic of Object.keys(await this.records.all(start))) await this.records.remove(start + topic);
    }
    for (const key of studioKeys(id)) write(key, "");
    if (id === NOBODY) return;
    await this.records.remove(`person/${id}`);
    const at = this.list.findIndex((person) => person.id === id);
    if (at >= 0) this.list.splice(at, 1);
    if (this.chosen === id) this.choose(NOBODY);
  }

  /** Puts copies in the database that were still waiting when a page closed. */
  private async saveWaiting(start: string): Promise<void> {
    for (const waiting of Object.values(WAITING)) {
      for (const key of keysFrom(waiting + start)) {
        await this.records.put(key.slice(waiting.length), JSON.parse(read(key)!));
        write(key, "");
      }
    }
  }

  /** Where the progress of the person who is learning now is kept. */
  progress(): ProgressStore {
    const start = prefix(this.chosen);
    return {
      load: async () => {
        await this.saveWaiting(start);
        return (await this.records.all(start)) as Record<string, TopicRecord>;
      },
      // The database needs a moment, which it doesn't get when the page is closing. So a copy waits here until it is done.
      save: (topic, record) => {
        const key = UNSAVED + start + topic;
        const copy = JSON.stringify(record);
        if (this.lasting) write(key, copy);
        // If this fails the lesson still works, but starts afresh next time.
        void this.records.put(start + topic, record).then(() => read(key) === copy && write(key, ""), () => {});
      },
    };
  }
}

/** Lessons and notebooks. Notebooks are kept by `browserStore` in the notebook package, under these names. */
const KINDS = ["topic", "notebook"] as const;
/** What copies in localStorage begin with. */
const WAITING = { topic: UNSAVED, notebook: "unsaved:" } as const;

const prefix = (person: string, kind: (typeof KINDS)[number] = "topic") => `${kind}/${person}/`;

function cleanName(name: string): string {
  const clean = name.trim().slice(0, 40);
  if (clean === "") throw new Error("A person needs a name");
  return clean;
}

/** What the game studio saved for someone who had this id as `draftKey` (see drafts.ts). */
function studioKeys(person: string): string[] {
  return ["draft", "guide"].flatMap((kind) => keysFrom(`jacquard:${kind}:${person}:`));
}

function keysFrom(start: string): string[] {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(start));
  } catch {
    return []; // the browser blocks storage
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // the browser blocks storage
  }
}

function write(key: string, value: string): void {
  try {
    if (value === "") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not remembered next time.
  }
}
