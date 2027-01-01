import type { Files } from "@lasse-engine/player";
import { element, icon } from "@lasse-engine/studio/src/parts";
import { type IconNode, ArrowUpRight, ChevronRight, CircleCheck, Ellipsis, Folder, LockKeyhole, LockOpen, PanelLeft, X } from "lucide";
import { createArranger, type MenuEntry } from "./arrange";
import { kindOf, type Done, type FileView, type Kind } from "./kinds";
import { allTabs, beside, closed, fitted, foldersOf, layoutOf, MOST_SPLITS, moved, opened, remembered, resized, splitWith, type Layout, type Target } from "./layout";
import { arrangedAs, byRealNames, givenIn, placesIn, resolve, type Place, type Project, type ProjectEntry, type ProjectFile, type ProjectFolder } from "./project";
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
  /** The files of the project, when they can move. In a project that shows real names, people can then make, rename, move and delete them in the list. */
  files?: Files;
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
  /** Buttons below the list of files, for what is about the whole project. */
  actions?: readonly { label: string; hint?: string; icon: IconNode; /** Gets the frame, as a place for a question. */ onClick(node: HTMLElement): void }[];
  /** A name to remember the open tabs under, in this browser. Without it they are forgotten. */
  remember?: string;
  /** Another file is in front, or another place in it was asked for, so that a page can change its address and title. */
  onShow?(shown: Shown): void;
}

export interface Workspace {
  readonly node: HTMLElement;
  /** Shows a file in a tab. Gives false when the project doesn't have it. */
  show(id: string, at?: string): boolean;
  /** The ids of the open files, in the order of their tabs, from the left split to the right one. */
  readonly tabs: readonly string[];
  setProgress(id: string, done: Done): void;
  destroy(): void;
}

interface Tab {
  box: HTMLElement;
  button: HTMLButtonElement;
  cross: HTMLButtonElement;
  panel: HTMLElement;
  /** Someone closed it. What is still loading for it isn't shown any more. */
  gone: boolean;
  /** Whether loading has begun. */
  begun: boolean;
  view?: FileView;
  /** What `view` was opened as. */
  kind?: Kind;
  /** It gets the keyboard as soon as it is open. */
  eager?: boolean;
  /** A place that was asked for while it was loading. */
  at?: string | undefined;
  scroll: number;
}

let count = 0;

