// Shows a notebook on a page. The one way in for a site: everything else in this folder can change at any time.
import { button, createPopup, element, icon } from "@lasse-engine/studio/src/parts";
import { findTypeErrors, neededPrograms } from "@lasse-engine/studio/src/tools";
import { ChevronRight, CircleCheck, Lock, Telescope, TriangleAlert, X } from "lucide";
import { readNotebook, type Fold, type Inside, type Notebook } from "../file";
import { outlineOf } from "../closed";
import { pageRunner } from "../page";
import { bookName, plainText, type Books } from "../later";
import { read } from "../read";
import type { Runner } from "../run";
import { sceneTypes, type OpenScene } from "../scenes";
import { Session, type Item, type NotebookStore, type Progress } from "../session";
import { createCell, type Cell } from "./cell";
import { readInline } from "../markdown";
import type { Words } from "../words";
import { rememberedDebugger } from "./debugger";
import { createSection, type Section } from "./sections";
import { mountCodeBox, type CodeBox, type CodeBoxOptions, type ProgramAbove } from "./code-box";
import { inline, showText, type OpenLink, type ShowLater } from "./markdown";
import "./notebook.css";

export { mountCodeBox, type CodeBox, type CodeBoxOptions } from "./code-box";
import type { TestFiles } from "../project";
export type { Books } from "../later";
export { wordsFrom, type Explained, type Words, type WordTexts } from "../words";

export interface NotebookOptions {
  /** Where changes and progress are kept. Without it they are gone when the notebook closes. */
  store?: NotebookStore;
  /** A title to start at, by its name. */
  at?: string;
  /** Explains the words and signs in programs: `wordsFrom(texts)`. A `topic` such as `maps.jnote#total` opens with `onOpen`. */
  words?: Words;
  /** The titles of the books that `{later 205}` names, by their number. */
  books?: Books;
  /** The files of the project, for tests that are about them. */
  files?: TestFiles;
  /** Shows the scenes that programs ask for with `scene(…)`. Without it, a program that does so gets a message. */
  scenes?: OpenScene;
  /** Once at the start, and whenever a test passes for the first time. */
  onProgress?(progress: Progress): void;
  /** Someone followed a link to another notebook. Links to titles in this one work by themselves. */
  onOpen?(file: string, name?: string): void;
  /** Whether `onOpen` can open this file. Without it, it is taken to open them all. Explanations then leave out what isn't there. */
  hasFile?(file: string): boolean;
  /** What programs run in. For tests. */
  runner?: Runner;
}

export interface NotebookView {
  readonly node: HTMLElement;
  /** Missing when the file couldn't be read. */
  readonly notebook?: Notebook;
  readonly progress: Progress;
  /** Shows a title, by its name. Gives false when there is none with that name. */
  goTo(name: string): boolean;
  /** Runs every program from top to bottom. */
  runAll(): Promise<void>;
  /** Stops what runs. */
  stop(): void;
  destroy(): void;
}

