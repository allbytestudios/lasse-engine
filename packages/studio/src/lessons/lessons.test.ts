import { course, drafts, glossary, lessons, programming101, projects, revisions, showDrafts, stepNames, topicsOf, type PredictTask, type ProgramCheck, type Task, type WriteTask } from "@lasse-engine/lessons";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Device, NOBODY } from "./device";
import { explainError, keys, memoryRecords } from "@lasse-engine/studio/src/tools";
import { explainAll, explainAt } from "./explain";
import { judgeChange, judgePrediction, judgeProgram, writePrediction } from "./judge";
import { waiting } from "./play";
import { gameAbove } from "./tables";
import { openPreview } from "./preview";
import { parseProgramResult, prepare, type ProgramResult } from "./program";
import { explainIds, LessonProgress, type TopicRecord } from "./progress";
import { neededPrograms } from "@lasse-engine/studio/src/tools";
import { vary } from "./vary";

/** What a visitor sees, before the drafts are added for the other tests. */
const before = { ...lessons };
const oldGame = projects["rock-paper-scissors"]!;
const visitors = { course: structuredClone(course), steps: { ...stepNames }, single: prepare("const a = 6 & 3;") };
const released = { lessons: Object.keys(lessons), projects: Object.keys(projects), ready: course.filter(({ milestone }) => milestone.ready).map(({ milestone }) => milestone.id) };
showDrafts();

/** Runs a program as the sandbox does, but right here. */
function run(source: string, given?: ProgramCheck["given"], above?: string[], versions?: ProgramCheck["versions"]): ProgramResult {
  const prepared = prepare(source, given, above, versions);
  if ("error" in prepared) return { output: [], values: {}, error: prepared.error };
  let sent: unknown;
  new Function("self", "postMessage", "console", `const __jqProgram = (...args) => self.__jqProgram(...args);${prepared.script}`)(
    {}, (data: unknown) => (sent = structuredClone(data)), {},
  );
  return parseProgramResult(sent);
}
const changed = (task: PredictTask, source: string) => judgeChange(task.change!, run(source), new Map(task.change!.uses.map((use) => {
  const other = vary(source, use);
  return [use, other === undefined ? undefined : run(other)];
})));
const check = (task: WriteTask, source: string) => task.checks.map((item) => judgeProgram(item, run(source, item.given, [], item.versions)));
const passes = (task: WriteTask, source: string) => check(task, source).every(({ passed }) => passed);
/** Runs every program in the explanation. */
const runExplained = (progress: LessonProgress) => explainIds(lessons.D2!).forEach((id) => progress.record(lessons.D2!, { id }, true));
const task = (id: string) => [...lessons.D2!.use, ...lessons.D2!.test.flat()].find((item) => item.id === id) as WriteTask;

