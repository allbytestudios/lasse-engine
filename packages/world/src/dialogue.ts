import type { Random } from "@lasse-engine/core";
import { FileError, list, named, number, object, only, text, yesNo, type ProjectFile } from "./files";
import type { AnyNode } from "./nodes";
import type { Plain } from "./recording";
import type { Line, Talk } from "./talk";

/** Someone who speaks. */
export interface PersonFile {
  /** As the player reads it. */
  name: string;
  /** Pictures by mood, by their names among those that the game was given. `usual` is for lines that don't say a mood. */
  portraits?: Record<string, string>;
}

/** Tests for what the game remembers: `{ "story": 3 }`, `{ "story": { "from": 6, "to": 8 } }`, `{ "met": { "not": true } }`. All of them have to be so. */
export type When = Record<string, Test>;
export type Test = string | number | boolean | { from?: number; to?: number } | { not: string | number | boolean };
/** What the game remembers from now on: `{ "met": true }`, or `{ "coins": { "add": 5 } }`. */
export type Remember = Record<string, string | number | boolean | { add: number }>;

export type DialogueLine = string | { text: string; /** One of the project's people. */ who?: string; mood?: string };

export interface AnswerFile {
  lines: DialogueLine[];
  choices?: ChoiceFile[];
  /** When its last line is over. */
  remember?: Remember;
  /** A name for something that the game does then, such as opening a shop. Whoever started the dialogue hears it. */
  does?: string;
}
export interface ChoiceFile {
  text: string;
  /** It can only be chosen when this is so. */
  when?: When;
  /** Which of the `answers` follows. Without it the conversation is over. */
  to?: string;
  remember?: Remember;
  does?: string;
}
export interface RemarkFile extends AnswerFile {
  /** Needed with `once`, and never changes, because saved games know it. */
  id?: string;
  when?: When;
  /** It is said one time in a game. */
  once?: boolean;
  /** As long as something with this fits, nothing else is said. */
  first?: boolean;
  /** The same in other words. One of all is taken. */
  or?: DialogueLine[][];
}

/** What someone has to say. Out of what fits now, one is taken by chance, and not the same twice in a row. */
export interface DialogueFile {
  /** Who says the lines that don't name someone. */
  who?: string;
  says: RemarkFile[];
  /** What follows a choice, by name. */
  answers?: Record<string, AnswerFile>;
}

export interface SpeakOptions {
  /** Who takes part. The box stays away from them if it can. */
  beside?: readonly AnyNode[];
  /** Hears the `does` of the file. */
  does?(what: string): void;
  /** Calls when all of it is over. Not when it is cancelled. */
  then?(): void;
}

const USUAL = "usual";
type Files = Pick<ProjectFile, "people" | "dialogues">;

