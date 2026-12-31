import type { Block, ChoiceTask, GlossaryEntry, Lesson, PredictTask, Project, ProjectStep, Task, TypeCheck, WriteTask } from "@lasse-engine/lessons";
import { element } from "@lasse-engine/studio/src/parts";
import { mountCodeBox, type CodeBox, type ProgramAbove } from "./code-box";
import { changeId, explainIds, type LessonProgress } from "./progress";
import { explainError, explainTypeError, type TypeProblem } from "@lasse-engine/studio/src/tools";
import { gameAbove } from "./tables";
import { rich } from "./rich";
import type { ProgramResult } from "./program";
import { checkChange, checkChoice, checkPrediction, checkProgram, checkTypes, runProgram, type TaskResult } from "./run";

/** One piece of a notebook: a text, or a program with what it prints. The toolbar works on the selected one. */
export interface Cell {
  node: HTMLElement;
  /** What Run does. Gives true when the learner can go on to the next cell. */
  run?(signal: AbortSignal): Promise<boolean>;
  /** Goes back to the original program and clears what it printed. */
  reset?(): void;
  /** Shows the next hint. Missing when there are none. */
  hint?(): void;
  box?: CodeBox;
  focus?(): void;
}

/** What the cells need from the notebook around them. */
export interface CellHost {
  lesson: Pick<Lesson, "id" | "explain" | "typed">;
  progress: LessonProgress;
  /** Where hidden frames go while code runs. */
  frames: HTMLElement;
  add(parent: HTMLElement, cell: Cell): Cell;
  /** The number of the next run, as in `[3]:`. */
  count(): number;
  run(cell: Cell): void;
  /** Code was edited but not saved yet. */
  edited(id: string, code: string | undefined): void;
  /** Something was answered. */
  answered(): void;
  titleOf(topicId: string): string;
  hasLesson(topicId: string): boolean;
  openTopic(topicId: string): void;
}

function frame(kind: "text" | "code") {
  const prompt = element("div", "jq-prompt");
  const body = element("div", "jq-cell-body");
  const node = element("div", `jq-cell jq-cell-${kind}`, prompt, body);
  return { node, prompt, body };
}

export function addText(host: CellHost, parent: HTMLElement, ...content: (string | Node)[]): void {
  const { node, body } = frame("text");
  for (const item of content) body.append(...(typeof item === "string" ? paragraphs(item) : [item]));
  host.add(parent, { node });
}

/** An empty line starts a new paragraph. One whose lines start with "- " is a list. */
const paragraphs = (text: string) => text.split("\n\n").map((part) => (part.startsWith("- ")
  ? element("ul", "", ...part.slice(2).split("\n- ").map((line) => element("li", "", ...rich(line))))
  : element("p", "", ...rich(part))));

/** The explanation: texts, lists drawn as boxes, and programs to run and change. */
export function addBlocks(host: CellHost, parent: HTMLElement, blocks: Block[], game?: Project): void {
  let texts: (string | Node)[] = [];
  const flush = () => {
    if (texts.length > 0) addText(host, parent, ...texts);
    texts = [];
  };
  const ids = explainIds(host.lesson);
  const boxes: ProgramAbove[] = gameAbove(game?.sample ?? {}).map((code) => ({ code }));
  blocks.forEach((block) => {
    if (block.kind !== "code") return void texts.push(block.kind === "text" ? block.text : drawList(block.name, block.items));
    flush();
    const { code, then = [] } = block;
    const after = element("div");
    const id = ids.shift()!;
    const ran = host.progress.hasPassed(host.lesson, { id });
    const above = [...boxes];
    const { box } = addProgram(host, parent, {
      id, code, label: "Example program", cleared: ran, above: () => [...above], ...(game && { names: game.names }),
      onRan(node) {
        if (after.childElementCount === 0) addBlocks(host, after, then);
        clear(node);
        host.progress.record(host.lesson, { id }, true);
        host.answered();
      },
    });
    boxes.push(box!);
    parent.append(after);
    if (ran) addBlocks(host, after, then); // nothing the learner has seen disappears
  });
  flush();
}

function drawList(name: string, items: unknown[]): HTMLElement {
  return element("div", "jq-drawn-list", element("code", "", name), ...items.map((item, i) =>
    element("span", "", element("b", "", JSON.stringify(item)), element("small", "", String(i)))));
}