describe.each(Object.values(lessons))("lesson $id", (lesson) => {
  const all: Task[] = [...lesson.examples, ...lesson.use, ...lesson.test.flat(), ...lesson.more.examples, ...lesson.more.practice];
  const written = all.filter((item): item is WriteTask => item.kind === "write");
  const predicted = all.filter((item): item is PredictTask => item.kind === "predict");

  it("is an approved topic, and every task has its own id", () => {
    expect(course.flatMap(topicsOf)).toContainEqual(expect.objectContaining({ id: lesson.id, title: lesson.title }));
    if (before[lesson.id]) expect(visitors.course.flatMap(topicsOf)).toContainEqual(expect.objectContaining({ id: lesson.id, title: before[lesson.id]!.title }));
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
  });

  it.each(written)("$id: the solution passes, the start and fixed answers do not", (item) => {
    expect(check(item, item.solution).filter(({ passed }) => !passed)).toEqual([]);
    if (!item.types) expect(passes(item, item.code)).toBe(false); // with `types`, types.test.ts tries the start
    if (item.checks.every(({ given }) => !given)) return; // there, one fixed answer is the task
    // The right answer to the first check, written down without working it out.
    const fixed = Object.entries(item.checks[0]!.holds!).map(([name, value]) => `var ${name} = ${JSON.stringify(value)};`).join("\n");
    const start = item.code.split("\n").filter((line) => /^const \w+ = .*;$/.test(line) && !Object.keys(item.checks[0]!.holds!).some((name) => line.startsWith(`const ${name} `)));
    expect(check(item, `${start.join("\n")}\n${fixed}`)[0]!.passed).toBe(true);
    expect(passes(item, `${start.join("\n")}\n${fixed}`)).toBe(false);
  });

  it.each(predicted)("$id: prints what the lesson says", ({ code, output }) => {
    expect(run(code)).toMatchObject({ output });
  });

  it.each(predicted.filter(({ change }) => change))("$id: the change can be made, and isn't there yet", (item) => {
    expect(changed(item, item.change!.solution).filter(({ passed }) => !passed)).toEqual([]);
    expect(changed(item, item.code)[0]!.passed).toBe(false);
    if (item.change!.uses.length > 0) expect(changed(item, item.change!.output.map((line) => `console.log(${JSON.stringify(line)});`).join("\n"))[1]!.passed).toBe(false);
  });

  it("explains with programs that run", () => {
    expect(explainIds(lesson).length).toBeGreaterThan(0); // running them is what counts as read
    const codes = lesson.explain.flatMap((block) => (block.kind === "code" ? [block.repaired ?? block.code] : []));
    codes.forEach((code, i) => expect(run(code, {}, codes.slice(0, i)).error, code).toBeUndefined());
    for (const block of lesson.explain) if (block.kind === "code" && block.repaired && !lesson.typed) expect(run(block.code).error, "starts out broken").toBeDefined();
  });

  it("says what to make, of which type, and when a loop is needed", () => {
    const writing = [...lesson.use, ...lesson.test.flat(), ...lesson.more.practice].filter((task) => task.kind === "write");
    for (const { id, text, checks, solution } of writing) {
      for (const name of checks.flatMap(({ holds = {} }) => Object.keys(holds))) expect(text, id).toContain(`\`${name}\``);
      expect(text, id).toMatch(/\*\*(number|string|boolean)s?\*\*/);
      if (/\b(for|while) \(/.test(solution)) expect(text, id).toMatch(/\bloop\b/);
    }
  });

  it("gives no result away in a comment before a program has run", () => {
    const shown = [...lesson.explain.flatMap((block) => (block.kind === "code" ? [block.code] : [])), ...predicted.map(({ code }) => code)];
    for (const code of shown) expect(code).not.toContain("//");
  });

  it("tests this topic and earlier ones, in several versions, without hinting at which", () => {
    const order = course.flatMap(topicsOf).map(({ id }) => id);
    for (const versions of lesson.test) {
      expect(versions.length).toBeGreaterThan(1);
      expect(new Set(versions.map(({ kind }) => kind)).size).toBe(1);
      for (const { needs = [], title } of versions) {
        expect(needs.length, title).toBeGreaterThan(0);
        for (const id of needs) expect(order.indexOf(id), id).toBeLessThanOrEqual(order.indexOf(lesson.id));
        for (const id of needs) expect(order).toContain(id);
      }
    }
    if (lesson.id !== order[0]) expect(lesson.test.some(([first]) => !first!.needs!.includes(lesson.id)), "one that needs only earlier topics").toBe(true);
    for (const item of all) if (item.kind === "choice") expect(item.options.filter(({ best }) => best)).toHaveLength(1);
  });
});

describe.each([...Object.values(projects), oldGame].map((game) => ({ game, name: game === oldGame ? `${game.id}, as released` : game.id })))("milestone $name", ({ game }) => {
  const outcomes = (step: (typeof game.steps)[number], source: string) =>
    step.checks.map((item) => judgeProgram(item, run(source, item.given ?? {}, gameAbove(item), item.versions)));
  const works = (step: (typeof game.steps)[number], source: string) => outcomes(step, source).every(({ passed }) => passed);

  it("is in the course, and marked as ready there", () => {
    expect(course.map(({ milestone }) => milestone).filter(({ ready }) => ready).map(({ id, title }) => [id, title])).toContainEqual([game.id, game.title]);
  });

  it("has steps that each need new work, and keep what worked before", () => {
    let start = game.code;
    for (const step of game.steps) {
      expect(works(step, start), step.title).toBe(false);
      expect(outcomes(step, step.solution).filter(({ passed }) => !passed), step.title).toEqual([]);
      for (const name of step.checks.flatMap(({ holds = {} }) => Object.keys(holds))) expect(step.text, step.id).toContain(`\`${name}\``);
      expect(run(start, step.checks[0]!.given ?? {}, gameAbove(step.checks[0]!)).error, "runs without its new part").toBeUndefined();
      start = step.solution;
    }
  });

  it("explains itself, and every word and sign in it", () => {
    for (const block of game.explain) if (block.kind === "code") {
      const { output, error } = run(block.code, {}, gameAbove(game.sample ?? {}));
      expect(error).toBeUndefined();
      expect(output.slice(0, 2)).toEqual({ "guess-the-word": ["tree", "e"], "guess-the-number": ["51", "NaN"] }[game.id] ?? ["rock", "scissors"]);
    }
    for (const { solution } of game.steps) {
      for (const { 0: word, index } of solution.matchAll(/\w+|[^\s\w]/g)) {
        const found = explainAt(solution, index, [], game.names);
        expect(found, word).toBeDefined();
        expect(found!.what, word).not.toMatch(/^Nothing in this program/);
      }
    }
  });
});

describe("rock, paper, scissors", () => {
  it("has other step ids than the released one, because programs from there don't work in it", () => {
    const old = oldGame.steps.map(({ id }) => id);
    for (const { id } of projects["rock-paper-scissors"]!.steps) expect(old).not.toContain(id);
  });

  it("can be played round by round, with the points from the round before", () => {
    const { solution } = projects["rock-paper-scissors"]!.steps.at(-1)!;
    let points = { playerPoints: 0, computerPoints: 0 };
    const play = (player: string, computer: string) => {
      const { values } = run(solution, { player, computer, ...points });
      points = { playerPoints: values.playerPoints!.value as number, computerPoints: values.computerPoints!.value as number };
      return [values.result!.value, values.playerStars!.value, values.computerStars!.value];
    };
    expect([play("rock", "scissors"), play("rock", "rock"), play("rock", "paper"), play("paper", "rock")])
      .toEqual([["you win", "*", ""], ["draw", "*", ""], ["computer wins", "*", "*"], ["you win", "**", "*"]]);
  });
});

describe("rock, paper, scissors, as released", () => {
  const [, , , last] = oldGame.steps;

  it("notices a loop that goes on too long or stops too early", () => {
    const wrong = (from: string, to: string) => last!.checks.map((item) => judgeProgram(item, run(last!.solution.replace(from, to), {}, gameAbove(item))));
    expect(wrong("&&", "||")[0]!.detail).toContain("the game should be over by now");
    expect(wrong("playerPoints < 3", "playerPoints < 2")[0]!.passed).toBe(false);
  });

  it("waits for the player wherever the program asks", () => {
    expect(waiting(last!.solution, "playerChooses")).toMatchObject({ code: expect.stringContaining("const player = (await playerChooses());") });
    expect(waiting("const same = playerChooses() === playerChooses();", "playerChooses")).toEqual({ code: "const same = (await playerChooses()) === (await playerChooses());" });
    expect(waiting("const f = () => playerChooses();", "playerChooses")).toHaveProperty("error");
    expect(waiting("const = 1;", "playerChooses")).toHaveProperty("error");
  });

  it("counts its steps, and is completed as a milestone", async () => {
    const progress = await LessonProgress.open({ load: () => ({}), save() {} });
    const game = projects["rock-paper-scissors"]!;
    expect([progress.status(game.id), progress.percent(game.id)]).toEqual(["not started", 0]);
    progress.record(game, game.steps[0]!, true);
    expect([progress.status(game.id), progress.percent(game.id)]).toEqual(["in progress", 25]);
    progress.completeMilestone(game.id);
    expect(progress.status(game.id)).toBe("completed");
  });
});

describe("guess the word", () => {
  const { steps } = projects["guess-the-word"]!;
  const last = steps.at(-1)!;
  const passes = (source: string) => last.checks.map((item) => judgeProgram(item, run(source, item.given ?? {})).passed);

  it("accepts other ways to write it, and notices a wrong limit", () => {
    expect(passes(last.solution.replace("wrong === 8", "wrong >= 8"))).not.toContain(false);
    expect(passes(last.solution.replace("wrong === 8", "wrong === 7"))).toContain(false);
    expect(passes(last.solution.replace("wrong === 8", "wrong === 9"))).toContain(false);
  });

  it("can be played guess by guess", () => {
    const guesses: string[] = [];
    let wrong = 0;
    const seen = [..."estr"].map((guess) => {
      guesses.push(guess);
      const { values } = run(last.solution, { word: "tree", guess, guesses, wrong });
      wrong = values.wrong!.value as number;
      return [values.shown!.value, wrong, values.result!.value];
    });
    expect(seen).toEqual([["__ee", 0, null], ["__ee", 1, null], ["t_ee", 1, null], ["tree", 1, "won"]]);
  });
});

/** Functions are taught in chapter 3. Before that, a program calls `console.log` and what strings and arrays can do, and nothing else. */
describe("before functions are taught", () => {
  const code: [string, string][] = programming101.chapters.slice(0, 2).flatMap(({ milestone, ...chapter }) => [...topicsOf(chapter).map(({ id }) => id), milestone.id]).flatMap((id) => {
    const found: [string, string][] = [];
    const visit = (value: unknown, key = ""): void => {
      if (typeof value === "string") { if (key === "code" || key === "solution" || key === "repaired") found.push([id, value]); }
      else if (typeof value === "object" && value !== null) for (const [name, inner] of Object.entries(value)) visit(inner, name);
    };
    visit(lessons[id] ?? projects[id]);
    return found;
  });

  it("no program makes or calls one of its own", () => {
    expect(code.length).toBeGreaterThan(200);
    const keywords = ["if", "while", "for", "switch"];
    for (const [id, source] of code) {
      const bare = source.replace(/\/\/.*|"(?:[^"\\\n]|\\.)*"/g, '""');
      expect(bare, id).not.toMatch(/\bfunction\b|=>/);
      for (const [, name] of bare.matchAll(/(?<![.\w])(\w+)\s*\(/g)) expect(keywords, `${id}: ${name}()`).toContain(name);
    }
  });
});

describe("guess the number", () => {
  const { steps } = projects["guess-the-number"]!;
  const last = steps.at(-1)!;

  it("can always be won in 7 guesses, by halving", () => {
    for (const secret of [1, 37, 64, 100]) {
      const guesses: number[] = [];
      let [low, high] = [1, 100];
      let result: unknown = null;
      while (result === null) {
        const guess = Math.floor((low + high) / 2);
        const { values } = run(last.solution, { secret, typed: String(guess), guesses });
        guesses.push(guess);
        if (values.answer!.value === "too low") low = guess + 1;
        else high = guess - 1;
        result = values.result!.value;
      }
      expect(result, String(secret)).toBe("won");
    }
  });
});

describe("arrays", () => {
  it("are called that in the preview, also in the glossary, and visitors keep the old words", () => {
    const first = (lesson: typeof before.D2) => lesson!.explain.find(({ kind }) => kind === "text") as { text: string };
    expect(first(lessons.D2).text).toContain("An **array** solves this. It's a list of values: one variable");
    expect(first(before.D2).text).toContain("A **list** solves this.");
    expect(glossary["list ["]!.what).toMatch(/form an \*\*array\*\*, which is a list of values\.$/);
    expect(lessons.D2!.use.map(({ code, solution }) => [code, solution])).toEqual(before.D2!.use.map(({ code, solution }) => [code, solution]));
    for (const id of ["Q4", "D1", "D2", "D3", "D4"]) expect(JSON.stringify({ ...lessons[id], more: [] }), id).not.toMatch(/\b[Aa] array\b/);
  });
});

describe("test cases that learners write", () => {
  const written = Object.values(lessons).flatMap(({ use, test }) => [...use, ...test.flat()]).filter((item): item is WriteTask => item.kind === "write" && item.checks.some(({ versions }) => versions));

  it("have to notice every mistake, so none passes without real ones", () => {
    expect(written.length).toBeGreaterThan(4);
    for (const task of written) {
      for (const { versions, name } of task.checks) if (versions) expect(name).toMatch(/they notice|test cases notice/);
      const { solution } = task;
      const real = solution.match(/^const allPass = .*;$/m)![0];
      for (const fake of ["true", "false"]) expect(passes(task, solution.replace(real, `const allPass = ${fake};`)), task.id).toBe(false);
      // Each of the solution's own test cases is needed.
      for (const name of real.match(/\w+(?= &&|;)/g)!) {
        expect(passes(task, solution.replace(real, real.replace(new RegExp(`\\b${name}\\b`), "true"))), `${task.id} without ${name}`).toBe(false);
      }
    }
  });

  it("says what is wrong with them", () => {
    const task = written.find(({ id }) => id === "missing-border")!;
    const outcomes = check(task, `${task.code}const allPass = below && above;`);
    expect(outcomes.map(({ passed }) => passed)).toEqual([true, false, true, true]);
    expect(outcomes[1]!.detail).toContain("this version has a mistake");
    expect(check(task, "const allPass = true;")[1]!.detail).toContain("Keep the function `isFree`");
  });

  it("run with another version in the same place", () => {
    const source = "function f(a: number): number {\n  return a;\n}\nconst b = f(2);\nmissing;";
    expect(run(source.replace("\nmissing;", ""), {}, [], { f: "function f(a) { return a * 10; }" }).values.b).toEqual({ text: "20", value: 20 });
    expect(run(source, {}, [], { f: "function f(a) { return a * 10; }" }).error!.line).toBe(run(source).error!.line);
  });
});

describe("running a program", () => {
  it("starts it with other values, and keeps line numbers", () => {
    const source = "const list: number[] = [\n  1,\n  2,\n];\nconst size = list.length;\nlist[9].x;\n";
    expect(prepare(source, { list: [5] })).toMatchObject({ script: expect.stringContaining("const list = [5]\n\n\n;") });
    expect(run("const a = [1, 2];\nconst b = a.length;", { a: [7] }).values).toEqual({ a: { text: "[7]", value: [7] }, b: { text: "1", value: 1 } });
  });

  it("says what keeps a program from starting", () => {
    expect(prepare("const a = 1;\nconst b = ;")).toMatchObject({ error: { line: 2 } });
    expect(prepare("const b = 1;", { a: 2 })).toMatchObject({ error: { message: expect.stringContaining("Keep the line that gives `a`") } });
    expect(prepare("export const a = 1;")).toMatchObject({ error: { message: expect.stringContaining("import or export") } });
  });

  it("keeps what was printed before it stopped", () => {
    expect(run("console.log(1);\nnope;")).toMatchObject({ output: ["1"], values: {}, error: { message: "nope is not defined" } });
  });

  it("does not trust what comes back", () => {
    for (const data of [undefined, null, 3, {}, { output: [1] }, { output: [], values: 3 }]) {
      expect(parseProgramResult(data).error).toEqual({ message: "We couldn't run your program." });
    }
    expect(parseProgramResult("timeout").error!.message).toContain("a loop that never ends");
    expect(parseProgramResult({ output: [], values: [["a", null], 4, ["b", { text: "1", value: 1 }]] }).values).toEqual({ b: { text: "1", value: 1 } });
  });
});

describe("using variables from programs above", () => {
  const above = ["const scores = [1, 2];\nconsole.log(scores);", "scores.push(3);", "nope;", "const other = 5;"];

  it("brings along only what is needed, and prints only its own lines", () => {
    expect(neededPrograms("console.log(scores.length);", above)).toEqual(above.slice(0, 2));
    expect(run("console.log(scores.length);", {}, above)).toMatchObject({ output: ["3"], values: {} });
    expect(neededPrograms("console.log(1);", above)).toEqual([]);
  });

  it("lets a program make the same name again", () => {
    expect(run("const scores = 7;\nconsole.log(scores + other);", {}, above).output).toEqual(["12"]);
    expect(run("console.log(a);", {}, ["const a = 1;", "const a = 2;"]).output).toEqual(["2"]);
  });

  it("counts lines from its own start, and says so when a program above fails", () => {
    expect(run("scores;\nmissing;", {}, above).error).toMatchObject({ message: "missing is not defined" });
    expect(run("console.log(b);", {}, ["const b = nope;"]).error!.message).toBe("This program needs one of the programs above, and that one stops with an error: nope is not defined");
    expect(run("console.log(b);", {}, ["const b = ;\nconst c = 1;"]).error).toBeDefined();
  });

  it("explains a name from above", () => {
    expect(explainAt("scores;", 0, above)!.what).toContain("comes from one of the programs above");
    expect(explainAt("prise * 2;", 0)!.what).toContain("Nothing in this program creates `prise`");
  });
});

describe("saying what went wrong", () => {
  it("names the variable", () => {
    const total = task("total");
    expect(check(total, "const prices = [4, 10, 6];")[0]!.detail).toBe("There's no variable named `total`. If you created it inside `{ }`, it only exists there, so create it outside.");
    expect(check(total, "const prices = [4, 10, 6];\nlet total = 14;")[0]).toEqual({
      name: "4, 10 and 6 add up to 20", passed: false, given: [], expected: ["total = 20"], actual: ["total = 14"], detail: "`total` is 14, but it should be 20.",
    });
  });

  it("notices when a list that had to stay the same was changed", () => {
    const source = "const scores = [45, 80, 50, 92];\nconst passed = [];\nwhile (scores.length > 0) { const s = scores.shift(); if (s >= 50) passed.push(s); }";
    expect(check(task("passed"), source).map(({ passed }) => passed)).toEqual([true, true, true, true, false]);
  });

  it.each(["red\nblue\n3", "red, blue, 3", "red blue 3", "red,blue,3", ' "red"  \'blue\'\n\n3 '])("accepts the prediction %j", (answer) => {
    expect(judgePrediction(lessons.D2!.examples[0]!, answer)).toBe(true);
  });

  it.each(["", "red blue", "blue red 3", "red green 3", "redblue3", "red blue 3 3"])("does not accept the prediction %j", (answer) => {
    expect(judgePrediction(lessons.D2!.examples[0]!, answer)).toBe(false);
  });

  it("minds capitals only when the question is about them", () => {
    const item = lessons.D2!.examples[1]!;
    expect([judgePrediction(item, "dev ben cleo"), judgePrediction({ ...item, capitals: true }, "dev ben cleo")]).toEqual([true, false]);
  });

  it("writes an answer as JavaScript would, without correcting the values", () => {
    const [lines, list] = lessons.D2!.examples;
    expect(writePrediction(list!, "dev, Ben, Cleo")).toBe('["Dev", "Ben", "Cleo"]');
    expect(writePrediction(list!, "Ana Ben 3")).toBe('["Ana", "Ben", 3]');
    expect(writePrediction(lines!, "blue, red, 3")).toBe("blue\nred\n3");
    expect(writePrediction(list!, "")).toBe("");
    expect(writePrediction({ ...lines!, output: ["Hello Ana"] }, "Hi Ana")).toBe("Hi Ana");
  });

  it("accepts a list with or without its signs, but an empty one needs them", () => {
    const list = lessons.D2!.examples[1]!;
    for (const answer of ['["Dev", "Ben", "Cleo"]', "[Dev, Ben, Cleo]", "Dev Ben Cleo"]) expect(judgePrediction(list, answer)).toBe(true);
    expect([judgePrediction({ ...list, output: ["[]"] }, "[ ]"), judgePrediction({ ...list, output: ["[]"] }, "")]).toEqual([true, false]);
  });
});

describe("changing the temperatures program to print 8", () => {
  const item = lessons.D2!.examples.find(({ id }) => id === "counting")!;
  const loop = "for (const temperature of temperatures) {\n  if (temperature > 17) {\n    warm = warm + 1;\n  }\n}";
  const verdict = (source: string) => changed(item, source).map(({ passed, detail }) => detail ?? passed);
  const must = "Your program needs to use an array (a list) and a loop.";

  it.each([
    ["more values", `const temperatures = [18, 21, 16, 20, 25, 19, 22, 30, 18];\nlet warm = 0;\n${loop}\nconsole.log(warm);`],
    ["another start", `const temperatures = [18, 21, 16];\nlet warm = 6;\n${loop}\nconsole.log(warm);`],
    ["another condition", `const temperatures = [1, 2, 3, 4, 5, 6, 7, 8];\nlet warm = 0;\n${loop.replace("17", "0")}\nconsole.log(warm);`],
    ["other steps", `const temperatures = [18, 21, 16];\nlet warm = 0;\n${loop.replace("+ 1", "+ 4")}\nconsole.log(warm);`],
    ["counting positions", "const t = [1, 2, 3, 4, 5, 6, 7, 8];\nlet n = 0;\nfor (let i = 0; i < t.length; i++) n++;\nconsole.log(n);"],
    ["forEach", "const t = [1, 2, 3, 4, 5, 6, 7, 8];\nlet n = 0;\nt.forEach(() => { n++; });\nconsole.log(n);"],
    ["push", "const t = [];\nt.push(3);\nt.push(5);\nlet n = 0;\nfor (const x of t) n += x;\nconsole.log(n);"],
  ])("accepts %s", (_, source) => expect(verdict(source)).toEqual([true, true]));

  it.each([
    ["nothing but the answer", "console.log(8);", "Right now, it doesn't have an array."],
    ["no loop", "const temperatures = [1, 2, 3, 4, 5, 6, 7, 8];\nconsole.log(temperatures.length);", "Right now, it doesn't have a loop."],
    ["no array", "let warm = 0;\nfor (let i = 0; i < 8; i++) warm++;\nconsole.log(warm);", "Right now, it doesn't have an array."],
    ["a loop that ignores the array", "const t = [1];\nlet warm = 0;\nfor (let i = 0; i < 8; i++) warm++;\nconsole.log(warm);", "Right now, it prints the same thing even when the array is empty."],
    ["a loop that changes something else", `const temperatures = [18];\nlet warm = 0;\n${loop}\nconsole.log(8);`, "Right now, it prints the same thing even when the array is empty."],
    ["a start of 8 and a loop that does nothing", `const temperatures = [1];\nlet warm = 8;\n${loop}\nconsole.log(warm);`, "Right now, it prints the same thing even when the array is empty."],
    ["the array's length beside a loop", "const t = [1, 2, 3, 4, 5, 6, 7, 8];\nfor (const x of t) {}\nconsole.log(t.length);", "Right now, it prints the same thing without the loop."],
    ["the answer inside the loop", "const t = [1, 2];\nlet warm = 0;\nfor (const x of t) warm = 8;\nconsole.log(warm);", "Right now, the loop doesn't use the values in the array to get the result."],
  ])("rejects %s", (_, source, reason) => expect(verdict(source)).toEqual([true, `${must} ${reason}`]));

  it("says what it printed instead", () => {
    expect(verdict(item.code)).toEqual(["It prints 2, but it should print 8.", true]);
  });
});

describe("progress", () => {
  const lesson = lessons.D2!;
  const memory = (topics: Record<string, TopicRecord> = {}) => ({ topics, load: () => topics, save: (id: string, topic: TopicRecord) => void (topics[id] = topic) });

  it("completes a topic when every test problem was solved, in any version", async () => {
    const store = memory();
    const progress = await LessonProgress.open(store);
    expect([progress.status("D2"), progress.suggested()?.id]).toEqual(["not started", "E1"]);
    runExplained(progress);
    expect([progress.status("D2"), progress.isDone(lesson, "explain"), progress.isDone(lesson, "use")]).toEqual(["in progress", true, false]);
    lesson.test.forEach((versions, i) => progress.record(lesson, versions[i % 2]!, true));
    expect([progress.status("D2"), progress.isDone(lesson, "use"), progress.suggested("2")?.id]).toEqual(["completed", false, "D1"]);
    expect((await LessonProgress.open(memory(store.topics))).status("D2")).toBe("completed");
  });

  it("gives another version after a mistake, and keeps what was right", async () => {
    const progress = await LessonProgress.open(memory());
    const [first] = progress.test(lesson);
    progress.record(lesson, first!, false);
    progress.nextVersion(lesson, 0);
    const [second] = progress.test(lesson);
    expect(second).not.toBe(first);
    progress.record(lesson, second!, true);
    progress.record(lesson, second!, false);
    progress.nextVersion(lesson, 0);
    expect(progress.test(lesson)[0]).toBe(second);
  });

  it("counts how much is covered", async () => {
    const progress = await LessonProgress.open(memory());
    const parts = explainIds(lesson).length + lesson.examples.length + lesson.use.length + lesson.test.length;
    expect([progress.percent("D2"), progress.percent("D1"), progress.bookPercent("2")]).toEqual([0, 0, 0]);
    runExplained(progress);
    progress.record(lesson, lesson.use[0]!, true);
    progress.record(lesson, lesson.use[1]!, false);
    expect(progress.percent("D2")).toBe(Math.floor((100 * (explainIds(lesson).length + 1)) / parts));
    for (const task of [...lesson.use, ...lesson.test.map(([first]) => first!)]) progress.record(lesson, task, true);
    for (const { id } of lesson.examples) progress.record(lesson, { id: `${id}-change` }, true);
    expect([progress.percent("D2"), progress.bookPercent("2")]).toEqual([100, 20]);
  });

  it("knows the next step, in the course, a group and a lesson", async () => {
    const progress = await LessonProgress.open(memory());
    progress.completeMilestone("rock-paper-scissors");
    expect([progress.suggested("2")?.id, progress.suggested("3")?.id, progress.nextStep(lesson)]).toEqual(["D1", "T1", "explain"]);
    runExplained(progress);
    for (const item of lesson.examples) progress.record(lesson, item, true);
    expect([progress.nextStep(lesson), progress.isCleared(lesson, lesson.examples[0]!)]).toEqual(["examples", false]);
    for (const { id } of lesson.examples) progress.record(lesson, { id: `${id}-change` }, true);
    expect([progress.nextStep(lesson), progress.isCleared(lesson, lesson.examples[0]!)]).toEqual(["use", true]);
    for (const [first] of lesson.test) progress.record(lesson, first!, true);
    expect([progress.suggested("2")?.id, progress.nextStep(lesson)]).toEqual(["D1", undefined]);
  });

  it("keeps the learner's own programs, which don't count as progress", async () => {
    const store = memory();
    const progress = await LessonProgress.open(store);
    progress.saveCode(lesson, "total", "let total = 1;");
    expect([progress.status("D2"), (await LessonProgress.open(store)).code(lesson, "total")]).toEqual(["not started", "let total = 1;"]);
    progress.saveCode(lesson, "total", undefined);
    expect(progress.code(lesson, "total")).toBeUndefined();
  });

});

describe("unreleased lessons", () => {
  it("shows new versions of released lessons only in a preview, with the same programs first", () => {
    for (const [id, lesson] of Object.entries(revisions)) {
      expect(before[id]).toBeDefined();
      expect(before[id]).not.toBe(lesson);
      expect(lessons[id]).toBe(lesson); // showDrafts has put it there
      const programs = ({ explain }: typeof lesson) => explain.flatMap((block) => (block.kind === "code" ? [block.code] : []));
      const old = programs(before[id]!);
      expect(programs(lesson).slice(0, old.length)).toEqual(old);
    }
  });

  const visit = (search: string, saved: Record<string, string>) => {
    vi.stubGlobal("location", { search });
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => (saved[key] = value), removeItem: (key: string) => delete saved[key] });
    return openPreview();
  };
  afterEach(() => {
    visit("?preview=off", {}); // or later tests would run in a preview
    vi.unstubAllGlobals();
  });

  it("stay out of what visitors get", () => {
    const ids = [...Object.keys(drafts.lessons), ...Object.keys(drafts.projects)];
    for (const id of ids) expect([...released.lessons, ...released.projects, ...released.ready]).not.toContain(id);
    expect(released.ready).toEqual(released.projects);
    for (const id of ids) expect(lessons[id] ?? projects[id], id).toBeDefined(); // showDrafts has added them
  });

  it("show after ?preview=on, until ?preview=off", () => {
    const saved = {};
    expect([visit("", saved), visit("?preview=on", saved), visit("", saved), visit("?preview=off", saved), visit("", saved)]).toEqual([false, true, true, false, false]);
  });

});