/** For the world: finds the mistakes in the people and dialogues of a project. */
export function checkDialogues(project: Files): void {
  const people = object(project.people ?? {}, "people");
  for (const [key, value] of Object.entries(people)) {
    const where = `people, ${key}`, person = object(value, where);
    only(person, ["name", "portraits"], where);
    text(person.name, `${where}, name`);
    for (const [mood, picture] of Object.entries(object(person.portraits ?? {}, `${where}, portraits`))) text(picture, `${where}, portraits, ${mood}`);
  }
  for (const [name, value] of Object.entries(object(project.dialogues ?? {}, "dialogues"))) {
    const where = `dialogue ${name}`, dialogue = object(value, where), answers = object(dialogue.answers ?? {}, `${where}, answers`);
    only(dialogue, ["who", "says", "answers"], where);
    const who = dialogue.who === undefined ? undefined : text(dialogue.who, `${where}, who`);
    if (who !== undefined) named(people, who, "person", `${where}, who`);

    const checkLines = (lines: unknown, at: string) => {
      if (list(lines, at).length === 0) throw new FileError(at, "there has to be a line");
      for (const [i, line] of (lines as unknown[]).entries()) {
        const here = `${at}, ${i + 1}`, parts = typeof line === "string" ? { text: line } : object(line, here);
        only(parts, ["text", "who", "mood"], here);
        if (text(parts.text, `${here}, text`).trim() === "") throw new FileError(here, "it is empty");
        const speaker = parts.who === undefined ? who : text(parts.who, `${here}, who`), person = speaker === undefined ? undefined : named(people, speaker, "person", `${here}, who`) as PersonFile;
        if (parts.mood === undefined) continue;
        const mood = text(parts.mood, `${here}, mood`);
        if (!person) throw new FileError(`${here}, mood`, "nobody says this line");
        named(person.portraits ?? {}, mood, "portrait", `${here}, mood`);
      }
    };
    const led = new Set<string>();
    const checkAnswer = (value: unknown, at: string, more: string[] = []) => {
      const answer = object(value, at);
      only(answer, ["lines", "choices", "remember", "does", ...more], at);
      checkLines(answer.lines, `${at}, lines`);
      checkResult(answer, at);
      for (const [i, one] of list(answer.choices ?? [], `${at}, choices`).entries()) {
        const here = `${at}, choice ${i + 1}`, choice = object(one, here);
        only(choice, ["text", "when", "to", "remember", "does"], here);
        text(choice.text, `${here}, text`);
        checkWhen(choice.when, `${here}, when`);
        checkResult(choice, here);
        if (choice.to === undefined) continue;
        named(answers, text(choice.to, `${here}, to`), "answer", `${here}, to`);
        led.add(choice.to as string);
      }
      return answer;
    };
    const ids = new Set<unknown>();
    for (const [i, value] of list(dialogue.says, `${where}, says`).entries()) {
      const id = object(value, `${where}, says, ${i + 1}`).id, at = `${where}, says, ${typeof id === "string" ? id : i + 1}`, remark = checkAnswer(value, at, ["id", "when", "once", "first", "or"]);
      if (id !== undefined) {
        if (/^\d*$/.test(text(id, `${at}, id`))) throw new FileError(`${at}, id`, "it needs a letter, so that it can't be mistaken for a place in the list");
        if (ids.has(id)) throw new FileError(`${at}, id`, "there is another one with it");
        ids.add(id);
      }
      checkWhen(remark.when, `${at}, when`);
      for (const key of ["once", "first"]) if (remark[key] !== undefined) yesNo(remark[key], `${at}, ${key}`);
      if (remark.once === true && id === undefined) throw new FileError(at, "something that is said once needs an id, so that a saved game knows it");
      for (const [j, lines] of list(remark.or ?? [], `${at}, or`).entries()) checkLines(lines, `${at}, or, ${j + 1}`);
    }
    for (const [key, answer] of Object.entries(answers)) checkAnswer(answer, `${where}, answers, ${key}`);
    for (const key of Object.keys(answers)) if (!led.has(key)) throw new FileError(`${where}, answers, ${key}`, "no choice leads to it");
  }
}

const isValue = (value: unknown) => ["string", "number", "boolean"].includes(typeof value);

function checkWhen(when: unknown, where: string): void {
  for (const [key, value] of Object.entries(object(when ?? {}, where))) {
    if (isValue(value)) continue;
    const at = `${where}, ${key}`, test = object(value, at);
    only(test, ["from", "to", "not"], at);
    if ("not" in test ? Object.keys(test).length > 1 || !isValue(test.not) : Object.keys(test).length === 0) throw new FileError(at, 'expected a value, { "from": 1, "to": 3 } or { "not": 1 }');
    for (const end of ["from", "to"]) if (test[end] !== undefined) number(test[end], `${at}, ${end}`);
  }
}

function checkResult(result: Record<string, unknown>, where: string): void {
  for (const [key, value] of Object.entries(object(result.remember ?? {}, `${where}, remember`))) {
    if (isValue(value)) continue;
    const at = `${where}, remember, ${key}`, change = object(value, at);
    only(change, ["add"], at);
    number(change.add, at);
  }
  if (result.does !== undefined) text(result.does, `${where}, does`);
}