interface ProgramOptions {
  id: string;
  code: string;
  label: string;
  hints?: string[];
  /** The programs above whose variables it can use. */
  above?(): ProgramAbove[];
  names?: Record<string, GlossaryEntry>;
  /** What its types must do, in a lesson with `typed`. */
  types?: TypeCheck[];
  /** Checks the program after it has run. */
  check?(code: string, signal: AbortSignal): Promise<TaskResult>;
  /** It has run without an error. */
  onRan?(node: HTMLElement): void;
  /** Shown once it has passed. */
  solution?: string;
  onChecked?(passed: boolean, output: HTMLElement): void;
  /** It worked before. */
  cleared?: boolean;
}

/** A program to run and change. When it belongs to a task, running it also checks it. */
export function addProgram(host: CellHost, parent: HTMLElement, options: ProgramOptions): Cell {
  const { id, code, label, hints = [], check, solution, onChecked, onRan } = options;
  const { node, prompt, body } = frame("code");
  if (options.cleared) clear(node);
  const output = element("div", "jq-out");
  output.setAttribute("role", "status");
  const help = element("div", "jq-hints");
  prompt.textContent = "[ ]:";
  let shown = 0;
  const above = () => options.above?.().map((other) => other.code);
  const { typed } = host.lesson;

  const cell: Cell = {
    node,
    async run(signal) {
      prompt.textContent = "[*]:";
      box.showProblem();
      const source = box.code;
      const checking = typed && checkTypes(source, above(), options.types).catch(() => "failed" as const);
      output.replaceChildren();
      const busy = element("p", "jq-quiet", "Checking the types… The first time, this can take a moment.");
      const later = setTimeout(() => checking && output.append(busy), 400);
      const types = await Promise.race([checking, new Promise<undefined>((resolve) => {
        if (signal.aborted) resolve(undefined);
        else signal.addEventListener("abort", () => resolve(undefined), { once: true });
      })]);
      clearTimeout(later);
      busy.remove();
      if (types && types !== "failed" && types.problems.length > 0) {
        // It doesn't compile, so it doesn't run: the same as with a syntax error.
        output.append(...typeErrors(types.problems));
        if (box.code === source) box.showTypes(types.problems);
        if (check) {
          output.append(mark(false, "Not yet."));
          onChecked?.(false, output);
        }
        prompt.textContent = `[${host.count()}]:`;
        return false;
      }
      const result = await runProgram(host.frames, source, signal, above());
      output.append(...printed(result, source));
      if (result.error && !signal.aborted) box.showProblem(result.error);
      if (types === "failed") {
        if (!signal.aborted) output.append(element("p", "jq-wrong", "We couldn't load the type checker. Check your connection, then run your program again."));
      }
      let passed = !result.error;
      if (passed) onRan?.(node);
      if (check && !signal.aborted) {
        const checked = await check(source, signal);
        if (types === "failed") checked.passed = false;
        else if (types) {
          checked.passed &&= types.checks.every((item) => item.passed);
          checked.checks = [...types.checks, ...(checked.checks ?? [])];
        }
        if (!signal.aborted) {
          passed = checked.passed;
          if (types !== "failed") output.append(verdict(checked, result.error?.message));
          if (passed) clear(node);
          if (passed && solution !== undefined) output.append(solutionOf(solution));
          onChecked?.(passed, output);
        }
      } else if (result.output.length === 0 && !result.error && !signal.aborted) {
        output.append(element("p", "jq-quiet", "Your program ran, but it didn't print anything."));
      }
      prompt.textContent = `[${host.count()}]:`;
      return passed;
    },
    reset() {
      box.code = code;
      box.showProblem();
      host.edited(id, undefined);
      output.replaceChildren();
      prompt.textContent = "[ ]:";
    },
    focus: () => box.focus(),
  };
  if (hints.length > 0) {
    cell.hint = () => {
      if (shown < hints.length) help.append(element("p", "", element("strong", "", `Hint ${shown + 1} of ${hints.length}: `), ...rich(hints[shown++]!)));
      help.lastElementChild!.scrollIntoView({ block: "nearest" });
    };
  }
  const box = mountCodeBox(body, {
    code: host.progress.code(host.lesson, id) ?? code,
    label,
    bare: true,
    ...(options.above && { above: options.above }),
    ...(options.names && { names: options.names }),
    ...(typed && { types: async (text: string) => (await checkTypes(text, above()))?.problems }),
    onChange: (text) => host.edited(id, text === code ? undefined : text),
    onRun: () => host.run(cell),
    hasLesson: host.hasLesson,
    onTopic: host.openTopic,
  });
  cell.box = box;
  body.append(help, output);
  return host.add(parent, cell);
}

