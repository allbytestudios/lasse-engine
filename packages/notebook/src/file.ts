// Reads and writes `.jnote` files: Markdown with a few additions (docs/engine/NOTEBOOK.md, section 5). Needs no page.
import { bookIn, wrongSigns } from "./later";
import type { Tested } from "./project";
import { readTest, type Case } from "./test-cell";

/** The version of the format that this code writes, and the newest one it can read. */
export const VERSION = 1;

/** The lines at the top of a file. */
export interface About {
  id: string;
  title: string;
  goal?: string;
  license?: string;
  /** Programs are type checked. */
  types: boolean;
  released: boolean;
  /** Programs may use a single `&` or `|`, which work on the bits of a number. Without it they are errors, for beginners who mean `&&` or `||`. */
  bits: boolean;
  /** Which programs see each other: those under the same title, or all in the file. */
  shares: "title" | "file";
}

export interface Notebook {
  about: About;
  /** The lines at the top, as they were written. */
  top: string[];
  parts: Part[];
}

interface Place {
  /** Its first line in the file, from 1. */
  line: number;
  /** How many empty lines come before it, so that a file can be written as it was. */
  gap: number;
}
export interface Title extends Place {
  kind: "title";
  level: 2 | 3 | 4;
  text: string;
  /** Stays the same when the text changes, because things are saved under it. */
  name?: string;
  optional: boolean;
  /** The line as it was written. */
  source: string;
}
export interface Text extends Place { kind: "text"; markdown: string }
export interface Program extends Place { kind: "program"; code: string; solution: boolean; /** Others can use its functions, but nobody sees how they work. */ closed?: true }
export interface Test extends Place { kind: "test"; source: string; cases: Case[]; /** What it tests in the project, instead of the program above it. */ tested?: Tested }
export interface Fold extends Place { kind: "fold"; title: string; /** It is always open, and about something that this later book explains. Empty when the book isn't decided yet. */ later?: string; parts: Inside[]; /** Empty lines before its end. */ endGap: number }
export type Inside = Text | Program | Test;
export type Part = Title | Inside | Fold;

export interface Mistake {
  line: number;
  message: string;
}

export interface Reading {
  /** Missing when the file can't be read at all, such as one from a newer version. */
  notebook?: Notebook;
  mistakes: Mistake[];
}