describe("the course", () => {
  it("is one book with six chapters in a preview, while visitors keep the four books and the old names", () => {
    expect(course).toEqual(programming101.chapters);
    expect(course.map(({ label, title, milestone }) => `${label} ${title}: ${milestone.id}`)).toEqual([
      "Chapter 1 First steps: rock-paper-scissors", "Chapter 2 Strings and arrays: guess-the-word", "Chapter 3 Types and functions: guess-the-number",
      "Chapter 4 Interfaces and objects: battleship", "Chapter 5 Reading and debugging: broken-game", "Chapter 6 Two larger games: snake",
    ]);
    expect([...topicsOf(course[2]!), course[2]!.milestone].map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `1.3.${n}`));
    const ids = course.flatMap((chapter) => [...topicsOf(chapter), chapter.milestone]).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.values(stepNames)).toEqual(["Spec", "Test cases", "Development", "Verify"]);
    expect([visitors.course.length, visitors.course[1]!.chapters[0]!.topics[1]!.title, ...Object.values(visitors.steps)]).toEqual([4, "Lists", "Explain", "Examples", "Use it", "Final test"]);
  });

  it("never locks anything, and suggests lessons in every book from the start", async () => {
    const progress = await LessonProgress.open({ load: () => ({}), save() {} });
    expect(progress.suggested()?.id).toBe("E1");
    expect(progress.suggested("2")).toBeDefined();
  });

  it("numbers books, chapters and lessons like versions, and the milestone last", () => {
    const { course } = visitors;
    expect(course.map(({ number }) => number)).toEqual(["1.0", "2.0", "3.0", "4.0"]);
    expect(course[2]!.chapters.map(({ number }) => number)).toEqual(["3.1", "3.2"]);
    expect(course.map(({ id, chapters, milestone }) => [id, chapters.length, milestone.number])).toEqual([["1", 1, "1.2.1"], ["2", 1, "2.2.1"], ["3", 2, "3.3.1"], ["4", 1, "4.2.1"]]);
    expect(topicsOf(course[2]!).map(({ id, number }) => `${id} ${number}`)).toEqual(expect.arrayContaining(["T2 3.1.2", "F1 3.2.1", "F6 3.2.6"]));
  });
});

