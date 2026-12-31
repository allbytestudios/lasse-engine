// One program of a notebook with its buttons, what it printed, and its test. Or a test for a file of the project.
import { button, element, icon } from "@lasse-engine/studio/src/parts";
import { explainError, type TypeProblem } from "@lasse-engine/studio/src/tools";
import { Circle, CircleCheck, CircleX, Play, RotateCcw, Square } from "lucide";
import { read } from "../read";
import { runProgram, runTest, type CaseResult, type Runner } from "../run";
import type { Problem } from "../script";
import type { Item, Session } from "../session";
import type { Words } from "../words";
import { mountCodeBox, type CodeBox, type CodeBoxOptions, type ProgramAbove } from "./code-box";
import { inline } from "./markdown";

interface CellOptions {
  session: Session;
  runner: Runner;
  words?: Words;
  /** How a card with an explanation opens the page to read more. */
  topics: Pick<CodeBoxOptions, "hasLesson" | "onTopic" | "topicLabel">;
  types: boolean;
  bits: boolean;
  file?(path: string): string | undefined | Promise<string | undefined>;
  findTypes(code: string): Promise<TypeProblem[] | undefined>;
  above(): ProgramAbove[];
  onChange(): void;
  onPass(): void;
  /** Go on to the next one. */
  onNext(): void;
}

export interface Cell {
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
  const isFile = item.file !== undefined;
  const code = element("div", "nb-code"), output = element("div", "nb-output"), test = element("div", "nb-test");
  output.setAttribute("role", "status");
  const old = element("p", "nb-old", "Something has changed since this ran. Run it again to see the new result.");
  old.hidden = true;

  const runButton = button({ icon: Play, label: isFile ? "Check" : "Run", hint: isFile ? "Run the tests" : "Run (Ctrl+Enter), or run and go on (Shift+Enter)", variant: "brand", onClick: () => void run() });
  const stopButton = button({ icon: Square, label: "Stop", onClick: stop });
  const resetButton = button({ icon: RotateCcw, label: "Reset", hint: "Put the first code back. Ctrl+Z in the code undoes that", onClick: reset });
  stopButton.hidden = true;
  const tools = element("div", "nb-tools", runButton, stopButton, ...(isFile ? [element("span", "nb-file", "Tests ", element("code", "", item.file!))] : [resetButton]));
  const node = element("section", "nb-cell", code, tools, old, output, test);
  node.setAttribute("aria-label", isFile ? `Test for ${item.file}` : "Program");
  parent.append(node);

  const box = item.program && mountCodeBox(code, {
    code: session.codeOf(item), label: "Program", above: options.above, read: (source) => read(source, { bits: options.bits }),
    ...options.topics, ...(words && { words }), ...(options.types && { types: options.findTypes }),
    onChange(source) {
      session.change(item, source);
      resetButton.hidden = !session.isChanged(item);
      markOld();
      options.onChange();
    },
    onRun: () => void run(),
    onRunNext() {
      void run();
      options.onNext();
    },
  });
  if (!box) code.remove();
  resetButton.hidden = !session.isChanged(item);

  /** Runs that were asked for wait for the one that is going on. */
  let running: { stop: AbortController; done: Promise<void> } | undefined;
  let gone = false;

  function run(): Promise<void> {
    if (running) return running.done;
    const abort = new AbortController();
    const done = runNow(abort.signal).catch((error: unknown) => {
      output.replaceChildren(showProblem({ message: error instanceof Error ? error.message : String(error) }, ""));
    }).finally(() => {
      running = undefined;
      stopButton.hidden = true;
      runButton.hidden = false;
      node.removeAttribute("aria-busy");
    });
    running = { stop: abort, done };
    runButton.hidden = true;
    stopButton.hidden = false;
    node.setAttribute("aria-busy", "true");
    return done;
  }

  async function runNow(signal: AbortSignal): Promise<void> {
    const source = isFile ? await options.file?.(item.file!) : box!.code;
    if (source === undefined) {
      output.replaceChildren(element("p", "nb-problem", "This test is for ", element("code", "", item.file!), ", and that file isn't here yet."));
      return;
    }
    const above = session.aboveOf(item);
    const [result, tested] = await Promise.all([
      isFile ? undefined : runProgram(runner, source, { above, signal, bits: options.bits }),
      item.cases.length > 0 ? runTest(runner, source, item.cases, { above, signal, types: options.types, bits: options.bits, isFile }) : undefined,
    ]);
    if (gone) return;
    const isOld = box !== undefined && box.code !== source; // it was edited while it ran
    old.hidden = !isOld;
    const problem = result?.error ?? tested?.problem;
    output.replaceChildren(
      ...(result && result.output.length > 0 ? [element("pre", "", result.output.join("\n"))] : []),
      ...(problem ? [showProblem(problem, source)] : []),
      ...(result && !problem && result.output.length === 0 ? [element("p", "nb-quiet", "It ran, and didn't print anything.")] : []),
    );
    if (!isOld) box?.showProblem(problem?.line ? { line: problem.line, message: (explainError(problem.message, lineOf(source, problem.line)) ?? problem.message).replaceAll("`", "") } : undefined);
    if (!tested || signal.aborted) return;
    showCases(tested.cases);
    if (tested.passed && session.pass(item)) options.onPass();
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
    ...(box && { box }),
    run, stop, markOld,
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
      box?.destroy();
      node.remove();
    },
  };
}

const lineOf = (source: string, line = 1) => source.split("\n")[line - 1] ?? "";

/** An error in plain words, with JavaScript's own message, because that is what people meet everywhere else. */
function showProblem({ message, line }: Problem, source: string): HTMLElement {
  const plain = explainError(message, lineOf(source, line));
  return element("div", "nb-problem",
    element("p", "", ...(line ? [element("strong", "", `Line ${line}: `)] : []), ...inline(plain ?? message)),
    ...(plain ? [element("p", "nb-quiet", "JavaScript says: ", element("code", "", message))] : []));
}
