import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { setDiagnostics } from "@codemirror/lint";
import { EditorState, RangeSet, StateEffect, StateField, type Extension, type TransactionSpec } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { Decoration, EditorView, gutter, GutterMarker, hoverTooltip, keymap, type DecorationSet } from "@codemirror/view";
import type { SourceFile } from "@lasse-engine/games/sources";
import { basicSetup } from "codemirror";
import type { Place } from "./guide/explain";
import { redLine } from "./errors";
import { nameTools } from "./name-tools";

export interface EditorEvents {
  /** The text of the open file changed. */
  onEdit(path: string): void;
  onBreakpoints(): void;
  /** Someone asked what something in the code means. `at` is where it is in the window. */
  onExplain(place: Place, at: { left: number; top: number; bottom: number }): void;
  /** Following a name opened a file. */
  onOpen(): void;
  /** The current value of a variable, while the game is paused in this file. */
  inspect(path: string, name: string): string | undefined;
}

const toggleBreakpoint = StateEffect.define<number>({ map: (at, changes) => changes.mapPos(at) });
const setCurrentLine = StateEffect.define<number | undefined>();

class Dot extends GutterMarker {
  override toDOM() {
    const dot = document.createElement("div");
    dot.className = "jq-breakpoint";
    return dot;
  }
}
const DOT = new Dot();

/** Breakpoints sit at the start of their line and move with it when the text above changes. */
const breakpoints = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, transaction) {
    set = set.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(toggleBreakpoint)) continue;
      let had = false;
      set = set.update({ filter: (from) => from !== effect.value || !(had = true) });
      if (!had) set = set.update({ add: [DOT.range(effect.value)] });
    }
    return set;
  },
});

const currentLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, transaction) {
    set = set.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setCurrentLine)) continue;
      set = effect.value === undefined
        ? Decoration.none
        : Decoration.set([Decoration.line({ class: "jq-current-line" }).range(effect.value)]);
    }
    return set;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const setPassing = StateEffect.define<string[]>();
const PASSING = Decoration.mark({ class: "jq-passed" });

/** Marks the names of functions that pass their tests. */
const passing = StateField.define<{ ids: string[]; marks: DecorationSet }>({
  create: () => ({ ids: [], marks: Decoration.none }),
  update(value, transaction) {
    const ids = transaction.effects.find((effect) => effect.is(setPassing))?.value as string[] | undefined;
    if (!ids && !transaction.docChanged) return value;
    // Found again after every edit, because replacing text would take the marks with it.
    const now = ids ?? value.ids;
    const found = [...transaction.state.doc.toString().matchAll(/^export function (\w+)/gm)];
    const marks = Decoration.set(found.filter(([, id]) => now.includes(id!)).map(({ 0: start, 1: id, index }) => {
      const end = index + start.length;
      return PASSING.range(end - id!.length, end);
    }));
    return { ids: now, marks };
  },
  provide: (field) => EditorView.decorations.from(field, ({ marks }) => marks),
});

/** One editor for all of a game's files. Each file keeps its own text, undo history, cursor and breakpoints. */
export class CodeEditor {
  private readonly view: EditorView;
  private readonly states = new Map<string, EditorState>();
  private readonly scrolls = new Map<string, StateEffect<unknown>>();
  private readonly editable: Set<string>;
  private path = "";

  constructor(parent: HTMLElement, files: SourceFile[], private readonly events: EditorEvents) {
    this.editable = new Set(files.filter((file) => file.editable).map((file) => file.path));
    for (const file of files) this.states.set(file.path, this.createState(file.path, file.source));
    this.view = new EditorView({ parent });
  }

  get current(): string {
    return this.path;
  }

  open(path: string): void {
    if (path === this.path) return;
    if (this.path) {
      this.states.set(this.path, this.view.state);
      this.scrolls.set(this.path, this.view.scrollSnapshot());
    }
    this.path = path;
    this.view.setState(this.states.get(path)!);
    const scroll = this.scrolls.get(path);
    if (scroll) this.view.dispatch({ effects: scroll });
  }

  source(path: string): string {
    return this.state(path).doc.toString();
  }

  /** Replaces a file's text, which also clears its undo history and breakpoints. */
  reset(path: string, source: string): void {
    const state = this.createState(path, source);
    this.states.set(path, state);
    if (path === this.path) this.view.setState(state);
  }

  breakpoints(): { path: string; line: number }[] {
    return [...this.editable].flatMap((path) => {
      const state = this.state(path);
      const lines = new Set<number>(); // two can meet when the lines between them are deleted
      state.field(breakpoints).between(0, state.doc.length, (from) => void lines.add(state.doc.lineAt(from).number));
      return [...lines].map((line) => ({ path, line }));
    });
  }

  /** Marks the line about to run, opening its file; or removes the mark. */
  showCurrentLine(at?: { path: string; line: number }): void {
    for (const [path, state] of this.states) {
      if (path !== this.path) this.states.set(path, state.update({ effects: setCurrentLine.of(undefined) }).state);
    }
    if (!at) return this.view.dispatch({ effects: setCurrentLine.of(undefined) });
    this.open(at.path);
    const from = this.lineStart(at.line);
    this.view.dispatch({
      selection: { anchor: from },
      effects: [setCurrentLine.of(from), EditorView.scrollIntoView(from, { y: "center" })],
    });
  }