/** Shows a project inside `parent`, which needs a height. */
export function mountWorkspace(parent: HTMLElement, options: WorkspaceOptions): Workspace {
  const { kinds, home, files } = options, readyMade = new Set(givenIn(options.project));
  if (files) for (const { key, path } of files.all) if (readyMade.has(key) && !files.isGiven(path)) throw new Error("the project has ready-made files, so Files.start needs `given: givenIn(project)`");
  /** The project as it is now, and its files by id and by path. */
  function readNow() {
    const now = files ? arrangedAs(options.project, files.all) : options.project, project = now.names === "files" ? byRealNames(now, files?.folders) : now;
    const places = new Map(placesIn(project).map((place) => [place.file.id, place])), there = [...places.values()].filter(({ file }) => file.path !== undefined);
    for (const { file } of there) if (!kindOf(file, kinds)) throw new Error(`nothing here can open ${file.path}`);
    if (there.length === 0) throw new Error(`the project ${JSON.stringify(project.title)} has no files to open`);
    // The page around it gets the files as they are in its own list.
    return { project, places, there, given: new Map(placesIn(now).map(({ file }) => [file.id, file])), byPath: new Map(there.map(({ file }) => [file.path!, file.id])) };
  }
  let { project, places, there, given, byPath } = readNow();
  const onShow = options.onShow && (({ file, ...more }: Shown) => options.onShow!({ file: given.get(file.id)!, ...more }));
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
  /** The rows of tabs, one above each split. */
  const strips = element("div", "ws-strips");
  // On a narrow screen a list to choose from takes the place of the tabs.
  const chooser = element("select", "ws-chooser");
  chooser.setAttribute("aria-label", "Open files");
  chooser.addEventListener("change", () => show(chooser.value));
  const panels = element("div", "ws-panels"), drop = element("div", "ws-drop"), work = element("div", "ws-work", strips, chooser, panels);
  drop.hidden = true;
  panels.append(drop);
  const node = element("div", "ws", top, element("div", "ws-body", list, work));
  let started = false;

  // --- The list of files

  const rows = new Map<string, { row: HTMLElement; sign: HTMLElement }>(), folders = new Map<ProjectFolder, (open: boolean) => void>();
  const nameOf = ({ number, title }: ProjectEntry) => [...(number === undefined ? [] : [element("span", "ws-number", number), " "]), title];

  /** Whether a file is ready-made, and if it is locked. A folder is as the files in it, if all are the same. */
  function lockOf(entry: ProjectEntry): "locked" | "unlocked" | undefined {
    if ("files" in entry) {
      const all = new Set(placesIn(entry).map(({ file }) => lockOf(file)));
      return all.size === 1 && all.has("locked") ? "locked" : undefined;
    }
    if (entry.path === undefined || !(files ? files.isGiven(entry.path) : readyMade.has(entry.path))) return undefined;
    return files && !files.isLocked(entry.path) ? "unlocked" : "locked";
  }
  const lockSign = (entry: ProjectEntry, silent = false) => {
    const lock = lockOf(entry);
    return lock === undefined ? [] : [element("span", "ws-lock-sign", icon(lock === "locked" ? LockKeyhole : LockOpen, silent ? undefined : lock === "locked" ? "Ready-made" : "Ready-made, unlocked"))];
  };

  function listOf(entries: ProjectEntry[]): HTMLElement {
    const items = element("ul");
    for (const entry of entries) {
      const parts = "files" in entry ? folderRow(entry) : [fileRow(entry)], item = element("li", "", ...parts), path = "files" in entry ? entry.id : entry.path;
      if (path !== undefined) arranger?.equip(item, parts[0]!, path);
      items.append(item);
    }
    return items;
  }
  function folderRow(folder: ProjectFolder): HTMLElement[] {
    const row = element("button", "ws-row", icon(ChevronRight), icon(Folder), element("span", "ws-name", ...nameOf(folder)), ...lockSign(folder)), inside = listOf(folder.files);
    row.type = "button";
    row.toggleAttribute("data-given", lockOf(folder) === "locked");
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
    const row = element("button", "ws-row", icon(leaves ? ArrowUpRight : kind!.icon), element("span", "ws-name", ...nameOf(file)), ...(file.note === undefined ? [] : [element("span", "ws-note", file.note)]), ...lockSign(file), sign);
    row.type = "button";
    row.toggleAttribute("data-given", lockOf(file) === "locked");
    row.addEventListener("click", () => {
      if (leaves) return onLink(given.get(file.id)!);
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
  function say(message: string, long = false): void {
    clearTimeout(silence);
    news.textContent = message;
    silence = setTimeout(() => (news.textContent = ""), long ? 20_000 : 6000);
  }

  // --- Tabs

  function createTab(id: string): Tab {
    const { file } = places.get(id)!;
    const button = element("button", "ws-tab-name"), cross = element("button", "ws-icon");
    button.type = cross.type = "button";
    button.id = `${unique}-tab-${++made}`;
    button.setAttribute("role", "tab");
    button.addEventListener("click", () => {
      show(id);
      tabs.get(id)?.view?.focus?.();
    });
    button.addEventListener("keydown", (event) => {
      const { tabs: mine } = seen().splits[splitWith(seen(), id)]!, at = mine.indexOf(id), last = mine.length - 1;
      const to = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key];
      if (event.key === "Delete" && allTabs(layout).length > 1) {
        close(id);
        tabs.get(layout.splits[layout.active]!.front)!.button.focus();
      } else if (to === undefined) return;
      else {
        show(mine[to]!);
        tabs.get(mine[to]!)!.button.focus();
      }
      event.preventDefault();
    });
    cross.tabIndex = -1; // the Delete key does the same, and the arrows go from tab to tab
    cross.addEventListener("click", () => close(id));
    const box = element("div", "ws-tab", button, cross), panel = element("section", "ws-panel");
    box.setAttribute("role", "presentation");
    box.draggable = true;
    box.addEventListener("dragstart", (event) => {
      dragged = id;
      event.dataTransfer!.setData("text/plain", places.get(id)!.file.title);
      event.dataTransfer!.effectAllowed = "move";
      // A moment later, or the browser ends the drag because the page changed under it. Scenes would swallow it otherwise.
      setTimeout(() => node.toggleAttribute("data-dragging", dragged !== undefined));
    });
    box.addEventListener("dragend", endDrag);
    box.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openMenu(id, button);
    });
    panel.id = `${button.id}-panel`;
    panel.tabIndex = -1;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.setAttribute("aria-controls", panel.id);
    // Whoever works in a split opens the next file there.
    const use = () => {
      const at = splitWith(layout, id);
      if (at < 0 || at === layout.active || layout.splits[at]!.front !== id) return;
      layout = { ...layout, active: at };
      showPlace(places.get(id)!);
      keep();
      onShow?.({ file: places.get(id)!.file });
    };
    panel.addEventListener("pointerdown", use);
    panel.addEventListener("focusin", use);
    panels.append(panel);
    const tab: Tab = { box, button, cross, panel, gone: false, begun: false, scroll: 0 };
    nameTab(tab, file);
    return tab;
  }

  function nameTab({ box, button, cross }: Tab, file: ProjectFile): void {
    box.toggleAttribute("data-given", lockOf(file) === "locked");
    // Two files with the same name are told apart by their folders.
    const twin = project.names === "files" && there.some((one) => one.file !== file && one.file.title === file.title);
    button.replaceChildren(...nameOf(file), ...(twin ? [" ", element("span", "ws-note", file.path!.slice(0, -file.title.length).replace(/\/$/, "") || "/")] : []), ...lockSign(file, true));
    button.title = `${file.path!}${lockOf(file) === undefined ? "" : " (ready-made)"}`;
    cross.replaceChildren(icon(X, `Close ${file.title}`));
  }

  async function fill(id: string, tab: Tab): Promise<void> {
    const { file } = places.get(id)!;
    tab.begun = true;
    const wait = element("p", "ws-wait", "Opening…");
    wait.setAttribute("role", "status");
    tab.panel.replaceChildren(wait);
    const idOf = (path: string) => {
      const from = places.get(id)!.file.path!, whole = path.startsWith("/");
      if (files && path !== "") return byPath.get((whole ? files.find(path.slice(1)) : files.find(path, from, { first: true })) ?? "");
      const to = path === "" ? from : whole ? path.slice(1) : resolve(from, path);
      return to === undefined ? undefined : byPath.get(to);
    };
    try {
      const source = await options.load(given.get(id)!);
      if (tab.gone) return;
      const inside = element("div"), { at } = tab;
      tab.panel.append(inside);
      const kind = (tab.kind = kindOf(file, kinds)!), view = await kind.open(inside, source, {
        file, at,
        hasFile: (path) => idOf(path) !== undefined,
        openFile: (path, name) => {
          const to = idOf(path);
          if (to !== undefined) return show(to, name);
          say(`${path} isn't in this project.`);
          return false;
        },
        openBeside: (path, name) => {
          const to = idOf(path);
          if (to === undefined) return false;
          if (room() === 1) return show(to, name);
          layout = beside(layout, to, id, room());
          const other = tabs.get(to);
          if (other?.view && name !== undefined) other.view.goTo?.(name);
          showTabs();
          if (name !== undefined && !other?.view) tabs.get(to)!.at = name;
          keep();
          return true;
        },
        onProgress: ({ passed, total }) => setProgress(id, { passed, total }),
      });
      wait.remove();
      if (tab.gone) return view.destroy();
      tab.view = view;
      // It was moved while it was opening.
      const now = places.get(id)!.file;
      if (now.path !== file.path) view.moved?.(now);
      if (tab.at !== undefined && tab.at !== at) view.goTo?.(tab.at);
      if (tab.eager) view.focus?.();
      tab.eager = false;
    } catch (error) {
      if (tab.gone) return;
      const again = element("button", "ws-again", "Try again");
      again.type = "button";
      again.addEventListener("click", () => void fill(id, tab));
      const message = element("p", "", "This file couldn't be opened.");
      message.setAttribute("role", "alert");
      tab.panel.replaceChildren(element("div", "ws-wait", message, again));
      console.warn(`${file.path} couldn't be opened`, error);
    }
  }

  function close(id: string): void {
    const tab = tabs.get(id);
    if (!tab || allTabs(layout).length === 1) return; // one file always stays open
    const before = inFront();
    layout = closed(layout, id);
    discard(id);
    showTabs();
    keep();
    const now = inFront();
    if (now === before) return;
    showPlace(places.get(now)!);
    onShow?.({ file: places.get(now)!.file });
  }

  /** Ends what is in a tab that isn't in the layout any more. */
  function discard(id: string): void {
    const tab = tabs.get(id)!;
    tab.gone = true;
    tab.view?.destroy();
    tab.box.remove();
    tab.panel.remove();
    tabs.delete(id);
  }

  /** The layout as there is room for it now. */
  const room = () => (node.clientWidth === 0 ? MOST_SPLITS : node.clientWidth < NARROW ? 1 : node.clientWidth < WIDE ? 2 : MOST_SPLITS);
  const seen = () => fitted(layout, room());
  const inFront = () => layout.splits[layout.active]!.front;

  function show(id: string, at?: string): boolean {
    const place = places.get(id);
    if (!place || place.file.path === undefined) return false;
    const before = layout.splits.length === 0 ? undefined : inFront();
    layout = opened(layout, id);
    showTabs();
    const tab = tabs.get(id)!;
    if (at !== undefined) {
      tab.at = at;
      tab.view?.goTo?.(at);
    }
    showPlace(place);
    keep();
    if (before !== id || at !== undefined || !started) onShow?.({ file: place.file, ...(at !== undefined && { at }) });
    return true;
  }

  /** Brings the page in line with the layout. */
  function showTabs(): void {
    for (const id of allTabs(layout)) if (!tabs.has(id)) tabs.set(id, createTab(id));
    const { splits } = seen();
    while (strips.querySelectorAll(".ws-tabs").length < splits.length) strips.append(createStrip());
    const rows = [...strips.querySelectorAll<HTMLElement>(".ws-strip")];
    for (const row of rows.splice(splits.length)) row.remove();
    for (const bar of panels.querySelectorAll(".ws-divider")) if (Number((bar as HTMLElement).dataset.at) >= splits.length - 1) bar.remove();
    for (const tab of tabs.values()) if (!tab.panel.hidden) tab.scroll = tab.panel.scrollTop;
    let left = 0;
    for (const [i, { tabs: mine, front, size }] of splits.entries()) {
      const row = rows[i]!, strip = row.firstElementChild!;
      strip.setAttribute("aria-label", splits.length === 1 ? "Open files" : `Open files, split ${i + 1}`);
      row.style.width = `${size * 100}%`;
      // Only what isn't in its place moves, so the keyboard stays where it is.
      for (const [at, id] of mine.entries()) {
        const { box, button, panel, scroll } = tabs.get(id)!, isFront = id === front;
        if (strip.children[at] !== box) strip.insertBefore(box, strip.children[at] ?? null);
        button.setAttribute("aria-selected", String(isFront));
        button.tabIndex = isFront ? 0 : -1;
        // A panel never moves to another place in the page, because that would start a running scene again. Only where it is shown changes.
        panel.style.left = `${left * 100}%`;
        panel.style.width = `${size * 100}%`;
        const was = panel.hidden;
        panel.hidden = !isFront;
        if (was && isFront) panel.scrollTop = scroll;
      }
      left += size;
      if (i < splits.length - 1) placeDivider(i, left);
      tabs.get(front)!.box.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    node.toggleAttribute("data-one", allTabs(layout).length === 1);
    chooser.replaceChildren(...allTabs(layout).map((id) => new Option(places.get(id)!.file.title, id, false, id === inFront())));
    for (const { front } of splits) {
      const tab = tabs.get(front)!;
      // After the page was told what is in front.
      queueMicrotask(() => { if (!tab.begun && !tab.gone) void fill(front, tab); });
    }
  }

  function createStrip(): HTMLElement {
    const strip = element("div", "ws-tabs"), more = element("button", "ws-icon ws-more", icon(Ellipsis, "Move or close this tab"));
    strip.setAttribute("role", "tablist");
    more.type = "button";
    more.title = "Move or close the tab in front";
    more.setAttribute("aria-haspopup", "menu");
    const row = element("div", "ws-strip", strip, more), mine = () => [...strips.querySelectorAll(".ws-strip")].indexOf(row);
    more.addEventListener("click", () => openMenu(seen().splits[mine()]!.front, more));
    row.addEventListener("dragover", (event) => {
      if (dragged === undefined) return;
      event.preventDefault();
      const next = [...strip.children].find((box) => {
        const { left, width } = box.getBoundingClientRect();
        return event.clientX < left + width / 2;
      });
      target = { split: mine(), before: [...tabs].find(([, { box }]) => box === next)?.[0] };
      for (const { box } of tabs.values()) box.toggleAttribute("data-before", box === next);
      drop.hidden = true;
      row.toggleAttribute("data-over", next === undefined);
    });
    row.addEventListener("dragleave", () => row.removeAttribute("data-over"));
    row.addEventListener("drop", dropTab);
    return row;
  }

  // --- Moving tabs

  let dragged: string | undefined, target: Target | undefined;
  panels.addEventListener("dragover", (event) => {
    if (dragged === undefined) return;
    event.preventDefault();
    const box = panels.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, { splits } = seen();
    let left = 0, at = 0;
    while (at < splits.length - 1 && x >= left + splits[at]!.size) left += splits[at++]!.size;
    const { size, tabs: mine } = splits[at]!, part = (x - left) / size;
    // At an edge there is a new split, if there is room for one.
    const free = splits.length < room() && !(mine.length === 1 && mine[0] === dragged), side = !free ? undefined : part < 0.3 ? 0 : part > 0.7 ? 1 : undefined;
    target = side === undefined ? { split: at } : { at: at + side };
    for (const tab of tabs.values()) tab.box.removeAttribute("data-before");
    drop.hidden = false;
    drop.style.left = `${(left + (side === 1 ? size / 2 : 0)) * 100}%`;
    drop.style.width = `${(side === undefined ? size : size / 2) * 100}%`;
  });
  panels.addEventListener("drop", dropTab);
  function dropTab(event: DragEvent): void {
    event.preventDefault();
    const id = dragged, to = target;
    endDrag();
    if (id !== undefined && to) move(id, to);
  }
  function endDrag(): void {
    dragged = target = undefined;
    drop.hidden = true;
    node.removeAttribute("data-dragging");
    for (const marked of node.querySelectorAll("[data-before], [data-over]")) for (const name of ["data-before", "data-over"]) marked.removeAttribute(name);
  }

  /** Moves a tab to a place as it is seen now. */
  function move(id: string, to: Target): void {
    layout = moved(seen(), id, to, room());
    showTabs();
    showPlace(places.get(inFront())!);
    keep();
    onShow?.({ file: places.get(inFront())!.file });
  }

  let closeMenu = () => {};
  /** The same without a mouse. */
  function openMenu(id: string, by: HTMLElement): void {
    const { splits } = seen(), at = splitWith(seen(), id), alone = splits[at]!.tabs.length === 1, more = splits.length < room() && !alone;
    const side = (label: string, near: number, fresh: number): MenuEntry =>
      [label, splits[near] ? () => move(id, { split: near }) : more ? () => move(id, { at: fresh }) : undefined];
    const entries: MenuEntry[] = [
      side("Move left", at - 1, at), side("Move right", at + 1, at + 1),
      ["New split", more ? () => move(id, { at: at + 1 }) : undefined],
      ["Close", allTabs(layout).length > 1 ? () => close(id) : undefined],
    ];
    popMenu(places.get(id)!.file.title, entries, by, () => tabs.get(tabs.has(id) ? id : inFront())!.button.focus());
  }

  /** A menu below something that was clicked. `after` comes after a choice. */
  function popMenu(title: string, entries: readonly MenuEntry[], by: HTMLElement, after = () => {}): void {
    closeMenu();
    const menu = element("div", "ws-menu", ...entries.map(([label, act]) => {
      const entry = element("button", "", label);
      entry.type = "button";
      entry.setAttribute("role", "menuitem");
      entry.disabled = act === undefined;
      entry.addEventListener("click", () => {
        closeMenu();
        act!();
        after();
      });
      return entry;
    }));
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", title);
    const around = node.getBoundingClientRect(), { left, bottom } = by.getBoundingClientRect();
    const outside = (event: Event) => { if (!menu.contains(event.target as Node)) closeMenu(); };
    menu.addEventListener("keydown", (event) => {
      const free = [...menu.querySelectorAll("button")].filter(({ disabled }) => !disabled), now = free.indexOf(document.activeElement as HTMLButtonElement);
      const to = { ArrowDown: now + 1, ArrowUp: now - 1 + free.length, Home: 0, End: free.length - 1 }[event.key];
      if (event.key === "Escape") {
        closeMenu();
        by.focus();
      } else if (event.key === "Tab") return closeMenu();
      else if (to === undefined) return;
      else free[to % free.length]!.focus();
      event.preventDefault();
      event.stopPropagation();
    });
    closeMenu = () => {
      closeMenu = () => {};
      removeEventListener("pointerdown", outside, true);
      removeEventListener("blur", closeMenu);
      menu.remove();
    };
    addEventListener("pointerdown", outside, true);
    node.append(menu);
    menu.style.top = `${Math.max(4, Math.min(bottom - around.top, node.clientHeight - menu.offsetHeight - 4))}px`;
    menu.style.left = `${Math.max(4, Math.min(left - around.left, node.clientWidth - menu.offsetWidth - 4))}px`;
    menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }

  /** The bar between two splits. It can be dragged, or moved with the arrow keys. */
  function placeDivider(at: number, place: number): void {
    let bar = panels.querySelector<HTMLElement>(`.ws-divider[data-at="${at}"]`);
    if (!bar) {
      const made = (bar = element("div", "ws-divider"));
      made.dataset.at = String(at);
      made.tabIndex = 0;
      made.setAttribute("role", "separator");
      made.setAttribute("aria-orientation", "vertical");
      made.setAttribute("aria-label", "Resize the splits");
      const resize = (to: number) => {
        layout = resized(seen(), at, to);
        showTabs();
        keep();
      };
      made.addEventListener("pointerdown", (event) => {
        made.setPointerCapture(event.pointerId);
        node.toggleAttribute("data-dragging", true);
      });
      made.addEventListener("lostpointercapture", () => node.removeAttribute("data-dragging"));
      made.addEventListener("pointermove", (event) => {
        if (!made.hasPointerCapture(event.pointerId)) return;
        const box = panels.getBoundingClientRect();
        resize((event.clientX - box.left) / box.width);
      });
      made.addEventListener("keydown", (event) => {
        const by = { ArrowLeft: -0.05, ArrowRight: 0.05 }[event.key];
        if (by === undefined) return;
        event.preventDefault();
        resize(Number(made.getAttribute("aria-valuenow")) / 100 + by);
      });
      panels.append(made);
    }
    bar.style.left = `${place * 100}%`;
    bar.setAttribute("aria-valuenow", String(Math.round(place * 100)));
  }

  function keep(): void {
    if (key !== undefined) write(key, JSON.stringify({ ...layout, folders: [...openFolders] }));
  }

  /** Where the file in front is: in the breadcrumbs and in the list. */
  function showPlace({ file, folders: inside }: Place, unfold = true): void {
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
    if (!unfold) return;
    for (const folder of inside) folders.get(folder)!(true);
    rows.get(file.id)!.row.scrollIntoView({ block: "nearest" });
  }

  function setProgress(id: string, now: Done): void {
    done.set(id, now);
    showDone(id);
  }

  /** The list, and what it needs to change. Only a project with real names can be arranged, because others show their own titles. */
  const arranger = files && project.names === "files" ? createArranger({
    files, kinds, node, list, say, menu: (title, entries, by) => popMenu(title, entries, by),
    open(path) {
      showFiles(false, true);
      const id = byPath.get(path)!;
      show(id);
      // It opens a moment later, and then gets the keyboard.
      const tab = tabs.get(id)!;
      tab.eager = true;
    },
    focus: (path) => (list.querySelector<HTMLElement>(`li[data-path="${CSS.escape(path)}"] > .ws-row`) ?? list.querySelector<HTMLElement>(".ws-row"))?.focus(),
    unfold(folder) {
      for (const [one, open] of folders) if (one.id !== undefined && folder.startsWith(one.id)) open(true);
      keep();
    },
  }) : undefined;
  const tree = element("div", "ws-tree");
  function drawList(): void {
    const { scrollTop } = list;
    rows.clear();
    folders.clear();
    const fresh = listOf(project.files);
    list.querySelector(":scope > ul")?.replaceWith(fresh);
    if (!fresh.isConnected) tree.replaceWith(fresh);
    for (const id of rows.keys()) showDone(id);
    list.scrollTop = scrollTop;
  }

  /** Files have moved, or are new, or gone. Each tab stays with its file. */
  const offs = files ? [files.on("arranged", readAgain), files.on("lock", readAgain)] : [];
  function readAgain(): void {
    const before = inFront();
    ({ project, places, there, given, byPath } = readNow());
    drawList();
    for (const [id, tab] of [...tabs]) {
      const file = places.get(id)?.file;
      if (file) {
        nameTab(tab, file);
        if (!tab.view) continue;
        if (tab.view.moved && tab.kind === kindOf(file, kinds)) tab.view.moved(file);
        else {
          tab.view.destroy();
          delete tab.view;
          tab.begun = false;
        }
        continue;
      }
      // Something always stays open.
      if (allTabs(layout).length === 1) layout = opened(layout, there.find((one) => one.file.id !== id)!.file.id);
      layout = closed(layout, id);
      discard(id);
    }
    // Some were remembered, and were never shown.
    for (const id of allTabs(layout)) if (!places.has(id)) layout = closed(layout, id);
    if (layout.splits.length === 0) layout = opened(layout, there[0]!.file.id);
    showTabs();
    keep();
    const now = places.get(inFront())!;
    showPlace(now, false);
    if (inFront() !== before) onShow?.({ file: now.file });
  }

  list.append(element("div", "ws-list-top", element("h2", "", project.title), ...(arranger?.buttons ?? [])), tree);
  drawList();
  for (const { label, hint, icon: sign, onClick } of options.actions ?? []) {
    const row = element("button", "ws-row ws-action", icon(sign), element("span", "ws-name", label));
    row.type = "button";
    if (hint !== undefined) row.title = hint;
    row.addEventListener("click", () => onClick(node));
    list.append(row);
  }
  parent.append(node);
  showFiles(!narrow());
  let wasNarrow = narrow(), hadRoom = room();
  const watch = new ResizeObserver(() => {
    if (room() !== hadRoom) {
      hadRoom = room();
      showTabs();
    }
    if (narrow() !== wasNarrow) showFiles(wasNarrow);
    wasNarrow = narrow();
  });
  watch.observe(node);

  if (layout.splits.length === 0) {
    const first = project.open ?? [], groups = (first.every((one) => typeof one === "string") ? [first] : first) as string[][];
    layout = groups.flat().length > 0 ? layoutOf(groups) : layoutOf([[there[0]!.file.id]]);
  }
  if (options.open === undefined || !show(options.open, options.at)) show(inFront());
  started = true;

  return {
    node, show, setProgress,
    get tabs() { return allTabs(layout); },
    destroy() {
      for (const off of offs) off();
      closeMenu();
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
/** From this width on there is room for three splits. */
const WIDE = 1100;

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