const KEYS = ["jnote", "id", "title", "goal", "license", "types", "released", "bits", "shares"];
const FENCE = /^(`{3,})(.*)$/;
/** A file in the project: never one outside of it. */
const FILE = /^test ([\w-]+(?:\/[\w-]+)*\.ts)$/;
/** Things that are somewhere in the project. */
const FIND = /^test find ([A-Za-z_$][\w$]*(?:, *[A-Za-z_$][\w$]*)*)$/;

export function readNotebook(source: string): Reading {
  const lines = source.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n").split("\n");
  const mistakes: Mistake[] = [];
  const wrong = (line: number, message: string) => void mistakes.push({ line, message });

  const end = lines.indexOf("---", 1);
  if (lines[0] !== "---" || end < 0) return { mistakes: [{ line: 1, message: "A notebook starts with lines about itself, between two lines with `---`." }] };
  const top = lines.slice(1, end);
  const about = readAbout(top, wrong);
  if (!about) return { mistakes };

  const parts: Part[] = [];
  let fold: Fold | undefined;
  let gap = 0;
  for (let i = end + 1; i < lines.length; i++) {
    const text = lines[i]!, line = i + 1;
    if (text.trim() === "") {
      gap++;
      continue;
    }
    const place = { line, gap };
    gap = 0;
    const add = (part: Inside) => void (fold?.parts ?? parts).push(part);

    const fence = FENCE.exec(text);
    if (fence) {
      const [, marks, name] = fence as unknown as [string, string, string];
      let close = i + 1;
      while (close < lines.length && lines[close] !== marks) close++;
      if (close === lines.length) wrong(line, `This block has no end. Close it with a line of its own: ${marks}`);
      const inside = lines.slice(i + 1, close).join("\n");
      i = close;
      if (name === "ts" || name === "ts solution" || name === "ts closed") add({ kind: "program", ...place, code: inside, solution: name === "ts solution", ...(name === "ts closed" && { closed: true }) });
      else if (name === "test") add({ kind: "test", ...place, source: inside, cases: readTest(inside, line + 1, wrong) });
      else if (FILE.test(name)) add({ kind: "test", ...place, source: inside, cases: readTest(inside, line + 1, wrong), tested: { file: FILE.exec(name)![1]! } });
      else if (FIND.test(name)) {
        const cases = readTest(inside, line + 1, wrong), finds = [...new Set(FIND.exec(name)![1]!.split(/, */))];
        for (const { kind, line } of cases.flatMap(({ steps }) => steps)) if (kind === "given" || kind === "swap") wrong(line, `A test that finds things in the project can't use \`${kind}\`.`);
        add({ kind: "test", ...place, source: inside, cases, tested: { finds } });
      }
      else if (name.startsWith("test ")) wrong(line, "After `test` comes a file of the project, such as `test rules/score.ts`, or what the test finds in the project, such as `test find addTax, addShipping`.");
      else wrong(line, `Blocks are marked \`ts\`, \`ts closed\`, \`ts solution\` or \`test\`, and this one has ${name ? `\`${name}\`` : "nothing"}.`);
      continue;
    }
    if (text.startsWith(":::")) {
      const [, title, mark] = /^(.*?)(?:\s*(\{\w[^{}]*\}))?$/.exec(text.slice(3).trim()) as unknown as [string, string, string?];
      if (title === "" && mark === undefined) {
        if (fold) fold.endGap = place.gap;
        else wrong(line, "This ends a fold, but none is open.");
        fold = undefined;
        continue;
      }
      if (fold) wrong(line, `The fold from line ${fold.line} is still open. A fold can't have another one inside.`);
      const later = mark === undefined ? undefined : bookIn(mark);
      if (mark !== undefined && later === undefined) wrong(line, `In \`{ }\`, a fold can have \`later\`, or \`later\` and the number of a book, such as \`{later 205}\`. This is something else: \`${mark}\`.`);
      if (title === "") wrong(line, "This needs a title in front of `{ }`.");
      fold = { kind: "fold", ...place, title, ...(later !== undefined && { later }), parts: [], endGap: 0 };
      parts.push(fold);
      continue;
    }
    if (/^#{1,6} /.test(text)) {
      if (fold) {
        wrong(line, `The fold from line ${fold.line} is still open. A fold can't have titles inside.`);
        fold = undefined;
      }
      parts.push({ kind: "title", ...place, ...readTitle(text, line, wrong) });
      continue;
    }
    let last = i;
    while (last + 1 < lines.length && lines[last + 1]!.trim() !== "" && !/^(`{3}|:::|#{1,6} )/.test(lines[last + 1]!)) last++;
    add({ kind: "text", ...place, markdown: lines.slice(i, last + 1).join("\n") });
    i = last;
  }
  if (fold) wrong(fold.line, "This fold has no end. Close it with a line of its own: :::");

  const notebook = { about, top, parts };
  checkOrder(notebook, wrong);
  mistakes.push(...wrongSigns(notebook));
  return { notebook, mistakes: mistakes.sort((a, b) => a.line - b.line) };
}

function readAbout(top: string[], wrong: (line: number, message: string) => void): About | undefined {
  const values = new Map<string, string>();
  top.forEach((text, i) => {
    if (text.trim() === "") return;
    const [, key, value] = /^(\w+):\s*(.*?)\s*$/.exec(text) ?? [];
    if (key === undefined || value === undefined) return wrong(i + 2, "Lines at the top look like `title: Arrays`.");
    if (!KEYS.includes(key)) return wrong(i + 2, `There's no setting \`${key}\`. These exist: ${KEYS.join(", ")}.`);
    if (values.has(key)) return wrong(i + 2, `\`${key}\` is there twice.`);
    values.set(key, value);
  });
  const lineOf = (key: string) => Math.max(0, top.findIndex((text) => text.startsWith(`${key}:`))) + 2;

  const version = values.get("jnote");
  if (version === undefined || !/^[1-9]\d*$/.test(version)) {
    wrong(lineOf("jnote"), `The top needs the version of the format: \`jnote: ${VERSION}\`.`);
    return undefined;
  }
  if (Number(version) > VERSION) {
    wrong(lineOf("jnote"), `This notebook has version ${version} of the format, and this program reads up to version ${VERSION}. Use a newer one.`);
    return undefined;
  }
  const oneOf = <T extends string>(key: string, choices: readonly T[], usual: T): T => {
    const value = values.get(key);
    if (value === undefined || choices.includes(value as T)) return (value as T | undefined) ?? usual;
    wrong(lineOf(key), `\`${key}\` can be ${choices.join(" or ")}, not \`${value}\`.`);
    return usual;
  };
  for (const key of ["id", "title"]) if (!values.get(key)) wrong(lineOf(key), `The top needs \`${key}\`.`);
  const goal = values.get("goal"), license = values.get("license");
  return {
    id: values.get("id") ?? "", title: values.get("title") ?? "", ...(goal && { goal }), ...(license && { license }),
    types: oneOf("types", ["yes", "no"], "no") === "yes",
    released: oneOf("released", ["yes", "no"], "yes") === "yes",
    bits: oneOf("bits", ["yes", "no"], "yes") === "yes",
    shares: oneOf("shares", ["title", "file"], "title"),
  };
}

