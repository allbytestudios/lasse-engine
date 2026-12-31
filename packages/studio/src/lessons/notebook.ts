import { course, lessons, projects, stepNames, topicsOf, type Book, type Lesson, type Project, type Topic } from "@lasse-engine/lessons";
import {
  BookOpen, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleCheck, CircleQuestionMark, FileCode, Folder, FolderOpen, Gamepad2, Lightbulb, PanelLeft, Play, RotateCcw, Save, Square, X,
} from "lucide";
import { button, clearedSign, element, icon } from "@lasse-engine/studio/src/parts";
import { addBlocks, addStep, addTask, addText, type Cell, type CellHost } from "./cells";
import { mountTable, type Table } from "./play";
import { explainIds, type LessonProgress, type StepName } from "./progress";
import "./lessons.css";

export interface NotebookOptions {
  /** Whose progress and programs to show and keep. */
  progress: LessonProgress;
  /** The first breadcrumb, which leaves the lessons. */
  home: { label: string; onClick(): void };
  /** The step to open the lesson at. Otherwise the first that isn't done. */
  step?: StepName | undefined;
  /** Another lesson is in front now, so that the page can change its address and title. */
  onShow?(topicId: string): void;
}

export interface Notebook {
  /** Opens a lesson in a tab, or goes to its tab. */
  open(topicId: string, step?: StepName): void;
  destroy(): void;
}

/** What a tab shows: a lesson, or the milestone of a book. */
type Material = Lesson | Project;

/** A lesson or milestone in its own tab. */
interface Page {
  lesson: Material;
  node: HTMLElement;
  cells: Map<HTMLElement, Cell>;
  selected?: Cell | undefined;
  /** Shows what is cleared. */
  update(): void;
  /** Folds what is cleared and stands before this cell. */
  foldBefore(cell: Cell): void;
  foldAll(open: boolean): void;
  goTo(step?: StepName): void;
  destroy(): void;
}

const STEP_NAMES = Object.keys(stepNames) as StepName[];
/** Whether cleared sections fold by themselves. Kept for this browser. */
const FOLD_KEY = "jacquard:fold-cleared";
/** How long after the last key press programs are saved. */
const PAUSE_MS = 500;

/** What a page holds under its title. */
interface Contents {
  /** Where the steps of a lesson are. */
  places: Partial<Record<StepName, HTMLElement>>;
  /** The part to open it at: the first that isn't done. */
  next(): HTMLElement;
  tables: Table[];
}

/** A part of a lesson under a heading. */
interface Section {
  node: HTMLElement;
  body: HTMLElement;
  heading: HTMLElement;
  show(open: boolean): void;
  cleared?: (() => boolean) | undefined;
  /** It has folded by itself, or the learner opened it on purpose. Either way it doesn't fold by itself again. */
  settled: boolean;
}