/** Adds a task's text and cells. `again` gives another version of a test problem. */
export function addTask(host: CellHost, parent: HTMLElement, task: Task, again?: () => void): void {
  const record = (passed: boolean, output: HTMLElement) => {
    host.progress.record(host.lesson, task, passed);
    host.answered();
    if (passed || !again) return;
    const actions = element("div", "jq-actions");
    for (const id of task.needs ?? []) {
      if (id !== host.lesson.id && host.hasLesson(id)) actions.append(textButton(`Review ${host.titleOf(id)}`, () => host.openTopic(id)));
    }
    if (task.kind !== "write") actions.append(textButton("Try another one", again));
    if (actions.childElementCount > 0) output.append(actions);
  };
  addText(host, parent, task.text);
  if (task.kind === "write") addWrite(host, parent, task, record);
  else if (task.kind === "predict") addPredict(host, parent, task, record, again !== undefined);
  else addChoice(host, parent, task, record);
}

/**
 * One step of a game. `code` is where it starts: the learner's own program from the step before. `onPassed` gets the program that worked.
 */
export function addStep(host: CellHost, parent: HTMLElement, game: Project, step: ProjectStep, code: string, onPassed: (code: string) => void): Cell {
  let tried = code;
  addText(host, parent, step.text);
  return addProgram(host, parent, {
    id: step.id, code, label: `Your code for ${step.title}`, hints: step.hints, solution: step.solution,
    names: game.names,
    ...(step.types && { types: step.types }),
    above: () => gameAbove(step.checks[0]!).map((code) => ({ code })),
    check: (source, signal) => checkProgram(host.frames, step, (tried = source), signal, gameAbove),
    onChecked(passed) {
      host.progress.record(host.lesson, step, passed);
      if (passed) onPassed(tried);
      host.answered();
    },
    cleared: host.progress.hasPassed(host.lesson, step),
  });
}

type OnAnswer = (passed: boolean, output: HTMLElement) => void;

function addWrite(host: CellHost, parent: HTMLElement, task: WriteTask, record: OnAnswer): void {
  addProgram(host, parent, {
    id: task.id, code: task.code, label: `Your code for ${task.title}`, hints: task.hints, solution: task.solution,
    ...(task.types && { types: task.types }),
    check: (code, signal) => checkProgram(host.frames, task, code, signal),
    onChecked: record,
    cleared: host.progress.hasPassed(host.lesson, task),
  });
}

/**
 * The learner says what the program prints before it can be run. A wrong guess gives nothing away: they can guess again,
 * or run the program to see. Only then comes the explanation, and the program can be changed.
 */
function addPredict(host: CellHost, parent: HTMLElement, task: PredictTask, record: OnAnswer, inTest: boolean): void {
  const { node, prompt, body } = frame("code");
  const input = element("textarea", "jq-predict");
  input.rows = Math.max(1, task.output.length);
  input.spellcheck = false;
  input.setAttribute("aria-label", `What does ${task.title} print?`);
  input.placeholder = "Type what you think it prints, then press Run";
  const output = element("div", "jq-out");
  output.setAttribute("role", "status");
  prompt.textContent = "[ ]:";
  const after = element("div");
  let done = false;
  let givesUp = false;

  /** The answer is known now, so the rest may be read. */
  const finish = () => {
    done = true;
    input.readOnly = true;
    output.append(element("p", "", ...rich(task.why)));
    if (inTest || !task.change) return;
    const { change } = task;
    addText(host, after, `**Now change the program.** ${change.text}`);
    addProgram(host, after, {
      id: changeId(task), code: task.code, label: `Program: ${task.title}`, solution: change.solution,
      check: (code, signal) => checkChange(host.frames, change, code, signal),
      cleared: host.progress.hasPassed(host.lesson, { id: changeId(task) }),
      onChecked(passed) {
        host.progress.record(host.lesson, { id: changeId(task) }, passed);
        host.answered();
      },
    });
  };
  const cell: Cell = {
    node,
    async run(signal) {
      const show = givesUp || done;
      givesUp = false;
      if (!show && input.value.trim() === "") {
        output.replaceChildren(element("p", "jq-quiet", "Type what you think it prints first. It's fine to guess wrong."));
        input.focus();
        return false;
      }
      const { passed, written = input.value } = checkPrediction(task, input.value);
      if (!show) {
        const tidied = written !== input.value.trim();
        input.value = written;
        input.rows = written.split("\n").length;
        output.replaceChildren(mark(passed, passed ? "Right." : "Not quite."),
          ...(tidied ? [element("p", "jq-quiet", "We rewrote your answer the way JavaScript prints it.")] : []));
        if (!passed) {
          output.append(element("p", "", "Change your answer and press Run again, or ", textButton("run the program", () => {
            givesUp = true;
            host.run(cell);
          }), " to see what it prints."));
          input.focus();
          return false;
        }
      }
      prompt.textContent = "[*]:";
      const result = await runProgram(host.frames, task.code, signal);
      prompt.textContent = `[${host.count()}]:`;
      if (signal.aborted) return false;
      if (done) return true;
      if (show) output.replaceChildren(element("p", "jq-quiet", "It prints:"));
      output.append(...printed(result, task.code));
      if (passed) clear(node);
      finish();
      record(passed, output);
      return true;
    },
    box: mountCodeBox(body, { code: task.code, label: `Program: ${task.title}`, readOnly: true, bare: true, onRun: () => host.run(cell), hasLesson: host.hasLesson, onTopic: host.openTopic }),
    focus: () => input.focus(),
  };
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    host.run(cell);
  });
  body.append(element("label", "jq-prints", element("span", "", "prints:"), input), output);
  host.add(parent, cell);
  parent.append(after);
  const { lesson, progress } = host;
  if (inTest ? progress.hasPassed(lesson, task) : progress.hasAnswered(lesson, task)) {
    input.value = task.output.join("\n");
    if (progress.hasPassed(lesson, task)) clear(node);
    finish();
  }
}

