import { element, icon } from "@jacquard-engine/studio/src/parts";
import { ArrowUpRight, ChevronRight, CircleCheck, Folder, PanelLeft, X } from "lucide";
import { kindOf, type Done, type FileView, type Kind } from "./kinds";
import { closed, foldersOf, opened, remembered, type Layout } from "./layout";
import { placesIn, resolve, type Place, type Project, type ProjectEntry, type ProjectFile, type ProjectFolder } from "./project";
import "./workspace.css";

/** What is in front now. */
export interface Shown {
  file: ProjectFile;
  /** The place in the file that someone asked for, by its name. */
  at?: string | undefined;
}

export interface WorkspaceOptions {
  project: Project;
  /** Gives the text of a file. It is asked when a file is shown for the first time, so a large project isn't loaded as a whole. */
  load(file: ProjectFile): Promise<string>;
  /** The sorts of files that can be opened. */
  kinds: readonly Kind[];
  /** The id of the file to show first. The tabs of the last visit stay behind it. */
  open?: string | undefined;
  /** A place in that file, by its name. */
  at?: string | undefined;
  /** The first breadcrumb, which leaves the project. */
  home?: { label: string; onClick(): void };
  /** Someone chose a file that has a `link` instead of a path. Without this, such files are only listed. */
  onLink?(file: ProjectFile): void;
  /** How much of each file is done, by id. The open files keep it up to date themselves. */
  progress?: Readonly<Record<string, Done>>;
  /** A name to remember the open tabs under, in this browser. Without it they are forgotten. */
  remember?: string;
  /** Another file is in front, or another place in it was asked for, so that a page can change its address and title. */
  onShow?(shown: Shown): void;
}

export interface Workspace {
  readonly node: HTMLElement;
  /** Shows a file in a tab. Gives false when the project doesn't have it. */
  show(id: string, at?: string): boolean;
  /** The ids of the open files, in the order of their tabs. */
  readonly tabs: readonly string[];
  setProgress(id: string, done: Done): void;
  destroy(): void;
}

interface Tab {
  box: HTMLElement;
  button: HTMLButtonElement;
  panel: HTMLElement;
  /** Someone closed it. What is still loading for it isn't shown any more. */
  gone: boolean;
  /** Whether loading has begun. */
  begun: boolean;
  view?: FileView;
  /** A place that was asked for while it was loading. */
  at?: string | undefined;
  scroll: number;
}

let count = 0;