/** Whether something is so in what the game remembers. What was never set counts as 0 for numbers, and as false. */
export function isSo(when: When | undefined, memory: ReadonlyMap<string, unknown>): boolean {
  const same = (known: unknown, value: unknown) => known === value || (known === undefined && (value === 0 || value === false));
  return Object.entries(when ?? {}).every(([key, test]) => {
    const known = memory.get(key);
    if (typeof test !== "object") return same(known, test);
    if ("not" in test) return !same(known, test.not);
    const amount = known === undefined ? 0 : known;
    return typeof amount === "number" && amount >= (test.from ?? -Infinity) && amount <= (test.to ?? Infinity);
  });
}

/** What was said in a dialogue. It is in the game's memory, so also in saved games. */
interface Said { last: string; once: string[] }

/** What people say, from the files of the project. */
export class Dialogues {
  constructor(private readonly project: Files, private readonly memory: Map<string, unknown>, private readonly random: Random, private readonly talk: Talk) {}

  /** Whether there is something to say now. */
  has(name: string): boolean {
    return this.fitting(name).length > 0;
  }

  /** For the scripts: see `Script.speak`. */
  start(owner: unknown, name: string, { beside = [], does, then }: SpeakOptions = {}): (() => void) | undefined {
    const fitting = this.fitting(name), said = this.said(name);
    if (fitting.length === 0) return undefined;
    const all = fitting.flatMap(({ remark, key }) => [remark.lines, ...(remark.or ?? [])].map((lines, i) => ({ remark, lines, key: i === 0 ? key : `${key}+${i}` })));
    const fresh = all.filter(({ key }) => key !== said.last), { remark, lines, key } = this.random.pick(fresh.length > 0 ? fresh : all);
    const { who, answers = {} } = this.project.dialogues![name]!;
    let stop = () => {}, over = false;

    const go = (part: AnswerFile, shown: readonly DialogueLine[], isRemark: boolean): void => {
      const choices = (part.choices ?? []).filter(({ when }) => isSo(when, this.memory));
      stop = this.talk.start(owner, {
        beside, lines: shown.map((line) => this.line(line, who)), choices: choices.map(({ text }) => text),
        then: (chosen) => {
          if (isRemark) this.memory.set(keyOf(name), { last: key, once: remark.once ? [...said.once, remark.id!] : said.once } satisfies Said);
          const choice = chosen === undefined ? undefined : choices[chosen]!;
          for (const result of [part, choice]) {
            if (!result) continue;
            this.remember(result.remember);
            if (result.does !== undefined) does?.(result.does);
          }
          // What it does may have cancelled it, or begun to talk itself.
          if (over) return;
          const answer = choice?.to === undefined ? undefined : answers[choice.to]!;
          if (answer) return go(answer, answer.lines, false);
          over = true;
          then?.();
        },
      });
    };
    go(remark, lines, true);
    return () => {
      if (over) return;
      over = true;
      stop();
    };
  }

  private fitting(name: string): { remark: RemarkFile; key: string }[] {
    const { says } = named(this.project.dialogues ?? {}, name, "dialogue", "speak"), { once } = this.said(name);
    const all = says.map((remark, i) => ({ remark, key: remark.id ?? String(i) })).filter(({ remark: { when, id } }) => isSo(when, this.memory) && !once.includes(id!));
    const first = all.filter(({ remark }) => remark.first);
    return first.length > 0 ? first : all;
  }

  private said(name: string): Said {
    return (this.memory.get(keyOf(name)) as Said | undefined) ?? { last: "", once: [] };
  }

  private remember(changes: Remember = {}): void {
    for (const [key, value] of Object.entries(changes)) this.memory.set(key, typeof value === "object" ? (Number(this.memory.get(key)) || 0) + value.add : (value as Plain));
  }

  /** A line as the player sees it: with the name and the picture of who says it. */
  line(line: DialogueLine, usually?: string): Line {
    const { text, who = usually, mood = USUAL } = typeof line === "string" ? { text: line } : line;
    if (who === undefined) return { text };
    const { name, portraits = {} } = named(this.project.people ?? {}, who, "person", "a line"), portrait = portraits[mood];
    return { text, who: name, ...(portrait !== undefined && { portrait }) };
  }
}

const keyOf = (name: string) => `said/${name}`;
