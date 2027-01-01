import { acceptCompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { typescriptLanguage } from "@codemirror/lang-javascript";
import type { Extension, Range } from "@codemirror/state";
import { Decoration, EditorView, keymap, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { X } from "lucide";
import { followsName } from "./keys";
import { createPopup } from "./guide/popup";
import { findName, freeNames, shapeBefore, type CodeFile, type FoundName, type NamePlace } from "./names";
import { button, element } from "./ui";

export interface NameToolsOptions {
  /** Which of `files` this one is. It is asked again each time, because a file can move. */
  readonly path: string;
  /** All files that belong together, as they are now. */
  files(): CodeFile[];
  /** Shows a place in one of the files. */
  goTo(place: NamePlace): void;
  /** Code that comes before this file, for programs that use names from the ones above. */
  above?(): string;
  /** How to get to a name that is made there. */
  goAbove?(name: string): (() => void) | undefined;
  /** Another explanation for something that is suggested after a dot, such as "push". */
  describe?(name: string): string | undefined;
}

const USE = Decoration.mark({ class: "jq-same-name" });
const LINK = Decoration.mark({ class: "jq-name-link" });

/**
 * Following names, as in VS Code. Ctrl+click or F12 goes to where a name is made. There, it lists where the name is
 * used, as Shift+F12 does anywhere. The name at the cursor lights up everywhere in the file. After a dot, it suggests
 * what the value has.
 */
export function nameTools(options: NameToolsOptions): Extension {
  const { files, goTo, above, goAbove, describe } = options;
  /** How to get to the name at this position, when it is made in a program above. */
  const wayUp = (view: EditorView, at: number) => {
    const word = view.state.wordAt(at);
    const name = word && view.state.sliceDoc(word.from, word.to);
    return name && freeNames(view.state.doc.toString()).includes(name) ? goAbove?.(name) : undefined;
  };
  const plugin = ViewPlugin.fromClass(class {
    marks: DecorationSet = Decoration.none;
    link: NamePlace | undefined;
    popup: ReturnType<typeof createPopup> | undefined;

    constructor(readonly view: EditorView) {
      this.mark();
    }

    update(update: ViewUpdate) {
      if (update.docChanged) this.link = undefined;
      if (update.docChanged || update.selectionSet) this.mark();
    }

    get decorations(): DecorationSet {
      const { link } = this;
      return link ? this.marks.update({ add: [LINK.range(link.from, link.to)] }) : this.marks;
    }

    /** Lights up the name at the cursor. */
    mark() {
      const { selection, doc } = this.view.state;
      const found = selection.main.empty && findName([{ path: options.path, source: doc.toString() }], options.path, selection.main.head);
      const places = found ? [found.made, ...found.uses] : [];
      this.marks = Decoration.set(places.map(({ from, to }): Range<Decoration> => USE.range(from, to)), true);
    }

    /** While Ctrl (or Cmd) is held, the name under the mouse looks like a link. */
    hover(event: MouseEvent | KeyboardEvent) {
      const at = "clientX" in event && followsName(event) ? this.view.posAtCoords({ x: event.clientX, y: event.clientY }) : null;
      const found = at === null ? undefined : findName(files(), options.path, at);
      const link = found && [found.made, ...found.uses].find((place) => place.path === options.path && place.from <= at! && at! <= place.to);
      if (link?.from === this.link?.from) return;
      this.link = link;
      this.view.dispatch({}); // draws it
    }

    /** Goes to where a name is made, or from there to where it is used. False when there is no name. */
    follow(at: number, listUses = false): boolean {
      const found = findName(files(), options.path, at);
      if (!found) {
        const go = wayUp(this.view, at);
        go?.();
        return go !== undefined;
      }
      const { made } = found;
      if (listUses || (made.path === options.path && made.from <= at && at <= made.to)) this.list(found, at);
      else goTo(made);
      return true;
    }

    list({ name, uses, made }: FoundName, at: number) {
      const popup = (this.popup ??= createPopup(() => this.view.focus()));
      if (!popup.node.isConnected) this.view.dom.parentElement!.append(popup.node);
      const sources = new Map(files().map((file) => [file.path, file.source]));
      const row = (place: NamePlace) => {
        const source = sources.get(place.path)!;
        const before = source.slice(0, place.from).split("\n");
        const where = `${place.path === options.path ? "" : `${place.path.split("/").pop()}, `}line ${before.length}`;
        const node = element("button", "jq-use", element("small", "", where), element("code", "", source.split("\n")[before.length - 1]!.trim()));
        node.type = "button";
        node.addEventListener("click", () => {
          popup.close();
          goTo(place);
        });
        return node;
      };
      popup.node.setAttribute("aria-label", `Where ${name} is used`);
      popup.node.replaceChildren(
        element("header", "", element("h2", "", name), button({ icon: X, label: "Close", hint: "Close (Esc)", iconOnly: true, onClick: popup.dismiss })),
        element("h3", "", "Made on"), row(made),
        element("h3", "", uses.length === 0 ? "Not used yet" : `Used in ${uses.length} ${uses.length === 1 ? "place" : "places"}`), ...uses.map(row),
      );
      const { left, top, bottom } = this.view.coordsAtPos(at) ?? this.view.dom.getBoundingClientRect();
      popup.showAt({ left, top, bottom });
    }

    destroy() {
      this.popup?.destroy();
    }
  }, {
    decorations: (value) => value.decorations,
    eventHandlers: {
      mousedown(event, view) {
        if (event.button !== 0 || !followsName(event)) return false;
        const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (at === null || !(findName(files(), options.path, at) ?? wayUp(view, at))) return false;
        event.preventDefault();
        return true; // a click follows; the cursor stays where it is until then
      },
      click(event, view) {
        if (event.button !== 0 || !followsName(event)) return false;
        const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
        return at !== null && this.follow(at);
      },
      mousemove(event) { this.hover(event); },
      mouseleave(event) { this.hover(event); },
      keyup(event) { this.hover(event); },
    },
  });

  const follow = (listUses: boolean) => (view: EditorView) => {
    view.plugin(plugin)?.follow(view.state.selection.main.head, listUses);
    return true; // also when there is no name, or F12 would open the browser's own tools
  };
  return [
    plugin,
    keymap.of([{ key: "F12", run: follow(false), shift: follow(true) }, { key: "Tab", run: acceptCompletion }]),
    typescriptLanguage.data.of({ autocomplete: (context: CompletionContext) => suggest(context, options.path, files, above?.() ?? "", describe) }),
  ];
}

/** What can follow a dot. For JavaScript's own things, only the most common ones. */
const KNOWN: Record<"list" | "text" | "console", Record<string, string>> = {
  list: {
    length: "How many values the array has.",
    push: "Adds a value at the end of the array.",
    includes: "Whether the array has this value: true or false.",
    forEach: "Calls a function for each value, one after the other.",
  },
  text: {
    length: "How many characters the string has.",
    includes: "Whether this text is somewhere in the string: true or false.",
    slice: "A new string with a part of this one. It ends just before the second position.",
    toUpperCase: "A new string, all in capital letters.",
    toLowerCase: "A new string, all in small letters.",
  },
  console: { log: "Prints values on a line in the console." },
};

function suggest(context: CompletionContext, path: string, files: () => CodeFile[], above: string, describe?: NameToolsOptions["describe"]): CompletionResult | null {
  const typed = context.matchBefore(/\.[\w$]*/);
  if (!typed) return null;
  const now = files().map((file) => (file.path === path ? { path, source: above + context.state.doc.toString() } : file));
  const shape = shapeBefore(now, path, above.length + typed.from);
  if (!shape) return null;
  const options: Completion[] = shape.kind === "object"
    ? shape.members.map(({ name, type }) => ({ label: name, type: "property", detail: type }))
    : Object.entries(KNOWN[shape.kind]).map(([name, what]) => ({ label: name, type: name === "length" ? "property" : "method", info: describe?.(name) ?? what }));
  return { from: typed.from + 1, options, validFor: /^[\w$]*$/ };
}