/** Shows a project inside `parent`, which needs a height. */
export function mountWorkspace(parent: HTMLElement, options: WorkspaceOptions): Workspace {
  const { project, kinds, home, onShow } = options;
  const places = new Map(placesIn(project).map((place) => [place.file.id, place]));
  const there = [...places.values()].filter(({ file }) => file.path !== undefined);
  for (const { file } of there) if (!kindOf(file, kinds)) throw new Error(`nothing here can open ${file.path}`);
  if (there.length === 0) throw new Error(`the project ${JSON.stringify(project.title)} has no files to open`);
  const byPath = new Map(there.map(({ file }) => [file.path!, file.id]));
  const unique = `ws-${++count}`, key = options.remember === undefined ? undefined : keyOf(options.remember);
  let made = 0;
  const tabs = new Map<string, Tab>(), done = new Map(Object.entries(options.progress ?? {}));
  const kept = key === undefined ? null : read(key), openFolders = new Set(foldersOf(kept));
  let layout: Layout = remembered(kept, there.map(({ file }) => file.id));

  const filesButton = element("button", "ws-icon", icon(PanelLeft, "Files"));
  filesButton.type = "button";
  filesButton.title = "Show or hide the files";
  const crumbs = element("nav", "ws-crumbs");
  crumbs.setAttribute("aria-label", "Breadcrumbs");
  const news = element("p", "ws-news");
  news.setAttribute("role", "status");
  const top = element("header", "ws-top", filesButton, crumbs, news);
  const list = element("nav", "ws-files");
  list.id = `${unique}-files`;
  list.setAttribute("aria-label", "Files");
  filesButton.setAttribute("aria-controls", list.id);
  const strip = element("div", "ws-tabs");
  strip.setAttribute("role", "tablist");
  strip.setAttribute("aria-label", "Open files");
  // On a narrow screen a list to choose from takes the place of the tabs.
  const chooser = element("select", "ws-chooser");
  chooser.setAttribute("aria-label", "Open files");
  chooser.addEventListener("change", () => show(chooser.value));
  const panels = element("div", "ws-panels");
  const node = element("div", "ws", top, element("div", "ws-body", list, element("div", "ws-work", strip, chooser, panels)));

  // --- The list of files

  const rows = new Map<string, { row: HTMLElement; sign: HTMLElement }>(), folders = new Map<ProjectFolder, (open: boolean) => void>();
  const nameOf = ({ number, title }: ProjectEntry) => [...(number === undefined ? [] : [element("span", "ws-number", number), " "]), title];

  function listOf(entries: ProjectEntry[]): HTMLElement {
    const items = element("ul");
    for (const entry of entries) items.append(element("li", "", ...("files" in entry ? folderRow(entry) : [fileRow(entry)])));
    return items;
  }
  function folderRow(folder: ProjectFolder): HTMLElement[] {
    const row = element("button", "ws-row", icon(ChevronRight), icon(Folder), element("span", "ws-name", ...nameOf(folder))), inside = listOf(folder.files);
    row.type = "button";
    const open = (is: boolean) => {
      row.setAttribute("aria-expanded", String(is));
      inside.hidden = !is;
      if (folder.id !== undefined) openFolders[is ? "add" : "delete"](folder.id);
    };
    open(folder.id !== undefined && openFolders.has(folder.id));
    row.addEventListener("click", () => {
      open(inside.hidden === true);
      keep();
    });
    folders.set(folder, open);
    return [row, inside];
  }
  function fileRow(file: ProjectFile): HTMLElement {
    const sign = element("span", "ws-done"), kind = kindOf(file, kinds);
    const { onLink } = options, leaves = file.link !== undefined && onLink !== undefined;
    if (file.path === undefined && !leaves) return element("p", "ws-row ws-missing", element("span", "ws-name", ...nameOf(file)), element("span", "ws-note", file.note ?? "Not there yet"));
    const row = element("button", "ws-row", icon(leaves ? ArrowUpRight : kind!.icon), element("span", "ws-name", ...nameOf(file)), ...(file.note === undefined ? [] : [element("span", "ws-note", file.note)]), sign);
    row.type = "button";
    row.addEventListener("click", () => {
      if (leaves) return onLink(file);
      showFiles(false, true);
      show(file.id);
      tabs.get(file.id)?.panel.focus({ preventScroll: true });
    });
    rows.set(file.id, { row, sign });
    return row;
  }
  function showDone(id: string): void {
    const now = done.get(id), sign = rows.get(id)?.sign;
    if (!sign) return;
    sign.replaceChildren(...(!now || now.total === 0 || now.passed === 0 ? [] : now.passed >= now.total ? [icon(CircleCheck, "Done")] : [`${now.passed}/${now.total}`]));
    sign.classList.toggle("ws-all", now !== undefined && now.total > 0 && now.passed >= now.total);
  }

  /** On a narrow screen the list lies over the page. There it starts closed, and closes when a file is chosen. */
  const narrow = () => node.clientWidth > 0 && node.clientWidth < NARROW;
  function showFiles(open: boolean, onlyNarrow = false): void {
    if (onlyNarrow && !narrow()) return;
    node.dataset.files = open ? "open" : "closed";
    filesButton.setAttribute("aria-expanded", String(open));
  }
  filesButton.addEventListener("click", () => showFiles(node.dataset.files !== "open"));
  node.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && narrow() && node.dataset.files === "open") {
      showFiles(false);
      filesButton.focus();
    }
    // Everything is saved by itself. The browser would save the page.
    if (event.key === "s" && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) event.preventDefault();
  });

  let silence: ReturnType<typeof setTimeout> | undefined;
  function say(message: string): void {
    clearTimeout(silence);
    news.textContent = message;
    silence = setTimeout(() => (news.textContent = ""), 6000);
  }

  // --- Tabs

  function createTab(id: string): Tab {
    const { file } = places.get(id)!;
    const button = element("button", "ws-tab-name", ...nameOf(file)), cross = element("button", "ws-icon", icon(X, `Close ${file.title}`));
    button.type = cross.type = "button";
    button.id = `${unique}-tab-${++made}`;
    button.setAttribute("role", "tab");
    button.title = file.path!;
    button.addEventListener("click", () => show(id));
    button.addEventListener("keydown", (event) => {
      const at = layout.tabs.indexOf(id), last = layout.tabs.length - 1;
      const to = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key];
      if (event.key === "Delete" && layout.tabs.length > 1) close(id);
      else if (to === undefined) return;
      else show(layout.tabs[to]!);
      event.preventDefault();
      tabs.get(layout.front!)!.button.focus();
    });
    cross.tabIndex = -1; // the Delete key does the same, and the arrows go from tab to tab
    cross.addEventListener("click", () => close(id));
    const box = element("div", "ws-tab", button, cross), panel = element("section", "ws-panel");
    box.setAttribute("role", "presentation");
    panel.id = `${button.id}-panel`;
    panel.tabIndex = -1;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.setAttribute("aria-controls", panel.id);
    panels.append(panel);
    return { box, button, panel, gone: false, begun: false, scroll: 0 };
  }

  async function fill(id: string, tab: Tab): Promise<void> {
    const { file } = places.get(id)!, from = file.path!;
    tab.begun = true;
    const wait = element("p", "ws-wait", "Opening…");
    wait.setAttribute("role", "status");
    tab.panel.replaceChildren(wait);
    const idOf = (path: string) => {
      const to = path === "" ? from : resolve(from, path);
      return to === undefined ? undefined : byPath.get(to);
    };
    try {
      const source = await options.load(file);
      if (tab.gone) return;
      const inside = element("div"), { at } = tab;
      tab.panel.append(inside);
      const view = await kindOf(file, kinds)!.open(inside, source, {
        file, at,
        hasFile: (path) => idOf(path) !== undefined,
        openFile: (path, name) => {
          const to = idOf(path);
          if (to !== undefined) return show(to, name);
          say(`${path} isn't in this project.`);
          return false;
        },
        onProgress: ({ passed, total }) => setProgress(id, { passed, total }),
      });
      wait.remove();
      if (tab.gone) return view.destroy();
      tab.view = view;
      if (tab.at !== undefined && tab.at !== at) view.goTo?.(tab.at);
    } catch (error) {
      if (tab.gone) return;
      const again = element("button", "ws-again", "Try again");
      again.type = "button";
      again.addEventListener("click", () => void fill(id, tab));
      const message = element("p", "", "This file couldn't be opened.");
      message.setAttribute("role", "alert");
      tab.panel.replaceChildren(element("div", "ws-wait", message, again));
      console.warn(`${from} couldn't be opened`, error);
    }
  }

  function close(id: string): void {
    const tab = tabs.get(id);
    if (!tab || layout.tabs.length === 1) return; // one file always stays open
    const { front } = layout;
    layout = closed(layout, id);
    tab.gone = true;
    tab.view?.destroy();
    tab.box.remove();
    tab.panel.remove();
    tabs.delete(id);
    if (front === id) show(layout.front!);
    else {
      showTabs();
      keep();
    }
  }

  function show(id: string, at?: string): boolean {
    const place = places.get(id);
    if (!place || place.file.path === undefined) return false;
    const before = layout.front, last = before === undefined ? undefined : tabs.get(before);
    if (last && before !== id) last.scroll = last.panel.scrollTop;
    layout = opened(layout, id);
    showTabs();
    const tab = tabs.get(id)!;
    if (before !== id) tab.panel.scrollTop = tab.scroll;
    if (at !== undefined) {
      tab.at = at;
      tab.view?.goTo?.(at);
    }
    showPlace(place);
    keep();
    if (before !== id || at !== undefined || !started) onShow?.({ file: place.file, ...(at !== undefined && { at }) });
    if (!tab.begun) void fill(id, tab);
    return true;
  }

  function showTabs(): void {
    for (const id of layout.tabs) if (!tabs.has(id)) tabs.set(id, createTab(id));
    const all = layout.tabs.map((id) => tabs.get(id)!);
    // Only what isn't in its place moves, so the keyboard stays where it is.
    for (const [i, { box }] of all.entries()) if (strip.children[i] !== box) strip.insertBefore(box, strip.children[i] ?? null);
    for (const [id, { button, panel }] of tabs) {
      const front = id === layout.front;
      button.setAttribute("aria-selected", String(front));
      button.tabIndex = front ? 0 : -1;
      panel.hidden = !front;
    }
    node.toggleAttribute("data-one", layout.tabs.length === 1);
    chooser.replaceChildren(...layout.tabs.map((id) => new Option(places.get(id)!.file.title, id, false, id === layout.front)));
    tabs.get(layout.front!)?.box.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function keep(): void {
    if (key !== undefined) write(key, JSON.stringify({ ...layout, folders: [...openFolders] }));
  }

  /** Where the file in front is: in the breadcrumbs and in the list. */
  function showPlace({ file, folders: inside }: Place): void {
    const steps: (Node | string)[] = [];
    if (home) {
      const out = element("button", "ws-link", home.label);
      out.type = "button";
      out.addEventListener("click", () => home.onClick());
      steps.push(out);
    }
    const here = element("span", "", ...nameOf(file));
    here.setAttribute("aria-current", "page");
    for (const [i, one] of [project, ...inside].entries()) steps.push(element("span", i === 0 ? "ws-project" : "ws-middle", ...(i === 0 ? [project.title] : nameOf(one as ProjectFolder))));
    steps.push(here);
    crumbs.replaceChildren(element("ol", "", ...steps.map((step) => element("li", "", step))));
    for (const [id, { row }] of rows) {
      if (id === file.id) row.setAttribute("aria-current", "page");
      else row.removeAttribute("aria-current");
    }
    for (const folder of inside) folders.get(folder)!(true);
    rows.get(file.id)!.row.scrollIntoView({ block: "nearest" });
  }

  function setProgress(id: string, now: Done): void {
    done.set(id, now);
    showDone(id);
  }

  list.append(element("h2", "", project.title), listOf(project.files));
  for (const id of rows.keys()) showDone(id);
  parent.append(node);
  showFiles(!narrow());
  let wasNarrow = narrow();
  const watch = new ResizeObserver(() => {
    if (narrow() !== wasNarrow) showFiles(wasNarrow);
    wasNarrow = narrow();
  });
  watch.observe(node);

  let started = false;
  if (layout.tabs.length === 0) layout = { tabs: [...(project.open ?? [])], ...(project.open?.[0] !== undefined && { front: project.open[0] }) };
  if (options.open === undefined || !show(options.open, options.at)) show(layout.front ?? there[0]!.file.id);
  started = true;

  return {
    node, show, setProgress,
    get tabs() { return layout.tabs; },
    destroy() {
      watch.disconnect();
      clearTimeout(silence);
      for (const tab of tabs.values()) {
        tab.gone = true;
        tab.view?.destroy();
      }
      node.remove();
    },
  };
}

const keyOf = (name: string) => `workspace:${name}`;

/** Forgets the tabs and folders that were kept under a `remember` name, such as when a person is removed. Close the frame first, or it keeps them again. */
export function forgetWorkspace(name: string): void {
  try {
    localStorage.removeItem(keyOf(name));
  } catch { /* The browser blocks storage, so nothing is there. */ }
}

/** Under this width, one thing is shown at a time. The style sheet has the same number. */
const NARROW = 700;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // the browser blocks storage
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch { /* Not remembered next time. */ }
}