describe("operators from other languages", () => {
  it("explains `not` in front of parentheses, which only fails while running", () => {
    expect(explainError(run("if (not (1 > 2)) {\n}").error?.message ?? "not is not defined")).toContain("use `!`");
  });

  const error = (source: string) => {
    const result = prepare(source);
    return "error" in result ? `${result.error.line}: ${result.error.message}` : undefined;
  };

  it("are errors that name the right sign, and the program doesn't run", () => {
    expect(error("const a = 3;\nif (a > 0 and a < 5) {\n}")).toMatch(/^2: .*use `&&`, like C, C\+\+/);
    expect(error("const a = 3;\nconst b = a === 1 or a === 3;")).toMatch(/^2: .*use `\|\|`/);
    expect(error("const b = not true;")).toMatch(/^1: .*use `!`/);
    expect(error("const a = 3;\nconst b = a > 0 & a < 5;")).toMatch(/^2: .*use `&&`.*A single `&`/);
    expect(error("if (true | false) {\n}")).toMatch(/^1: .*use `\|\|`/);
  });

  it("leaves everything else alone, and changes nothing for visitors yet", () => {
    for (const source of ["const and = 1;\nconst or = and;", 'console.log("this and that | or & not");', "const a: string | null = null;", "const a = 1 == 1;"]) expect(error(source)).toBeUndefined();
    expect(error('const a = "this and that" "x";')).not.toContain("&&");
    expect(visitors.single).not.toHaveProperty("error");
  });
});