/** A topic as a file name: "Lists of lists" is lists-of-lists.ts. */
export const fileName = ({ title }: Pick<Topic, "title">) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|(-and)?-$/g, "")}.ts`;

const materialOf = (id: string): Material | undefined => lessons[id] ?? projects[id];
const topicOf = (id: string) => course.flatMap(topicsOf).find((topic) => topic.id === id);
const bookOf = (id: string) => course.find((book) => [...topicsOf(book), book.milestone].some((topic) => topic.id === id))!;

/**
 * Lessons as notebooks, like Jupyter: breadcrumbs and a toolbar on top, the chapters of one book as folders on the left, and an
 * open lesson in each tab, made of cells under headings that fold. Programs in the explanation can use variables from the
 * ones above (`share.ts`); every other program stands on its own. It fills `parent`, which needs a height.
 */
export function mountNotebook(parent: HTMLElement, lessonId: string, { progress, home, step, onShow }: NotebookOptions): Notebook {
  const pages = new Map<string, Page>();
  const unsaved = new Map<string, { lesson: Material; id: string; code: string | undefined }>();
  let current!: Page;
  let running: AbortController | undefined;
  /** How often Shift+Enter was pressed while a program was running. Those runs follow, as in Jupyter. */
  let waiting = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const frames = element("div");
  const status = element("span", "jq-quiet");
  status.setAttribute("role", "status");
  const crumbs = element("nav", "jq-crumbs");
  crumbs.setAttribute("aria-label", "Breadcrumbs");
  const files = element("ul", "jq-files");
  const closedFolders = new Set<string>();
  const shelf = element("div", "jq-shelf");
  const bookTitle = element("h2", "jq-book");
  const tabs = element("div", "jq-notebook-tabs");
  const main = element("main");

  function save(): void {
    clearTimeout(timer);
    for (const { lesson, id, code } of unsaved.values()) progress.saveCode(lesson, id, code);
    unsaved.clear();
    status.textContent = "Saved in this browser";
  }

  function select(cell: Cell | undefined): void {
    if (cell === current.selected) return;
    current.selected?.node.removeAttribute("data-selected");
    current.selected = cell;
    cell?.node.setAttribute("data-selected", "");
    showTools();
  }

  function showTools(): void {
    const { selected } = current;
    tools.run.disabled = running !== undefined;
    tools.stop.disabled = running === undefined;
    tools.reset.disabled = !selected?.reset || running !== undefined;
    tools.hint.disabled = !selected?.hint;
    tools.explain.disabled = tools.guide.disabled = !selected?.box;
  }

  /** Runs a cell. Text has nothing to run, so there it goes on to the next cell, as in Jupyter. */
  async function run(cell = current.selected, goOn = false): Promise<void> {
    if (running) {
      if (goOn) waiting++;
      return;
    }
    const page = current;
    let done = true;
    if (cell?.run) {
      select(cell);
      foldBefore(cell);
      running = new AbortController();
      showTools();
      try {
        done = await cell.run(running.signal);
      } finally {
        running = undefined;
        showTools();
      }
    }
    if (page !== current || !done) return void (waiting = 0);
    if (goOn || !cell?.run) selectNext(cell);
    if (waiting > 0) {
      waiting--;
      void run(current.selected, true);
    }
  }

  /** Someone started on this cell, so what is cleared above it can fold. */
  function foldBefore(cell: Cell): void {
    if (autoFold.checked) current.foldBefore(cell);
  }

  function selectNext(from: Cell | undefined): void {
    const all = [...current.node.querySelectorAll<HTMLElement>(".jq-cell")].filter((node) => node.offsetParent !== null);
    const next = all[from ? all.indexOf(from.node) + 1 : 0];
    if (!next) return;
    const cell = current.cells.get(next)!;
    select(cell);
    next.scrollIntoView({ block: "nearest" });
    // The focus follows, or the keyboard would go on typing in the old cell.
    if (cell.focus) cell.focus();
    else next.focus({ preventScroll: true });
  }

  const tools = {
    save: button({ icon: Save, label: "Save", hint: "Save (Ctrl+S). Your work is also saved automatically", iconOnly: true, onClick: save }),
    run: button({ icon: Play, label: "Run", hint: "Run the selected cell (Ctrl+Enter), or run it and move on (Shift+Enter)", iconOnly: true, onClick: () => void run() }),
    stop: button({ icon: Square, label: "Stop", hint: "Stop the running program", iconOnly: true, onClick: () => running?.abort() }),
    reset: button({ icon: RotateCcw, label: "Start again", hint: "Bring back the original program in this cell", iconOnly: true, onClick: () => current.selected?.reset?.() }),
    hint: button({ icon: Lightbulb, label: "Hint", onClick: () => current.selected?.hint?.() }),
    foldAll: button({ icon: ChevronsDownUp, label: "Collapse all", hint: "Collapse all sections", iconOnly: true, onClick: () => current.foldAll(false) }),
    openAll: button({ icon: ChevronsUpDown, label: "Expand all", hint: "Expand all sections", iconOnly: true, onClick: () => current.foldAll(true) }),
    explain: button({ icon: CircleQuestionMark, label: "What's this?", hint: "Explain the word at your cursor (F1, or right-click a word)", onClick: () => current.selected?.box?.explain() }),
    guide: button({ icon: BookOpen, label: "Guide", hint: "Everything in this program, explained", onClick: () => current.selected?.box?.guide() }),
  };

  const autoFold = element("input");
  autoFold.type = "checkbox";
  autoFold.checked = remembered() !== "off";
  autoFold.addEventListener("change", () => {
    try {
      localStorage.setItem(FOLD_KEY, autoFold.checked ? "on" : "off");
    } catch {
      // Not remembered next time.
    }
  });
  const autoFoldLabel = element("label", "jq-auto-fold", autoFold, "Auto-hide cleared");
  autoFoldLabel.title = "Fold cleared sections when you move on to the next one";

  function createPage(lesson: Material): Page {
    const cells: Page["cells"] = new Map();
    let runs = 0;
    const content = element("div", "jq-page");
    const node = element("div", "jq-scroller", content);
    let completed = progress.status(lesson.id) === "completed";
    const finish = element("div", "jq-finish");
    finish.setAttribute("role", "status");

    const host: CellHost = {
      lesson, progress, frames,
      add(place, cell) {
        cells.set(cell.node, cell);
        cell.node.tabIndex = -1; // so that the keyboard can go on from here
        cell.node.addEventListener("pointerdown", () => select(cell), { capture: true });
        cell.node.addEventListener("focusin", () => select(cell));
        // Not on the press itself: folding then would move what is being clicked.
        for (const type of ["click", "keydown"]) cell.node.addEventListener(type, () => foldBefore(cell));
        place.append(cell.node);
        return cell;
      },
      count: () => ++runs,
      run: (cell) => void run(cell),
      edited(id, code) {
        unsaved.set(`${lesson.id}/${id}`, { lesson, id, code });
        status.textContent = "Not saved yet";
        clearTimeout(timer);
        timer = setTimeout(save, PAUSE_MS);
      },
      answered() {
        const now = progress.status(lesson.id) === "completed";
        if (now && !completed) showNext(true);
        completed = now;
        showProgress();
      },
      titleOf: (id) => topicOf(id)?.title ?? id,
      hasLesson: (id) => id !== lesson.id && lessons[id] !== undefined,
      openTopic: (id) => open(id),
    };

    /** The lesson is completed: the next one opens in a tab behind this one, so that nobody is pulled away from reading. */
    function showNext(openTab: boolean): void {
      const book = bookOf(lesson.id);
      const inBook = [...topicsOf(book), book.milestone];
      const nextBook = course[course.indexOf(book) + 1];
      const next = inBook[inBook.findIndex(({ id }) => id === lesson.id) + 1]
        ?? (nextBook && (progress.suggested(nextBook.id) ?? topicsOf(nextBook)[0]));
      finish.replaceChildren(clearedSign(), element("strong", "", ` ${lesson.title} is complete! `));
      if (!next) return;
      const isNewBook = bookOf(next.id) !== book;
      if (isNewBook) finish.append(`Next is ${nextBook!.label}: ${nextBook!.title}. `);
      if (!materialOf(next.id)) return finish.append(`Next up is ${next.title}, which we haven't written yet.`);
      if (openTab && !isNewBook) addPage(next.id);
      const go = element("button", "jq-link", `Continue to ${next.title}`);
      go.type = "button";
      go.addEventListener("click", () => open(next.id));
      finish.append(go);
    }

    const sections: Section[] = [];

    /** A heading with a triangle that folds everything under it. Once `cleared`, it has the green sign. */
    function section(place: HTMLElement, level: 1 | 2 | 3, title: string, { folded = false, cleared }: { folded?: boolean; cleared?: () => boolean } = {}): HTMLElement {
      const toggle = element("button", "jq-fold", icon(ChevronDown), element("span", "", title));
      toggle.type = "button";
      const body = element("div", "jq-fold-body");
      const show = (isOpen: boolean) => {
        toggle.setAttribute("aria-expanded", String(isOpen));
        body.hidden = !isOpen;
        const { selected } = page;
        if (!isOpen && selected && body.contains(selected.node)) select(undefined); // or Run would run what can't be seen
      };
      const heading = element(`h${level}`, "", toggle);
      const node = element("section", "", heading, body);
      const part: Section = { node, body, heading, show, cleared, settled: false };
      toggle.addEventListener("click", () => {
        part.settled = true;
        show(Boolean(body.hidden));
      });
      place.append(node);
      sections.push(part);
      if (folded) toggle.setAttribute("aria-expanded", "false");
      else toggle.setAttribute("aria-expanded", "true");
      body.hidden = folded;
      return body;
    }

    const top = section(content, 1, lesson.title);
    addText(host, top, lesson.goal);
    const { places, next, tables } = "steps" in lesson ? addProject(lesson) : addLesson(lesson);

    /** A game: how it works, then its steps one after another, and at last the game itself. */
    function addProject(game: Project): Contents {
      const explain = section(top, 2, stepNames.explain, { cleared: () => explainIds(game).every((id) => progress.hasPassed(game, { id })) });
      addBlocks(host, explain, game.explain, game);
      const passed = (i: number) => progress.hasPassed(game, game.steps[i]!);
      const allPassed = () => game.steps.every((_, i) => passed(i));
      const bodies = game.steps.map(({ title }, i) => section(top, 2, title, { cleared: () => passed(i) }));
      const play = section(top, 2, "Play");
      const last = game.steps.at(-1)!;
      const table = mountTable(frames, game, () => work.get(last.id)!.box!.code);
      const work = new Map<string, Cell>();
      /** Each step starts from the learner's own program, as it was when the step before it worked. */
      const startId = (i: number) => `${game.steps[i]!.id}-start`;

      const fill = (i: number) => {
        const step = game.steps[i];
        if (!step) {
          play.replaceChildren(...(allPassed() ? [table.node, finish] : [element("p", "jq-later", `You can play your game here once all ${game.steps.length === 3 ? "three" : "four"} steps work.`)]));
          return;
        }
        if (i > 0 && !passed(i - 1)) return void bodies[i]!.replaceChildren(element("p", "jq-later", `This step continues with your program from step ${i}. Finish that one first.`));
        const code = i === 0 ? game.code : progress.code(game, startId(i)) ?? game.steps[i - 1]!.solution;
        bodies[i]!.replaceChildren();
        work.set(step.id, addStep(host, bodies[i]!, game, step, code, (works) => {
          if (allPassed()) progress.completeMilestone(game.id);
          if (i + 1 < game.steps.length) {
            if (work.has(game.steps[i + 1]!.id)) return; // that one was started already, and stays as it is
            progress.saveCode(game, startId(i + 1), works);
          }
          fill(i + 1);
        }));
      };
      for (let i = 0; i <= game.steps.length; i++) fill(i);
      return {
        places: {},
        tables: [table],
        next: () => {
          if (allPassed()) return play;
          const at = game.steps.findIndex((_, i) => !passed(i));
          return at === 0 && !progress.hasAnswered(game, game.steps[0]!) ? top : bodies[at]!;
        },
      };
    }

    function addLesson(lesson: Lesson): Contents {
      const steps = Object.fromEntries(STEP_NAMES.map((name) => [name, section(top, 2, stepNames[name], { cleared: () => progress.isDone(lesson, name) })])) as Record<StepName, HTMLElement>;
      addBlocks(host, steps.explain, lesson.explain);
      for (const task of lesson.examples) addTask(host, section(steps.examples, 3, task.title, { cleared: () => progress.isCleared(lesson, task) }), task);
      for (const task of lesson.use) addTask(host, section(steps.use, 3, task.title, { cleared: () => progress.isCleared(lesson, task) }), task);
      lesson.test.forEach((versions, i) => {
        const cleared = () => versions.some((task) => progress.hasPassed(lesson, task));
        const place = section(steps.test, 3, `Problem ${i + 1}`, { cleared });
        const fill = () => {
          place.replaceChildren();
          const task = progress.test(lesson)[i]!;
          addTask(host, place, { ...task, text: `**${task.title}.** ${task.text}` }, () => {
            progress.nextVersion(lesson, i);
            fill();
          });
        };
        fill();
      });
      steps.test.append(finish);
      const { examples, practice, links } = lesson.more;
      const hasMore = examples.length + practice.length + links.length > 0;
      const more = hasMore ? section(top, 2, "Optional Work", { folded: true }) : element("div");
      for (const task of [...examples, ...practice]) addTask(host, section(more, 3, task.title, { cleared: () => progress.isCleared(lesson, task) }), task);
      if (links.length > 0) {
        section(more, 3, "Elsewhere").append(element("ul", "", ...links.map(({ title, url }) => {
          const link = element("a", "", title);
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener";
          return element("li", "", link);
        })));
      }
      return { places: { ...steps, explain: top }, tables: [], next: () => {
        const name = progress.nextStep(lesson);
        return name && name !== "explain" ? steps[name] : top;
      } };
    }
    if (completed) showNext(false);

    const page: Page = {
      lesson, node, cells,
      update() {
        for (const { heading, cleared } of sections) {
          const now = cleared?.() ?? false;
          if (now === heading.classList.contains("jq-cleared")) continue;
          heading.classList.toggle("jq-cleared", now);
          heading.querySelector(".jq-cleared-sign")?.remove();
          if (now) heading.firstElementChild!.append(clearedSign());
        }
      },
      foldBefore(cell) {
        const before = sections.filter(({ node: part, body, cleared, settled }) => !settled && !body.hidden && cleared?.()
          && !part.contains(cell.node) && part.compareDocumentPosition(cell.node) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (before.length === 0) return;
        const top = cell.node.getBoundingClientRect().top;
        for (const part of before) {
          part.settled = true;
          part.show(false);
        }
        node.scrollTop += cell.node.getBoundingClientRect().top - top; // what the learner works on stays where it was
      },
      foldAll(isOpen) {
        for (const part of sections.slice(1)) { // all but the lesson's own title
          part.settled = true;
          part.show(isOpen);
        }
        node.scrollTop = 0;
      },
      goTo(name) {
        const place = (name && places[name]) ?? next();
        const wanted = sections.find(({ body }) => body === place)!;
        wanted.show(true);
        const cell = [...cells.values()].find(({ node, run }) => run && place.contains(node));
        if (place !== top && cell) foldBefore(cell);
        select(cell);
        if (place !== top) wanted.heading.scrollIntoView();
      },
      destroy() {
        for (const table of tables) table.destroy();
        for (const { box } of cells.values()) box?.destroy();
        node.remove();
      },
    };
    return page;
  }

  function addPage(id: string): Page {
    let page = pages.get(id);
    if (!page) {
      page = createPage(materialOf(id)!);
      page.node.hidden = true;
      pages.set(id, page);
      main.append(page.node);
      page.update();
    }
    showTabs();
    return page;
  }

  function open(id: string, at?: StepName): void {
    if (narrow) side.hidden = true;
    if (!materialOf(id)) throw new Error(`No lesson for "${id}"`);
    const isNew = !pages.has(id);
    const page = addPage(id);
    if (page !== current) {
      if (current) current.node.hidden = true;
      page.node.hidden = false;
      current = page;
      // One book at a time: the tabs of another book close.
      for (const [other, old] of pages) {
        if (bookOf(other) === bookOf(id)) continue;
        if (unsaved.size > 0) save();
        old.destroy();
        pages.delete(other);
      }
      onShow?.(id);
    }
    if (isNew || at || !page.selected) page.goTo(at);
    showProgress();
    showTools();
  }

  function close(id: string): void {
    const ids = [...pages.keys()];
    if (ids.length === 1) return;
    save();
    if (pages.get(id) === current) {
      running?.abort();
      const at = ids.indexOf(id);
      open(ids[at + 1] ?? ids[at - 1]!);
    }
    pages.get(id)!.destroy();
    pages.delete(id);
    showTabs();
    tabs.querySelector<HTMLElement>("[aria-current]")?.focus();
  }

  function showTabs(): void {
    tabs.replaceChildren(...[...pages.values()].map((page) => {
      const { id, title } = page.lesson;
      const tab = element("button", "jq-file-tab", icon(FileCode), fileName({ title }));
      tab.type = "button";
      if (page === current) tab.setAttribute("aria-current", "page");
      tab.addEventListener("click", () => open(id));
      if (pages.size === 1) return element("div", "", tab);
      return element("div", "", tab, button({ icon: X, label: `Close ${title}`, iconOnly: true, onClick: () => close(id) }));
    }));
  }

  function showProgress(): void {
    current.update();
    showTabs();
    const { lesson } = current;
    const book = bookOf(lesson.id);
    const back = element("button", "jq-link", home.label);
    back.type = "button";
    back.addEventListener("click", () => {
      save();
      home.onClick();
    });
    const here = element("span", "", book.label);
    here.setAttribute("aria-current", "page");
    crumbs.replaceChildren(back, " / ", here);
    bookTitle.replaceChildren(element("span", "", `${book.label}: ${book.title}`), element("small", "", `${progress.bookPercent(book.id)}%`));
    showFiles(book);
    shelf.replaceChildren(...otherBooks(book));
  }

  /** The chapters of a book as folders. The last one is the milestone. */
  function showFiles(book: Book): void {
    const { milestone } = book;
    const done = progress.isMilestoneDone(milestone.id);

    const file = (item: HTMLButtonElement, title: string, disabled: boolean) => {
      item.type = "button";
      item.title = title;
      item.disabled = disabled;
      return element("li", "", item);
    };
    const folder = (number: string, title: string, about: string, inside: HTMLElement[], kind = "") => {
      const key = `${book.id} ${title}`;
      const isOpen = !closedFolders.has(key);
      const toggle = element("button", `jq-folder ${kind}`, icon(isOpen ? ChevronDown : ChevronRight), icon(isOpen ? FolderOpen : Folder),
        element("span", "", `${number} ${title}`.trim()), element("small", "", about));
      toggle.type = "button";
      toggle.dataset.chapter = key;
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.addEventListener("click", () => {
        if (!closedFolders.delete(key)) closedFolders.add(key);
        showFiles(book);
        files.querySelector<HTMLElement>(`[data-chapter="${key}"]`)!.focus();
      });
      return element("li", "", toggle, ...(isOpen ? [element("ul", "", ...inside)] : []));
    };

    const milestoneFile = () => {
      const { id, number, title, ready } = milestone;
      const item = element("button", "jq-file", icon(Gamepad2), element("b", "", number), element("span", "", fileName(milestone)),
        ...(done ? [icon(CircleCheck, "completed")] : []), element("small", "", !ready ? "soon" : `${progress.percent(id)}%`));
      if (id === current.lesson.id) item.setAttribute("aria-current", "page");
      item.addEventListener("click", () => open(id));
      return file(item, `The milestone: ${title}`, !ready);
    };

    files.replaceChildren(
      ...book.chapters.map(({ number, title, topics }) => folder(number, title, `${progress.percentOf(topics)}%`, topics.map((topic) => {
        const ready = lessons[topic.id] !== undefined;
        const state = progress.status(topic.id);
        const item = element("button", "jq-file", icon(FileCode), element("b", "", topic.number), element("span", "", fileName(topic)),
          ...(state === "completed" ? [icon(CircleCheck, state)] : []), element("small", "", !ready ? "soon" : `${progress.percent(topic.id)}%`));
        if (topic.id === current.lesson.id) item.setAttribute("aria-current", "page");
        item.addEventListener("click", () => open(topic.id));
        return file(item, ready ? `${topic.title}: ${state}` : `${topic.title}: coming soon`, !ready);
      }))),
      folder(milestone.chapter, milestone.title, "milestone", [
        milestoneFile(),
      ], "jq-milestone"),
    );
  }

  /** The ways to the previous and the next book. */
  function otherBooks(book: Book): HTMLElement[] {
    const at = course.indexOf(book);
    return ([["Next", course[at + 1]], ["Previous", course[at - 1]]] as const).flatMap(([way, other]) => {
      if (!other) return [];
      const name = `${other.label}: ${other.title}`;
      const first = progress.suggested(other.id) ?? topicsOf(other).find(({ id }) => lessons[id]);
      if (!first) return [element("p", "", `${way}: ${name}, which we haven't written yet.`)];
      const go = element("button", "jq-link", name);
      go.type = "button";
      go.addEventListener("click", () => open(first.id));
      return [element("p", "", `${way}: `, go)];
    });
  }

  const side = element("nav", "jq-notebook-side", bookTitle, files, shelf);
  side.setAttribute("aria-label", "Lessons");
  // On a narrow screen the files lie over the lesson, so there they start out hidden.
  let narrow: boolean | undefined;
  const fit = () => {
    const now = root.clientWidth < 700;
    if (now === narrow) return;
    narrow = now;
    side.hidden = now;
    root.toggleAttribute("data-narrow", now);
  };
  const sizes = new ResizeObserver(fit);
  const bar = element("div", "jq-notebook-bar",
    button({ icon: PanelLeft, label: "Files", hint: "Show or hide the files", iconOnly: true, onClick: () => (side.hidden = !side.hidden) }),
    element("i"), tools.save, tools.run, tools.stop, tools.reset, element("i"), autoFoldLabel, tools.foldAll, tools.openAll, element("i"), tools.hint, tools.explain, tools.guide, status);
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Notebook");
  const root = element("div", "jq-notebook wa-dark", crumbs,
    element("div", "jq-notebook-main", side, element("div", "jq-notebook-work", tabs, bar, main)), frames);

  root.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      save();
    } else if (event.key === "Enter" && event.shiftKey && current.selected?.node.contains(event.target as Node)) {
      event.preventDefault();
      event.stopPropagation();
      void run(current.selected, true);
    }
  }, { capture: true });
  const onLeave = () => void (unsaved.size > 0 && save());
  addEventListener("pagehide", onLeave);

  parent.append(root);
  fit(); // before a lesson opens, because it scrolls to its step at once
  sizes.observe(root);
  open(lessonId, step);

  return {
    open,
    destroy() {
      onLeave();
      clearTimeout(timer);
      running?.abort();
      removeEventListener("pagehide", onLeave);
      sizes.disconnect();
      for (const page of pages.values()) page.destroy();
      root.remove();
    },
  };
}

function remembered(): string | null {
  try {
    return localStorage.getItem(FOLD_KEY);
  } catch {
    return null; // the browser blocks storage
  }
}
