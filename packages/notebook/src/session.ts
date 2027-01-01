// What someone did in a notebook: the programs they changed, and the tests that passed. Kept apart from the file, which never changes by it. Needs no page.
import { neededPrograms } from "@lasse-engine/studio/src/tools";
import type { Notebook, Program } from "./file";
import { fileTestsOf, programsOf } from "./programs";
import type { Tested } from "./project";
import type { Case } from "./test-cell";

/** What is kept of a notebook. A project can store it wherever it likes. */
export interface Saved {
  /** Changed programs, by key. */
  programs: Record<string, string>;
  /** The keys of tests that passed. They stay passed, whatever is changed later. */
  passed: string[];
}

export interface NotebookStore {
  /** By the `id` of the notebook. Gives undefined when there is nothing yet. */
  load(id: string): Promise<Saved | undefined>;
  /** Called after every change, with everything. */
  save(id: string, saved: Saved): void | Promise<void>;
}

export interface Progress {
  /** How many tests that count have passed, and how many there are. */
  passed: number;
  total: number;
  /** The keys of all that passed, also in optional parts. */
  keys: string[];
}

/** A program, or a test for a file of the project. */
export interface Item {
  /**
   * What it is saved under. A tested program has the name of its title, and a second one there gets "/2". Others are known
   * by their first code, so a change to the file lets go of what was written there.
   */
  key: string;
  program?: Program;
  /** The items whose programs it can use. */
  above: Item[];
  cases: Case[];
  /** Whether its test counts for the progress. */
  counts: boolean;
  /** What its test is for in the project. */
  tested?: Tested;
  /** Its first line, for finding it in the notebook. */
  line: number;
}

export class Session {
  readonly items: Item[];
  private readonly id: string;

  private constructor(notebook: Notebook, private readonly store: NotebookStore | undefined, private readonly saved: Saved) {
    this.id = notebook.about.id;
    this.items = itemsOf(notebook);
  }

  /** Works without a store too. If loading fails, that is an error: starting empty would write over what is there. */
  static async open(notebook: Notebook, store?: NotebookStore): Promise<Session> {
    return new Session(notebook, store, clean(await store?.load(notebook.about.id)));
  }

  codeOf({ key, program }: Item): string {
    return (Object.hasOwn(this.saved.programs, key) ? this.saved.programs[key] : undefined) ?? program?.code ?? "";
  }

  isChanged(item: Item): boolean {
    return this.codeOf(item) !== item.program?.code;
  }

  /** Keeps the code. The first code isn't kept, so that it can still improve in the file. */
  change(item: Item, code: string): void {
    if (code === this.codeOf(item)) return;
    if (code === item.program?.code) delete this.saved.programs[item.key];
    else this.saved.programs[item.key] = code;
    this.save();
  }

  aboveOf(item: Item): string[] {
    return item.above.map((other) => this.codeOf(other));
  }

  /** The programs whose result depends on this one, and may be different after it changed. */
  dependingOn(item: Item): Item[] {
    return this.items.filter((other) => {
      const at = other.above.indexOf(item);
      if (at < 0) return false;
      const above = this.aboveOf(other);
      // With a mark in it, so that another program with the same code isn't taken for it.
      const marked = `${above[at]!}\n// this one`;
      try {
        return neededPrograms(this.codeOf(other), above.map((code, i) => (i === at ? marked : code))).includes(marked);
      } catch {
        return true; // it can't be read right now
      }
    });
  }

  hasPassed(item: Item): boolean {
    return this.saved.passed.includes(item.key);
  }

  /** Notes that a test passed. Gives whether that is new. */
  pass(item: Item): boolean {
    if (this.hasPassed(item)) return false;
    this.saved.passed.push(item.key);
    this.save();
    return true;
  }

  get progress(): Progress {
    const counted = this.items.filter(({ counts }) => counts);
    const known = new Set(this.items.map(({ key }) => key));
    return { passed: counted.filter((item) => this.hasPassed(item)).length, total: counted.length, keys: this.saved.passed.filter((key) => known.has(key)) };
  }

  private save(): void {
    void this.store?.save(this.id, structuredClone(this.saved));
  }
}

/** How far someone is, without opening the notebook on a page: for a list of notebooks. */
export async function progressIn(notebook: Notebook, store: NotebookStore): Promise<Progress> {
  return (await Session.open(notebook, store)).progress;
}

function itemsOf(notebook: Notebook): Item[] {
  const used = new Map<string, number>();
  const keyOf = (name: string) => {
    const count = (used.get(name) ?? 0) + 1;
    used.set(name, count);
    return count === 1 ? name : `${name}/${count}`;
  };
  const byProgram = new Map<Program, Item>();
  const items: Item[] = [];
  const tests = fileTestsOf(notebook).map(({ tested, test, title, optional }): Item =>
    ({ key: keyOf(title?.name ?? hash(test.source)), above: [], cases: test.cases, counts: !optional, tested, line: test.line }));
  for (const { program, title, optional, above, tests } of programsOf(notebook)) {
    const tested = tests.length > 0;
    const item: Item = {
      key: keyOf(tested && title?.name !== undefined ? title.name : hash(program.code)),
      program, above: above.map((other) => byProgram.get(other)!), cases: tests.flatMap(({ cases }) => cases), counts: tested && !optional, line: program.line,
    };
    byProgram.set(program, item);
    items.push(item);
  }
  return [...items, ...tests].sort((a, b) => a.line - b.line);
}

/** A short name for a text. "~" keeps it apart from the names of titles. */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return `~${(value >>> 0).toString(36)}`;
}

/** What comes from a store may be old, or damaged. */
function clean(data: unknown): Saved {
  const { programs, passed } = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  return {
    programs: Object.fromEntries(Object.entries(typeof programs === "object" && programs !== null ? programs : {}).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
    passed: Array.isArray(passed) ? [...new Set(passed.filter((key): key is string => typeof key === "string"))] : [],
  };
}
