// One program of a notebook with its buttons, what it printed, and its test. Or a test for a file of the project.
import { button, element, icon } from "@lasse-engine/studio/src/parts";
import { explainError, type TypeProblem } from "@lasse-engine/studio/src/tools";
import { Bug, Circle, CircleCheck, CircleX, Play, RotateCcw, Square } from "lucide";
import { read } from "../read";
import { runFileTest, type TestFiles } from "../project";
import { debugProgram, runProgram, runTest, type CaseResult, type Runner } from "../run";
import type { Problem } from "../script";
import type { Item, Session } from "../session";
import type { OpenScene } from "../scenes";
import type { Words } from "../words";
import { mountCodeBox, type CodeBox, type CodeBoxOptions, type ProgramAbove } from "./code-box";
import { createDebugger } from "./debugger";
import { inline } from "./markdown";
import { createScenes } from "./scene-list";

interface CellOptions {
  session: Session;
  runner: Runner;
  words?: Words;
  /** How a card with an explanation opens the page to read more. */
  topics: Pick<CodeBoxOptions, "hasLesson" | "onTopic" | "topicLabel">;
  types: boolean;
  bits: boolean;
  files?: TestFiles;
  scenes?: OpenScene;
  findTypes(code: string): Promise<TypeProblem[] | undefined>;
  above(): ProgramAbove[];
  onChange(): void;
  onPass(): void;
  /** Whether the debugger is open, which is remembered. */
  debugger: { open: boolean; onOpen(open: boolean): void };
  /** Go on to the next one. */
  onNext(): void;
}

export interface Cell {
  readonly node: HTMLElement;
  /** Missing for a test of a file. */
  readonly box?: CodeBox;
  run(): Promise<void>;
  stop(): void;
  /** Something it depends on has changed, so its result may be different now. */
  markOld(): void;
  /** Shows the test as it is written, for whoever wants to read it. */
  showTest(source: string): void;
  focus(): void;
  destroy(): void;
}