/** Shows the text of a `.jnote` file inside `parent`. */
export async function mountNotebook(parent: HTMLElement, source: string, options: NotebookOptions = {}): Promise<NotebookView> {
  const { notebook, mistakes } = readNotebook(source);
  const page = element("div", "nb-page");
  const node = element("article", "nb wa-dark", page);
  if (mistakes.length > 0) page.append(showMistakes(mistakes));
  if (!notebook) {
    parent.append(node);
    return { node, progress: { passed: 0, total: 0, keys: [] }, goTo: () => false, runAll: async () => {}, stop() {}, destroy: () => node.remove() };
  }

  const session = await Session.open(notebook, options.store);
  const runner = options.runner ?? pageRunner(node);
  const { about } = notebook;
  const cells = new Map<Item, Cell>();
  /** Code that is only shown. */
  const shown: CodeBox[] = [];
  /** The code of a closed program is known to those below it, for suggestions and types. */
  const boxOf = (item: Item): ProgramAbove => (item.program!.closed ? { code: item.program!.code } : cells.get(item)!.box!);
  const titles = new Map<string, HTMLElement>();
  const signs: { items: Item[]; sign: HTMLElement }[] = [];
  /** What a main title folds, with its tasks. In an optional one, the optional tasks count. */
  const sections: { section: Section; tasks: Item[] }[] = [];
  /** Opens whatever this is folded in. */
  const reveal = (inside: HTMLElement): void => {
    for (const { section } of sections) if (section.body.contains(inside)) section.open();
    for (let fold = inside.closest("details"); fold; fold = fold.parentElement!.closest("details")) fold.open = true;
  };

  const openLink: OpenLink = ({ file, name }) => {
    if (file !== undefined) options.onOpen?.(file, name);
    else if (name !== undefined) goTo(name);
  };

  let asked: HTMLElement | undefined;
  const card = createPopup(() => asked?.focus());
  node.append(card.node);
  const showLater: ShowLater = (word, book, sign) => {
    asked = sign;
    const title = word.charAt(0).toUpperCase() + word.slice(1);
    card.node.setAttribute("aria-label", `About ${word}`);
    card.node.replaceChildren(
      element("header", "nb-later-title", icon(Telescope), element("h2", "", title), button({ icon: X, label: "Close", hint: "Close (Esc)", iconOnly: true, onClick: card.dismiss })),
      element("p", "", `You'll learn about this in ${book === "" ? "a later book" : bookName(book, options.books)}. For now, it's enough to recognize the word.`),
    );
    card.showAt(sign.getBoundingClientRect());
  };

  const placeOf = (topic: string) => {
    const [link] = readInline(`[x](${topic})`);
    return link?.kind === "open" && (link.file === undefined || (options.onOpen && (options.hasFile?.(link.file) ?? true))) ? link : undefined;
  };
  const topics: Pick<CodeBoxOptions, "hasLesson" | "onTopic" | "topicLabel"> = {
    topicLabel: "Read more",
    hasLesson: (topic) => placeOf(topic) !== undefined,
    onTopic: (topic) => openLink(placeOf(topic)!),
  };

  const count = element("p", "nb-count"), bar = element("progress");
  bar.setAttribute("aria-label", "Tests that pass");
  count.setAttribute("role", "status");
  const head = element("header", "nb-head", element("h1", "", ...inline(about.title)), ...(about.goal ? [element("p", "nb-goal", ...inline(about.goal))] : []));
  if (session.progress.total > 0) head.append(element("div", "nb-progress", bar, count));
  page.append(head);

  function showProgress(): void {
    const { passed, total } = session.progress;
    bar.max = Math.max(1, total);
    bar.value = passed;
    count.textContent = passed === total ? `All ${total} done` : `${passed} of ${total} done`;
    for (const { items, sign } of signs) sign.hidden = !items.every((item) => session.hasPassed(item));
    for (const { section, tasks } of sections) {
      const done = tasks.filter((item) => session.hasPassed(item)).length;
      section.says(tasks.length === 0 ? "" : done === tasks.length ? "All done" : `${done} of ${tasks.length} done`);
    }
  }

  const byLine = new Map(session.items.map((item) => [item.line, item]));
  const testsOf = new Map(session.items.map((item) => [item, [] as string[]]));
  let now: Item | undefined; // the program that a test belongs to
  const show = (part: Inside, place: HTMLElement): void => {
    if (part.kind === "text") return place.append(...showText(part.markdown, openLink, showLater));
    if (part.kind === "program" && part.solution) {
      const box = element("div", "nb-solution");
      place.append(box);
      shown.push(mountCodeBox(box, { code: part.code, label: "Solution", readOnly: true, bare: true, ...topics, above: () => now?.above.map(boxOf) ?? [], ...(options.words && { words: options.words }) }));
      return;
    }
    if (part.kind === "program" && part.closed) {
      now = undefined;
      const box = element("section", "nb-closed", element("p", "nb-quiet", icon(Lock), " You can use these functions in your program, but you can't see how they work."));
      box.setAttribute("aria-label", "Closed functions");
      place.append(box);
      const { above } = byLine.get(part.line)!;
      shown.push(mountCodeBox(box, { code: outlineOf(part.code).text, label: "Closed functions", readOnly: true, bare: true, ...topics, above: () => above.map(boxOf), ...(options.words && { words: options.words }) }));
      return;
    }
    if (part.kind === "test" && !part.tested) {
      if (now) testsOf.get(now)!.push(part.source); // shown with its program, wherever it stands below it
      return;
    }
    const item = byLine.get(part.line)!;
    if (part.kind === "test") testsOf.get(item)!.push(part.source);
    else now = item;
    const cell = createCell(place, item, {
      session, runner, topics, types: about.types, bits: about.bits,
      ...(options.words && { words: options.words }), ...(options.files && { files: options.files }), ...(options.scenes && { scenes: options.scenes }),
      findTypes: async (code) => {
        if ("error" in read(code, { bits: about.bits })) return undefined;
        return (await findTypeErrors({ source: code, above: sceneTypes(code, neededPrograms(code, session.aboveOf(item))) })).problems;
      },
      above: () => item.above.map(boxOf),
      debugger: rememberedDebugger(`${about.id}#${item.key}`),
      onChange() {
        for (const other of session.dependingOn(item)) cells.get(other)?.markOld();
      },
      onPass() {
        showProgress();
        options.onProgress?.(session.progress);
      },
      onNext() {
        const list = [...cells.values()], next = list[list.indexOf(cell) + 1];
        if (!next) return;
        reveal(next.node);
        next.focus();
      },
    });
    cells.set(item, cell);
  };
  /** Where the next part goes: under the last main title. */
  const place = (): HTMLElement => sections.at(-1)?.section.body ?? page;
  const showFold = (fold: Fold): void => {
    if (fold.later !== undefined) {
      const name = fold.later === "" ? "" : bookName(fold.later, options.books);
      const title = element("p", "nb-later-title", icon(Telescope), element("span", "", element("strong", "", "Later: ", ...inline(fold.title)), ...(name ? [` · ${name.charAt(0).toUpperCase()}${name.slice(1)}`] : [])));
      const box = element("section", "nb-later", title);
      box.setAttribute("aria-label", `Later: ${plainText(readInline(fold.title))}`);
      place().append(box);
      for (const part of fold.parts) show(part, box);
      return;
    }
    const inside = element("div", "nb-fold-inside");
    place().append(element("details", "nb-fold", element("summary", "", icon(ChevronRight), element("span", "", ...inline(fold.title))), inside));
    for (const part of fold.parts) show(part, inside);
  };

  parent.append(node); // the editors measure themselves
  let under: Item[] = [];
  for (const part of notebook.parts) {
    if (part.kind === "fold") showFold(part);
    else if (part.kind !== "title") show(part, place());
    else {
      now = undefined;
      const next = notebook.parts.slice(notebook.parts.indexOf(part) + 1).find(({ kind }) => kind === "title");
      under = session.items.filter(({ line, cases }) => cases.length > 0 && line > part.line && line < (next?.line ?? Infinity));
      const title = element(`h${part.level}` as "h2", "", ...inline(part.text));
      const main = part.level === 2;
      if (main) {
        const end = notebook.parts.find((other) => other.kind === "title" && other.level <= 2 && other.line > part.line)?.line ?? Infinity;
        const all = session.items.filter(({ line, cases }) => cases.length > 0 && line > part.line && line < end), counted = all.filter(({ counts }) => counts);
        const name = part.name ?? plainText(readInline(part.text)), same = notebook.parts.filter((other) => other.kind === "title" && other.level === 2 && other.line < part.line && other.text === part.text).length;
        sections.push({ section: createSection(page, title, `${about.id}#${name}${same > 0 ? ` ${same + 1}` : ""}`), tasks: counted.length > 0 ? counted : all });
      }
      title.tabIndex = -1;
      if (part.optional) title.append(element("small", "nb-optional", "optional"));
      if (under.length > 0) {
        const sign = element("span", "nb-done", icon(CircleCheck), "Done");
        title.append(sign);
        signs.push({ items: under, sign });
      }
      if (part.name !== undefined) titles.set(part.name, title);
      if (!main) place().append(title);
    }
  }
  for (const [item, cell] of cells) cell.showTest(testsOf.get(item)!.join("\n"));
  showProgress();
  for (const { section } of sections) section.restore();
  options.onProgress?.(session.progress);

  function goTo(name: string): boolean {
    const title = titles.get(name);
    if (title) reveal(title);
    sections.find(({ section }) => section.body === title?.nextElementSibling)?.section.open();
    title?.scrollIntoView({ block: "start" });
    title?.focus({ preventScroll: true });
    return title !== undefined;
  }
  if (options.at !== undefined) goTo(options.at);

  let stopped = 0;
  return {
    node, notebook, goTo,
    get progress() {
      return session.progress;
    },
    async runAll() {
      const before = stopped;
      for (const cell of cells.values()) if (stopped === before) await cell.run();
    },
    stop() {
      stopped++;
      for (const cell of cells.values()) cell.stop();
    },
    destroy() {
      stopped++;
      for (const cell of cells.values()) cell.destroy();
      for (const box of shown) box.destroy();
      card.destroy();
      node.remove();
    },
  };
}

function showMistakes(mistakes: { line: number; message: string }[]): HTMLElement {
  const list = element("ul", "", ...mistakes.map(({ line, message }) => element("li", "", `Line ${line}: `, ...inline(message))));
  const box = element("section", "nb-mistakes", element("h2", "", icon(TriangleAlert), " This file has mistakes"), list);
  box.setAttribute("aria-label", "Mistakes in this file");
  return box;
}