describe("people on one device", () => {
  const lesson = lessons.D2!;
  const status = async (device: Device) => (await LessonProgress.open(device.progress())).status("D2");

  it("works without a name, and hands that progress to the first person if they want it", async () => {
    const records = memoryRecords();
    const device = await Device.open(records);
    expect([device.person, device.people]).toEqual([undefined, []]);
    runExplained(await LessonProgress.open(device.progress()));
    const ana = await device.add("  Ana ", { keep: true });
    expect([device.person, await status(device)]).toEqual([{ id: ana.id, name: "Ana" }, "in progress"]);
    device.choose(NOBODY);
    expect(await status(device)).toBe("not started");
    expect((await Device.open(records)).people).toEqual([ana]);
  });

  it("keeps people apart, also with the same name, and deletes only the one asked for", async () => {
    const device = await Device.open(memoryRecords());
    const first = await device.add("Sam");
    const progress = await LessonProgress.open(device.progress());
    for (const [problem] of lesson.test) progress.record(lesson, problem!, true);
    const second = await device.add("Sam");
    expect(await status(device)).toBe("not started");
    runExplained(await LessonProgress.open(device.progress()));
    await device.rename(second.id, "Sam B");
    await device.remove(second.id);
    expect([device.person, device.people]).toEqual([undefined, [first]]);
    device.choose(first.id);
    expect(await status(device)).toBe("completed");
    await expect(device.add("  ")).rejects.toThrow("needs a name");
  });
});

