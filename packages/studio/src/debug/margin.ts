// The margin of an editor where breakpoints are set, and the mark of the line that runs next.
import { RangeSet, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, gutter, GutterMarker, keymap, type DecorationSet } from "@codemirror/view";

const toggleBreakpoint = StateEffect.define<number>({ map: (at, changes) => changes.mapPos(at) });
export const setCurrentLine = StateEffect.define<number | undefined>();

class Dot extends GutterMarker {
  override toDOM() {
    const dot = document.createElement("div");
    dot.className = "jq-breakpoint";
    return dot;
  }
}
const DOT = new Dot();

/** Breakpoints sit at the start of their line and move with it when the text above changes. */
export const breakpoints = StateField.define<RangeSet<GutterMarker>>({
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

export const currentLine = StateField.define<DecorationSet>({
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

/** A click beside a line number sets a breakpoint or takes it away, and so does F9 for the line of the cursor. */
export const breakpointMargin: Extension = [
  breakpoints,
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
];

/** The lines with a breakpoint, from top to bottom. */
export function breakpointLines(view: EditorView): number[] {
  const { doc } = view.state, lines = new Set<number>();
  view.state.field(breakpoints, false)?.between(0, doc.length, (from) => void lines.add(doc.lineAt(from).number));
  return [...lines];
}