function readTitle(source: string, line: number, wrong: (line: number, message: string) => void): Omit<Title, "kind" | keyof Place> {
  const [, marks, rest] = /^(#+) +(.*?)\s*$/.exec(source) as unknown as [string, string, string];
  if (marks.length < 2 || marks.length > 4) wrong(line, "Titles start with `##`, `###` or `####`. The title of the whole notebook is at the top.");
  let text = rest, name: string | undefined, optional = false;
  for (let found; (found = /^(.*?)\s*\{([^{}]*)\}$/.exec(text)); ) {
    text = found[1]!;
    for (const word of found[2]!.split(/\s+/).filter(Boolean).reverse()) {
      if (word === "optional") optional = true;
      else if (/^#[\w-]+$/.test(word) && name === undefined) name = word.slice(1);
      else wrong(line, `In \`{ }\`, a title can have a name such as \`#total\`, and \`optional\`. This isn't one of them: \`${word}\`.`);
    }
  }
  if (text === "") wrong(line, "This title has no text.");
  return { level: Math.min(4, Math.max(2, marks.length)) as 2 | 3 | 4, text, ...(name !== undefined && { name }), optional, source };
}

/** What can only be judged with the parts around it. */
function checkOrder({ parts }: Notebook, wrong: (line: number, message: string) => void): void {
  const names = new Map<string, number>();
  let title: Title | undefined;
  let hasProgram = false, hasTest = false, optionalFrom = Infinity;
  for (const part of parts) {
    if (part.kind === "title") {
      title = part;
      hasProgram = hasTest = false;
      if (part.level <= optionalFrom) optionalFrom = part.optional ? part.level : Infinity;
      if (part.name === undefined) continue;
      const before = names.get(part.name);
      if (before !== undefined) wrong(part.line, `The name \`#${part.name}\` is already used on line ${before}.`);
      else names.set(part.name, part.line);
      continue;
    }
    for (const item of part.kind === "fold" ? part.parts : [part]) {
      if (part.kind === "fold" && part.later !== undefined && item.kind !== "text") {
        wrong(item.line, "What is about a later book only has text, and no programs or tests.");
        continue;
      }
      if (item.kind === "program" && !item.solution) {
        hasProgram = !item.closed; // nobody can change a closed one, so there is nothing to test
        hasTest = false; // the next test and solution belong to this program
      }
      if (item.kind === "program" && item.solution) {
        if (part.kind !== "fold") wrong(item.line, "Put a solution in a fold, so that nobody sees it by accident.");
        if (!hasTest) wrong(item.line, "This solution has no test above it, under the same title.");
      }
      if (item.kind !== "test") continue;
      if (!hasProgram && !item.tested) wrong(item.line, "This test has no program above it, under the same title. A closed one can't have a test.");
      if (title?.name === undefined && optionalFrom === Infinity) wrong(item.line, "This test counts, so the title above it needs a name that never changes, such as `{#total}`.");
      hasTest = true;
    }
  }
}

/** Writes a notebook. One that was read and not changed comes out as it was. */
export function writeNotebook({ top, parts }: Pick<Notebook, "top" | "parts">): string {
  const lines = ["---", ...top, "---"];
  const block = (name: string, inside: string) => {
    const longest = Math.max(2, ...inside.split("\n").map((line) => /^`*/.exec(line)![0].length));
    const marks = "`".repeat(longest + 1);
    return `${marks}${name}\n${inside === "" ? "" : `${inside}\n`}${marks}`;
  };
  const write = (part: Part): void => {
    lines.push(...Array<string>(part.gap).fill(""));
    if (part.kind === "title") lines.push(part.source);
    if (part.kind === "text") lines.push(part.markdown);
    if (part.kind === "program") lines.push(block(part.solution ? "ts solution" : part.closed ? "ts closed" : "ts", part.code));
    if (part.kind === "test") lines.push(block(part.tested ? `test ${"file" in part.tested ? part.tested.file : `find ${part.tested.finds.join(", ")}`}` : "test", part.source));
    if (part.kind !== "fold") return;
    lines.push(`::: ${part.title}${part.later === undefined ? "" : part.later === "" ? " {later}" : ` {later ${part.later}}`}`);
    part.parts.forEach(write);
    lines.push(...Array<string>(part.endGap).fill(""), ":::");
  };
  parts.forEach(write);
  return `${lines.join("\n")}\n`;
}