describe("explaining a program", () => {
  const code = lessons.D2!.examples.find(({ id }) => id === "counting")!.code;
  const about = (part: string, offset = 0) => explainAt(code, code.indexOf(part) + offset);

  it("knows the language, and what a sign means where it stands", () => {
    expect(about("for (")!.title).toBe("for...of");
    expect(about("> 17")!.title).toBe(">");
    expect(about(".log", 1)!.title).toBe("console.log");
    expect(about("[18")!.title).toBe("[ ] creates an array");
    expect(explainAt("a[0];", 1)!.title).toBe("[ ] gets a value by position");
    expect(explainAt("for (let i = 0; i < 3; i++) {}", 14)!.topic).toBe("Q4");
    expect(about("\n\nfor")).toBeUndefined();
  });

  it("says where the program's own names come from, without giving away the result", () => {
    expect(about("warm")!.what).toBe("`warm` is a name that the programmer chose for a variable. It's created on line 2 and starts as `0`. It changes on line 6.");
    expect(about("temperature >")!.what).toContain("it's the next value of `temperatures`");
    expect(explainAt("const q = [1];\nq.push(2);\nq[0] = 3;", 6)!.what).toContain("It changes on line 2 and 3.");
  });

  it.each(Object.values(lessons))("has an explanation for everything in lesson $id", (lesson) => {
    const all = [
      ...lesson.explain.flatMap((block) => (block.kind === "code" ? [block.code] : [])),
      ...[...lesson.examples, ...lesson.use, ...lesson.test.flat(), ...lesson.more.examples, ...lesson.more.practice]
        .flatMap((item) => (item.kind === "choice" ? [] : item.kind === "write" ? [item.code, item.solution] : [item.code])),
    ];
    const explained = lesson.explain.flatMap((block) => (block.kind === "code" ? [block.code] : []));
    for (const source of all) {
      for (const { 0: token, index } of source.matchAll(/\w+|[^\s\w]/g)) expect(explainAt(source, index, explained), `${token} in ${source}`).toBeDefined();
    }
  });

  it("lists what is in a program", () => {
    expect(explainAll(code).map(({ title }) => title)).toEqual(expect.arrayContaining(["const", "temperatures", "for...of", "if", "warm"]));
  });

  it("explains a function's name and its inputs", () => {
    const code = "function add(a, b) {\n  return a + b;\n}\nadd(1, 2);";
    expect(explainAt(code, code.indexOf("add"))!.what).toContain("for a function. It's created on line 1");
    expect(explainAt(code, code.indexOf("a + b"))!.what).toContain("an input of the function `add`");
    expect([explainAt(code, 12)!.title, explainAt(code, code.indexOf("(1"))!.title]).toEqual(["( ) names the inputs", "( ) uses a function"]);
  });

  it("still works while the code has mistakes", () => {
    expect(explainAt("const a = [1, 2;\nfor (", 0)!.title).toBe("const");
    expect(explainAll("")).toEqual([]);
  });
});

describe("shortcuts in the first lessons", () => {
  it("leave nothing for Windows on a Mac", () => {
    const all = keys(JSON.stringify([lessons.E1, lessons.E2]), true);
    expect(all).toContain("Cmd+Z");
    expect(all.match(/Ctrl(?!\+Space)/g)).toBeNull();
  });
});