  /** Underlines the line that can't be read, or removes the underline. */
  showProblem(path: string, problem?: { line?: number; message: string }): void {
    const state = this.state(path);
    let line = state.doc.line(Math.min(problem?.line ?? 1, state.doc.lines));
    while (!line.text.trim() && line.number > 1) line = state.doc.line(line.number - 1);
    this.update(path, setDiagnostics(state, problem ? [{
      from: line.from + line.text.search(/\S|$/),
      to: line.to,
      severity: "error",
      message: redLine(problem.message),
    }] : []));
  }

  /** Marks these functions as passing their tests, and no others. */
  showPassing(ids: string[]): void {
    for (const path of this.editable) this.update(path, { effects: setPassing.of(ids) });
  }

  goTo(path: string, line: number): void {
    this.open(path);
    const from = this.lineStart(line);
    this.view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
    this.view.focus();
  }

  /** Asks for an explanation of what the cursor is on. */
  explainAtCursor(): void {
    const { state } = this.view;
    const at = state.selection.main.from;
    const word = state.wordAt(at);
    // The cursor may be scrolled out of sight.
    const box = this.view.dom.getBoundingClientRect();
    const place = this.view.coordsAtPos(word?.from ?? at);
    const visible = place && place.top >= box.top && place.bottom <= box.bottom;
    this.events.onExplain(
      { path: this.path, line: state.doc.lineAt(at).number, word: word ? state.sliceDoc(word.from, word.to) : undefined },
      visible ? place : { left: box.left + 40, top: box.top, bottom: box.top },
    );
  }

  focus(): void {
    this.view.focus();
  }

  destroy(): void {
    this.view.destroy();
  }

  private update(path: string, change: TransactionSpec): void {
    if (path === this.path) this.view.dispatch(change);
    else this.states.set(path, this.states.get(path)!.update(change).state);
  }

  private state(path: string): EditorState {
    return path === this.path ? this.view.state : this.states.get(path)!;
  }

  private lineStart(line: number): number {
    const { doc } = this.view.state;
    return doc.line(Math.min(line, doc.lines)).from;
  }

  private createState(path: string, source: string): EditorState {
    const editing: Extension = this.editable.has(path)
      ? [
          breakpoints,
          passing,
          gutter({
            class: "jq-breakpoints",
            markers: (view) => view.state.field(breakpoints),
            initialSpacer: () => DOT,
            domEventHandlers: {
              mousedown: (view, line) => (view.dispatch({ effects: toggleBreakpoint.of(line.from) }), true),
            },
          }),
          keymap.of([{
            key: "F9",
            run: (view) => {
              const { from } = view.state.doc.lineAt(view.state.selection.main.head);
              view.dispatch({ effects: toggleBreakpoint.of(from) });
              return true;
            },
          }]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) this.events.onEdit(path);
            if (update.docChanged || update.startState.field(breakpoints) !== update.state.field(breakpoints)) {
              this.events.onBreakpoints();
            }
          }),
        ]
      : EditorState.readOnly.of(true);
    return EditorState.create({
      doc: source,
      extensions: [
        editing,
        currentLine,
        nameTools({
          path,
          files: () => [...this.states.keys()].map((name) => ({ path: name, source: this.source(name) })),
          goTo: ({ path: target, from, to }) => {
            this.open(target);
            this.view.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
            this.view.focus();
            this.events.onOpen();
          },
        }),
        keymap.of([indentWithTab]),
        basicSetup,
        javascript({ typescript: true }),
        oneDark,
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          contextmenu: (event, view) => {
            const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
            const word = at === null ? null : view.state.wordAt(at);
            const start = word && view.coordsAtPos(word.from);
            const end = word && view.coordsAtPos(word.to, -1);
            // Beside the words, or on selected text, the browser's own menu opens, for copying and pasting.
            if (!word || !start || !end || event.clientX > end.right + 4) return false;
            if (view.state.selection.ranges.some((range) => range.from < word.to && range.to > word.from)) return false;
            const name = view.state.sliceDoc(word.from, word.to);
            this.events.onExplain({ path, line: view.state.doc.lineAt(word.from).number, word: name }, start);
            return true;
          },
        }),
        EditorView.contentAttributes.of({ "aria-label": `Code: ${path}` }),
        hoverTooltip((view, at) => {
          const word = view.state.wordAt(at);
          if (!word || view.state.sliceDoc(word.from - 1, word.from) === ".") return null;
          const text = this.events.inspect(path, view.state.sliceDoc(word.from, word.to));
          if (text === undefined) return null;
          return {
            pos: word.from,
            end: word.to,
            create: () => {
              const dom = document.createElement("div");
              dom.className = "jq-value-tip";
              dom.textContent = text;
              return { dom };
            },
          };
        }),
      ],
    });
  }
}
