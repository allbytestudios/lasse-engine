// Reads what is inside a `test` block: cases with a name, and indented lines that say what to try and what must be true.
export interface Case {
  /** What it shows, in plain words. */
  name: string;
  line: number;
  steps: Step[];
}

/** `line` is its line in the file. Code stays text here: it only ever runs in the sandbox. */
export type Step = { line: number } & (
  | { kind: "given"; name: string; value: string }
  | { kind: "is"; name: string; value: string }
  | { kind: "true"; question: string }
  | { kind: "fails"; call: string; text: string }
  | { kind: "prints"; text: string }
  | { kind: "allows" | "refuses"; code: string }
  | { kind: "swap"; name: string; code: string }
  | { kind: "calls" | "leaves"; names: string[] }
);

const NAME = "[A-Za-z_$][\\w$]*";
const NAMES = new RegExp(`^${NAME}(\\.${NAME})*(, ${NAME}(\\.${NAME})*)*$`);
const GIVEN = new RegExp(`^(${NAME}) = (.+)$`);
const IS = new RegExp(`^(${NAME}) is (.+)$`);

export function readTest(source: string, firstLine: number, wrong: (line: number, message: string) => void): Case[] {
  const lines = source.split("\n");
  const cases: Case[] = [];
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]!.trimEnd(), line = firstLine + i;
    if (text === "") continue;
    if (!/^\s/.test(text)) {
      cases.push({ name: text, line, steps: [] });
      continue;
    }
    const now = cases.at(-1);
    if (!now) {
      wrong(line, "A case starts with its name, on a line that isn't indented.");
      continue;
    }
    if (!/^ {2}\S/.test(text)) {
      wrong(line, "Lines in a case are indented by two spaces. Only the code after `swap` is indented further.");
      continue;
    }
    const [, word, rest] = /^ {2}(\S+) ?(.*)$/.exec(text) as unknown as [string, string, string];
    if (word === "swap") {
      const code: string[] = [];
      while (i + 1 < lines.length && (/^ {4}/.test(lines[i + 1]!) || lines[i + 1]!.trim() === "")) code.push(lines[++i]!.slice(4));
      while (code.at(-1)?.trim() === "") code.pop();
      if (!new RegExp(`^${NAME}$`).test(rest)) wrong(line, "After `swap` comes the name of a function, an object or a class.");
      else if (code.length === 0) wrong(line, `Write the other version of \`${rest}\` below this line, indented by four spaces.`);
      else now.steps.push({ kind: "swap", line, name: rest, code: code.join("\n") });
      continue;
    }
    const step = readStep(word, rest);
    if (typeof step === "string") wrong(line, step);
    else now.steps.push({ ...step, line });
  }
  if (cases.length === 0) wrong(firstLine - 1, "This test is empty.");
  for (const { name, line, steps } of cases) {
    if (!steps.some(({ kind }) => kind !== "given" && kind !== "swap")) wrong(line, `The case "${name}" doesn't check anything. Add a line with \`expect\`, \`fails\`, \`prints\`, \`allows\`, \`refuses\`, \`calls\` or \`leaves out\`.`);
  }
  return cases;
}

type WithoutLine<T> = T extends unknown ? Omit<T, "line"> : never;

/** What a line says, or what is wrong with it. */
function readStep(word: string, rest: string): WithoutLine<Step> | string {
  switch (word) {
    case "given": {
      const [, name, value] = GIVEN.exec(rest) ?? [];
      return name && value ? { kind: "given", name, value } : "A starting value looks like this: `given total = 5`.";
    }
    case "expect": {
      if (rest === "") return "After `expect` comes what must be true, such as `total is 5` or `total > 5`.";
      const [, name, value] = IS.exec(rest) ?? [];
      return name && value ? { kind: "is", name, value } : { kind: "true", question: rest };
    }
    case "fails": {
      const [, call, quoted] = /^(.+) with ("(?:[^"\\]|\\.)+")$/.exec(rest) ?? [];
      try {
        if (call && quoted) return { kind: "fails", call, text: JSON.parse(quoted) as string };
      } catch { /* It isn't text in quotes. */ }
      return 'Write the call, and then a part of the error\'s message in double quotes: `fails readAge("x") with "x"`.';
    }
    case "prints": {
      try {
        const text: unknown = JSON.parse(rest);
        if (typeof text === "string") return { kind: "prints", text };
      } catch { /* It isn't text in quotes. */ }
      return 'The line that it prints goes in double quotes: `prints "blue"`.';
    }
    case "allows":
    case "refuses":
      return rest === "" ? `After \`${word}\` comes a line of code.` : { kind: word, code: rest };
    case "calls":
    case "leaves": {
      const names = word === "calls" ? rest : rest.startsWith("out ") ? rest.slice(4) : "";
      return NAMES.test(names) ? { kind: word, names: names.split(", ") } : "Name the functions like this: `calls addTax, addShipping` or `leaves out addTax`.";
    }
    default:
      return `A line in a case starts with given, expect, fails, prints, allows, refuses, calls, leaves out or swap, not with \`${word}\`.`;
  }
}