export function createCell(parent: HTMLElement, item: Item, options: CellOptions): Cell {
  const { session, runner, words } = options;
  const { tested } = item, names = !tested ? [] : "file" in tested ? [tested.file] : tested.finds;
  const code = element("div", "nb-code"), output = element("div", "nb-output"), test = element("div", "nb-test"), shownScenes = element("div", "nb-scenes");
  output.setAttribute("role", "status");
  const old = element("p", "nb-old", "Something has changed since this ran. Run it again to see the new result.");
  old.hidden = true;

  const runButton = button({ icon: Play, label: tested ? "Check" : "Run", hint: tested ? "Run the tests" : "Run (Ctrl+Enter), or run and go on (Shift+Enter)", variant: "brand", onClick: () => void run() });
  const stopButton = button({ icon: Square, label: "Stop", onClick: stop });
  const resetButton = button({ icon: RotateCcw, label: "Reset", hint: "Put the first code back. Ctrl+Z in the code undoes that", onClick: reset });
  const debugButton = button({ icon: Bug, label: "Debug", hint: "Go through the program step by step", onClick: () => void debug() });
  stopButton.hidden = true;
  const tools = element("div", "nb-tools", runButton, stopButton, ...(item.program ? [debugButton] : []), ...(tested ? [element("span", "nb-file", "Tests ", ...names.flatMap((name, i) => [i === 0 ? "" : ", ", element("code", "", name)]))] : [resetButton]));
  const node = element("section", "nb-cell", code, tools, old, output, shownScenes, test);
  node.setAttribute("aria-label", tested ? `Test for ${names.join(", ")}` : "Program");
  parent.append(node);

  const box = item.program && mountCodeBox(code, {
    code: session.codeOf(item), label: "Program", above: options.above, read: (source) => read(source, { bits: options.bits }),
    ...options.topics, ...(words && { words }), ...(options.types && { types: options.findTypes }),
    onChange(source) {
      session.change(item, source);
      resetButton.hidden = !session.isChanged(item);
      steps?.end();
      // A control wrote its value, and the scene shows it already.
      if (!scenes?.writing) markOld();
      options.onChange();
    },
    onRun: () => void run(),
    onRunNext() {
      void run(false);
      options.onNext();
    },
  });
  const scenes = box && options.scenes && createScenes(shownScenes, { box, open: options.scenes, onAgain: () => void run() });
  if (!box) code.remove();
  /** What a debugged program printed, of which the debugger shows what was there at each step. */
  let printed: string[] = [], problemShown: HTMLElement[] = [];
  const steps = box && createDebugger(box, {
    keysIn: node,
    onPrinted(count) {
      const lines = printed.slice(0, count);
      output.replaceChildren(...(lines.length > 0 ? [element("pre", "", lines.join("\n"))] : []), ...(count === undefined ? problemShown : []));
    },
    onClose: () => openDebugger(false),
  });
  if (steps) {
    tools.after(steps.node);
    steps.node.hidden = !(box.debugging = options.debugger.open);
  }
  function openDebugger(open: boolean): void {
    steps!.node.hidden = !open;
    box!.debugging = open;
    if (!open) steps!.end();
    options.debugger.onOpen(open);
  }
  resetButton.hidden = !session.isChanged(item);

  /** Runs that were asked for wait for the one that is going on. */
  let running: { stop: AbortController; done: Promise<void> } | undefined;
  let gone = false;

  /** With `play`, a scene that the program shows gets the keys. */
  const run = (play = true): Promise<void> => start((signal) => runNow(signal, play));

  /** Records the program, and stops at the first breakpoint. */
  function debug(): Promise<void> {
    if (!steps) return Promise.resolve();
    openDebugger(true);
    return start(async (signal) => {
      const source = box!.code;
      const { result, lines } = await debugProgram(runner, source, box!.breakpoints, { above: session.aboveOf(item), signal, bits: options.bits });
      if (gone || box!.code !== source) return;
      printed = result.output;
      problemShown = result.error ? [showProblem(result.error, source)] : [];
      old.hidden = true;
      box!.showProblem();
      if (result.recording) {
        steps.show(result.recording, lines);
        return box!.focus(); // so that the keys work
      }
      output.replaceChildren(...(printed.length > 0 ? [element("pre", "", printed.join("\n"))] : []), ...problemShown);
      if (!result.error) steps.end("The program ended without coming to a breakpoint.");
    });
  }

  function start(work: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (running) return running.done;
    steps?.end();
    const abort = new AbortController();
    const done = work(abort.signal).catch((error: unknown) => {
      output.replaceChildren(showProblem({ message: error instanceof Error ? error.message : String(error) }, ""));
    }).finally(() => {
      running = undefined;
      stopButton.hidden = true;
      runButton.hidden = debugButton.hidden = false;
      node.removeAttribute("aria-busy");
    });
    running = { stop: abort, done };
    runButton.hidden = debugButton.hidden = true;
    stopButton.hidden = false;
    node.setAttribute("aria-busy", "true");
    return done;
  }

  async function runNow(signal: AbortSignal, play: boolean): Promise<void> {
    const source = tested ? "" : box!.code;
    const above = session.aboveOf(item);
    const [result, outcome] = await Promise.all([
      tested ? undefined : runProgram(runner, source, { above, signal, bits: options.bits }),
      tested ? options.files && runFileTest(runner, tested, item.cases, options.files, { signal, types: options.types, bits: options.bits })
        : item.cases.length > 0 ? runTest(runner, source, item.cases, { above, signal, types: options.types, bits: options.bits }) : undefined,
    ]);
    if (gone) return;
    if (tested && !outcome) {
      output.replaceChildren(element("p", "nb-problem", "This test is for ", element("code", "", names.join(", ")), "file" in tested ? ", and that file isn't here yet." : ", and there are no files here."));
      return;
    }
    const inFile = outcome?.problem?.path, problemText = tested && inFile !== undefined ? (await options.files!.open(inFile)) ?? "" : source;
    if (gone) return;
    const isOld = box !== undefined && box.code !== source; // it was edited while it ran
    old.hidden = !isOld;
    const calls = result?.scenes ?? [];
    const problem = result?.error ?? outcome?.problem ?? (calls.length > 0 && !scenes ? { message: "This program shows a scene, and this page can't do that.", ...(calls[0]!.line && { line: calls[0]!.line }) } : undefined);
    output.replaceChildren(
      ...(result && result.output.length > 0 ? [element("pre", "", result.output.join("\n"))] : []),
      ...(problem ? [showProblem(problem, problemText)] : []),
      ...(result && !problem && result.output.length === 0 && calls.length === 0 ? [element("p", "nb-quiet", "It ran, and didn't print anything.")] : []),
    );
    if (!isOld) box?.showProblem(problem?.line ? { line: problem.line, message: (explainError(problem.message, lineOf(source, problem.line)) ?? problem.message).replaceAll("`", "") } : undefined);
    // After a mistake, the scenes from before stay as they are.
    if (!problem && !isOld && !signal.aborted) void scenes?.show(calls, source, play).then((mistake) => {
      if (!mistake || gone || box!.code !== source) return;
      output.append(showProblem(mistake, ""));
      if (mistake.line) box!.showProblem({ line: mistake.line, message: mistake.message });
    });
    if (!outcome || signal.aborted) return;
    showCases(outcome.cases);
    if (outcome.passed && session.pass(item)) options.onPass();
  }

  function stop(): void {
    running?.stop.abort();
  }

  function reset(): void {
    box!.code = item.program!.code;
    box!.focus();
  }

  function markOld(): void {
    if (output.childElementCount > 0) old.hidden = false;
  }

  // ---- The test ----

  const list = element("ul", "nb-cases");
  const testTitle = element("p", "nb-test-title");
  function showCases(results?: CaseResult[]): void {
    const all: { name: string; result?: CaseResult }[] = results && results.length > 0 ? results.map((result) => ({ name: result.name, result })) : item.cases.map(({ name }) => ({ name }));
    const passed = all.filter(({ result }) => result?.passed).length;
    testTitle.textContent = passed === all.length ? "It does everything it should:" : results && results.length > 0 ? `${passed} of ${all.length} work:` : "What it should do:";
    list.replaceChildren(...all.map(({ name, result }) => {
      const state = !result ? "todo" : result.passed ? "passed" : "failed";
      const line = element("li", `nb-${state}`, icon({ todo: Circle, passed: CircleCheck, failed: CircleX }[state], { todo: "Not tried yet", passed: "Works", failed: "Doesn't work yet" }[state]), element("span", "", ...inline(name)));
      if (result && !result.passed) {
        line.append(element("div", "nb-detail",
          ...(result.given.length > 0 ? [element("p", "", "With ", element("code", "", result.given.join(", ")))] : []),
          element("p", "", ...inline(result.detail ?? ""))));
      }
      return line;
    }));
    list.setAttribute("aria-label", testTitle.textContent);
  }

  return {
    node, ...(box && { box }),
    run: () => run(false), stop, markOld,
    showTest(source) {
      if (item.cases.length === 0) return test.remove();
      showCases();
      test.append(testTitle, list, element("details", "nb-source", element("summary", "", "Show the test"), element("pre", "", source)));
      if (session.hasPassed(item)) testTitle.textContent = "This worked before. It should:";
    },
    focus() {
      node.scrollIntoView({ block: "nearest" });
      if (box) box.focus();
      else runButton.focus();
    },
    destroy() {
      gone = true;
      stop();
      scenes?.destroy();
      box?.destroy();
      node.remove();
    },
  };
}

const lineOf = (source: string, line = 1) => source.split("\n")[line - 1] ?? "";

/** An error in plain words, with JavaScript's own message, because that is what people meet everywhere else. */
function showProblem({ message, line, path }: Problem, source: string): HTMLElement {
  const plain = explainError(message, lineOf(source, line));
  return element("div", "nb-problem",
    element("p", "", ...(line ? [element("strong", "", path === undefined ? `Line ${line}: ` : `${path}, line ${line}: `)] : []), ...inline(plain ?? message)),
    ...(plain ? [element("p", "nb-quiet", "JavaScript says: ", element("code", "", message))] : []));
}