function addChoice(host: CellHost, parent: HTMLElement, task: ChoiceTask, record: OnAnswer): void {
  const { node, body } = frame("text");
  const output = element("div", "jq-out");
  output.setAttribute("role", "status");
  const lock = () => {
    for (const option of options) option.disabled = true;
  };
  const reveal = () => {
    lock();
    output.append(element("ul", "", ...task.options.map(({ text, why, best }) =>
      element("li", "", ...(best ? [element("strong", "", "Best: ")] : []), ...rich(text), element("div", "jq-quiet", ...rich(why))))));
  };
  const options = task.options.map((option, i) => {
    const item = element("button", "jq-option", ...rich(option.text));
    item.type = "button";
    item.addEventListener("click", () => {
      const { passed } = checkChoice(task, i);
      item.dataset.picked = "";
      output.append(mark(passed, passed ? "Right." : "That's not the best choice."));
      if (passed) {
        reveal();
        clear(node);
      } else { // says why this one isn't best, but not which one is
        lock();
        output.append(element("p", "", ...rich(option.why)));
      }
      record(passed, output);
    });
    return item;
  });
  body.append(...options, output);
  host.add(parent, { node });
  if (!host.progress.hasPassed(host.lesson, task)) return;
  clear(node);
  reveal();
}

/** What a program printed, and why it stopped if it did. */
function printed({ output, error }: ProgramResult, source: string): HTMLElement[] {
  const plain = error && explainError(error.message, source.split("\n")[(error.line ?? 0) - 1]);
  return [
    ...(output.length > 0 ? [element("pre", "", output.join("\n"))] : []),
    ...(error ? [element("pre", "jq-error", `${error.line ? `Line ${error.line}: ` : ""}${error.message.replaceAll("`", "")}`)] : []),
    ...(plain ? [element("p", "", ...rich(plain))] : []),
  ];
}

/** At most three: one mistake often causes several. */
const typeErrors = (problems: TypeProblem[]) => problems.slice(0, 3).flatMap((problem) => {
  const plain = explainTypeError(problem);
  return [
    element("pre", "jq-error", `Type error on line ${problem.line}: ${problem.message}`),
    ...(plain ? [element("p", "", ...rich(plain))] : []),
  ];
});

/** The green edge of something that works. Headings and the game studio use the same sign. */
const clear = (node: HTMLElement) => node.classList.add("jq-cleared");

const mark = (passed: boolean, text: string) => element("p", passed ? "jq-right" : "jq-wrong", `${passed ? "✓" : "✗"} ${text}`);

/** `shown` is the error that the run itself has shown already. */
function verdict({ passed, problem, checks = [] }: TaskResult, shown?: string): HTMLElement {
  const node = element("div", "", mark(passed, passed ? "Right." : "Not yet."));
  if (problem) return node; // the run has shown it already
  const list = element("ul", "jq-checks");
  for (const { name, passed: ok, given, detail } of checks) {
    const row = element("li", ok ? "jq-right" : "jq-wrong", `${ok ? "✓" : "✗"} `, ...rich(name));
    if (detail) row.append(element("div", "", ...rich(`${given.length > 0 ? `With ${given.join(", ")}: ` : ""}${detail === shown ? `${given.length > 0 ? "it" : "It"} stops with this error.` : detail}`)));
    list.append(row);
  }
  node.append(list);
  return node;
}

const solutionOf = (code: string) =>
  element("details", "", element("summary", "", "One way to do it"), element("pre", "", code.trim()));

function textButton(label: string, onClick: () => void): HTMLButtonElement {
  const item = element("button", "jq-link", label);
  item.type = "button";
  item.addEventListener("click", onClick);
  return item;
}
