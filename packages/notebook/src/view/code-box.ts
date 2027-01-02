import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { forEachDiagnostic, setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { BookOpen, CircleQuestionMark, X } from "lucide";
import { breakpointLines, breakpointMargin, breakpoints, button, createPopup, currentLine, element, nameTools, setCurrentLine, type Spot } from "@lasse-engine/studio/src/parts";
import { compile, explainTypeError, placeOfName, redLine, type TypeProblem } from "@lasse-engine/studio/src/tools";
import type { Explained, Words } from "../words";
import { inline } from "./markdown";
import "./code-box.css";

/** A program above, or code that comes with a game and isn't shown. */
export type ProgramAbove = Pick<CodeBox, "code"> & Partial<Pick<CodeBox, "select">>;

export interface CodeBoxOptions {
  code: string;
  /** Says what the code is, for screen readers. */
  label: string;
  /** Only for reading. "Explain this" works there too. */
  readOnly?: boolean;
  /** Someone tried to change it while it is only for reading. */
  onRefused?(): void;
  /** The programs above whose variables this one can use, in order. */
  above?(): ProgramAbove[];
  words?: Words;
  /** Looks for what keeps the code from running, for a red line. `plain` means that the text needs nothing added. */
  read?(code: string): { error: string; line?: number; plain?: boolean } | object;
  /** The files that this one belongs to, so that names can be followed into them. Without it, it is on its own. */
  project?: { readonly path: string; files(): { path: string; source: string }[]; goTo(path: string, line: number, column: number): void };
  /** Leaves out the buttons under the code, for a page that has its own. */
  bare?: boolean;
  /** Finds type errors, which are underlined too. Undefined when the code can't be read. */
  types?(code: string): Promise<TypeProblem[] | undefined>;
  /** The code was edited. */
  onChange?(code: string): void;
  /** Someone pressed Ctrl+Enter. */
  onRun?(): void;
  /** Someone pressed Shift+Enter, to run it and go on to the next one. */
  onRunNext?(): void;
  /** What the button on a card says that opens a topic. Default "Open the lesson". */
  topicLabel?: string;
  /** Whether `onTopic` can open this topic. Decides if a card has "Open the lesson". */
  hasLesson?(topicId: string): boolean;
  onTopic?(topicId: string): void;
}

export interface CodeBox {
  readonly node: HTMLElement;
  /** The code as it is now. Setting it can be undone with Ctrl+Z. */
  code: string;
  /** What it is called for screen readers. */
  label: string;
  /** Only for reading, for now. */
  readOnly: boolean;
  /** Shows the margin where breakpoints are set. They are kept while it is hidden. */
  debugging: boolean;
  /** The lines with a breakpoint, from top to bottom. */
  readonly breakpoints: number[];
  /** Marks the line that runs next, or none. */
  showCurrent(line?: number): void;
  /** Underlines a line, such as the one a program stopped at. The next edit removes it. */
  showProblem(problem?: { line?: number; message: string }): void;
  /** Underlines type errors, next to what is underlined already. The next edit removes them. */
  showTypes(problems: TypeProblem[]): void;
  /** Explains what the cursor is on. */
  explain(): void;
  /** Lists everything used in the program. */
  guide(): void;
  focus(): void;
  /** Changes pieces of the code, and leaves the cursor and the rest as they are. */
  change(changes: { from: number; to: number; insert: string }[]): void;
  /** Selects a piece of the code and shows it. */
  select(from: number, to: number): void;
  destroy(): void;
}

/** How long after the last key press mistakes are looked for. */
const PAUSE_MS = 600;

/** Tells the underlines of type errors from the others. */
const TYPE_ERROR = "jq-type-error";

/**
 * The studio's editor for one short program: colours, line numbers, brackets that close themselves, a red underline
 * where the code can't be read, and explanations of every word and sign (right-click, F1 or the buttons).
 */
export function mountCodeBox(parent: HTMLElement, options: CodeBoxOptions): CodeBox {
  let { label } = options;
  let { readOnly = false } = options;
  const { words, read = (code: string) => compile(code) } = options;
  const above = () => options.above?.() ?? [];
  const explain = (code: string, at: number) => words?.at(code, at, above().map((box) => box.code));
  const popup = createPopup(() => view.focus());
  const holder = element("div", "jq-box-code");
  const tools = element("div", "jq-box-tools",
    button({ icon: CircleQuestionMark, label: "What's this?", hint: "Explain the word at your cursor (F1, or right-click a word)", onClick: explainCursor }),
    button({ icon: BookOpen, label: "Guide", hint: "Everything in this program, explained", onClick: showGuide }));
  const node = element("div", "jq-box wa-dark", holder, ...(options.bare || !words ? [] : [tools]), popup.node);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const showProblem = (problem?: { line?: number; message: string }) => {
    const { doc } = view.state;
    let line = doc.line(Math.min(problem?.line ?? 1, doc.lines));
    while (!line.text.trim() && line.number > 1) line = doc.line(line.number - 1);
    view.dispatch(setDiagnostics(view.state, problem
      ? [{ from: line.from + line.text.search(/\S|$/), to: line.to, severity: "error", message: problem.message }]
      : []));
  };
  const showTypes = (problems: TypeProblem[]) => {
    const shown: Diagnostic[] = [];
    forEachDiagnostic(view.state, (item, from, to) => item.markClass !== TYPE_ERROR && shown.push({ ...item, from, to }));
    view.dispatch(setDiagnostics(view.state, [...shown, ...problems.map((problem): Diagnostic => ({
      from: problem.from, to: problem.to, severity: "error", markClass: TYPE_ERROR,
      message: (explainTypeError(problem) ?? problem.message).replaceAll("`", ""),
    }))]));
  };
  /** The program for which a run has shown what went wrong. Until it is changed, a check that finds nothing leaves that there. */
  let failed: string | undefined;
  const check = () => {
    const code = view.state.doc.toString();
    const result = read(code) as { error?: string; line?: number; plain?: boolean };
    if (result.error !== undefined || failed !== code) showProblem(result.error !== undefined
      ? { ...(result.line && { line: result.line }), message: result.plain ? result.error.replaceAll("`", "") : redLine(result.error) }
      : undefined);
    // It may take a while. By then, the code or the page can be different. Without the checker, Run says what is wrong.
    if (result.error === undefined) options.types?.(code).then((found) => {
      if (found && node.isConnected && view.state.doc.toString() === code) showTypes(found);
    }, () => {});
  };

  const writing = new Compartment(), margin = new Compartment();
  let debugging = false;
  const writable = () => readOnly
    ? EditorState.readOnly.of(true)
    : [
        keymap.of([indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          clearTimeout(timer);
          timer = setTimeout(check, PAUSE_MS);
          options.onChange?.(update.state.doc.toString());
        }),
      ];
  const refuse = () => {
    if (readOnly) options.onRefused?.();
    return false; // the editor itself changes nothing
  };

  const ownPath = () => options.project?.path ?? "program.ts";
  const view: EditorView = new EditorView({
    parent: holder,
    state: EditorState.create({
      doc: options.code,
      extensions: [
        Prec.highest(keymap.of([
          { key: "F1", run: () => (explainCursor(), words !== undefined) },
          { key: "Mod-Enter", run: () => (options.onRun?.(), options.onRun !== undefined) },
          { key: "Shift-Enter", run: () => (options.onRunNext?.(), options.onRunNext !== undefined) },
        ])),
        nameTools({
          get path() { return ownPath(); },
          files() {
            const here = { path: ownPath(), source: view.state.doc.toString() };
            return [here, ...(options.project?.files() ?? []).filter(({ path }) => path !== here.path)];
          },
          goTo({ path, from, to }) {
            if (path === ownPath()) return select(from, to);
            const before = options.project!.files().find((file) => file.path === path)!.source.slice(0, from).split("\n");
            options.project!.goTo(path, before.length, before.at(-1)!.length + 1);
          },
          describe: (name) => words?.describe?.(name),
          above: () => above().map((box) => `${box.code}\n`).join(""),
          goAbove(name) {
            for (const box of above().reverse()) {
              const place = placeOfName(box.code, name);
              if (place) return box.select && (() => box.select!(place.from, place.to));
            }
            return undefined;
          },
        }),
        writing.of(writable()),
        breakpoints, currentLine, margin.of([]),
        basicSetup,
        javascript({ typescript: true }),
        oneDark,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of(() => ({ "aria-label": label })),
        EditorView.domEventHandlers({
          beforeinput: refuse, paste: refuse, cut: refuse,
          contextmenu(event) {
            const { main } = view.state.selection;
            const near = view.posAtCoords({ x: event.clientX, y: event.clientY });
            if (near === null) return false;
            // The nearest gap between two characters may be on either side of the one that was clicked.
            const gap = view.coordsAtPos(near, 1);
            const at = gap && event.clientX < gap.left && near > 0 ? near - 1 : near;
            // On selected text, the browser's own menu opens, for copying and pasting.
            if (main.from <= at && at < main.to) return false;
            const found = explain(view.state.doc.toString(), at);
            if (!found) return false;
            show(found);
            return true;
          },
        }),
      ],
    }),
  });

  function select(from: number, to: number): void {
    view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
    view.focus();
  }

  function spot(at: number): Spot {
    const box = holder.getBoundingClientRect();
    const place = view.coordsAtPos(at);
    return place && place.bottom > 0 && place.top < innerHeight ? place : { left: box.left + 40, top: box.top, bottom: box.top };
  }

  function explainCursor(): void {
    if (!words) return;
    const { head } = view.state.selection.main;
    const code = view.state.doc.toString();
    const found = explain(code, head) ?? (head > 0 ? explain(code, head - 1) : undefined);
    if (found) return show(found);
    popup.node.setAttribute("aria-label", "Nothing to explain here");
    popup.node.replaceChildren(header("What's this?"),
      element("p", "", ...inline("Click a word or symbol in the code first, then press this button or F1. You can also just right-click it.")));
    popup.showAt(spot(head));
  }

  function header(title: string): HTMLElement {
    return element("header", "", element("h2", "", title), button({ icon: X, label: "Close", hint: "Close (Esc)", iconOnly: true, onClick: popup.dismiss }));
  }

  function show({ title, what, example, topic, from }: Explained, back = false): void {
    const actions: HTMLElement[] = [];
    if (topic && options.onTopic && options.hasLesson?.(topic)) {
      actions.push(button({ icon: BookOpen, label: options.topicLabel ?? "Open the lesson", variant: "brand", onClick: () => { popup.close(); options.onTopic!(topic); } }));
    }
    if (back) actions.push(button({ icon: BookOpen, label: "Back to the list", onClick: showGuide }));
    popup.node.setAttribute("aria-label", `About ${title}`);
    popup.node.replaceChildren(
      header(title),
      element("p", "", ...inline(what)),
      ...(example ? [element("h3", "", "For example"), element("pre", "", example)] : []),
      ...(actions.length > 0 ? [element("div", "jq-actions", ...actions)] : []),
    );
    popup.showAt(spot(from));
  }

  function showGuide(): void {
    const list = element("ul", "jq-box-list");
    for (const item of words?.all(view.state.doc.toString(), above().map((box) => box.code)) ?? []) {
      const link = element("button", "jq-link", item.title);
      link.type = "button";
      link.addEventListener("click", () => show(item, true));
      list.append(element("li", "", link));
    }
    popup.node.setAttribute("aria-label", "Everything in this program");
    popup.node.replaceChildren(header("In this program"), list.childElementCount > 0 ? list : element("p", "", "There's no code here yet."));
    popup.showAt((options.bare ? holder : tools).getBoundingClientRect());
  }

  parent.append(node);
  if (!readOnly) check(); // a program can start out broken, for someone to repair
  return {
    node,
    get code() {
      return view.state.doc.toString();
    },
    set code(text: string) {
      // Only the part that is different, so that the cursor and the place on the screen stay.
      const now = view.state.doc.toString(), least = Math.min(now.length, text.length);
      let from = 0, end = 0;
      while (from < least && now[from] === text[from]) from++;
      while (end < least - from && now[now.length - 1 - end] === text[text.length - 1 - end]) end++;
      view.dispatch({ changes: { from, to: now.length - end, insert: text.slice(from, text.length - end) } });
    },
    get label() { return label; },
    set label(text: string) {
      label = text;
      view.dispatch({});
    },
    get readOnly() { return readOnly; },
    set readOnly(now: boolean) {
      if (now === readOnly) return;
      readOnly = now;
      clearTimeout(timer);
      view.dispatch({ effects: writing.reconfigure(writable()) });
    },
    get debugging() { return debugging; },
    set debugging(now: boolean) {
      if (now !== debugging) view.dispatch({ effects: margin.reconfigure((debugging = now) ? breakpointMargin : []) });
    },
    get breakpoints() { return breakpointLines(view); },
    showCurrent(line) {
      const at = line === undefined ? undefined : view.state.doc.line(Math.min(line, view.state.doc.lines)).from;
      view.dispatch({ effects: [setCurrentLine.of(at), ...(at === undefined ? [] : [EditorView.scrollIntoView(at)])] });
    },
    showProblem(problem) {
      failed = problem && view.state.doc.toString();
      showProblem(problem);
    },
    showTypes,
    explain: explainCursor,
    guide: showGuide,
    focus: () => view.focus(),
    change: (changes) => view.dispatch({ changes }),
    select,
    destroy() {
      clearTimeout(timer);
      popup.destroy();
      view.destroy();
      node.remove();
    },
  };
}
