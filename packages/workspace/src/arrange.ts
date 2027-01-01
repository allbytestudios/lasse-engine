// Making, renaming, moving and deleting files in the list of files: its menu, names that are typed in place, and dragging.
import { around, lastOf, type Doubt, type Files } from "@lasse-engine/player";
import { element, icon } from "@lasse-engine/studio/src/parts";
import { choose } from "@lasse-engine/studio/src/ui";
import { Ellipsis, FilePlus, FolderPlus } from "lucide";
import type { Kind } from "./kinds";

export type MenuEntry = [label: string, act: (() => void) | undefined];

export interface ArrangerOptions {
  files: Files;
  kinds: readonly Kind[];
  /** The frame, as a place for questions. */
  node: HTMLElement;
  list: HTMLElement;
  menu(title: string, entries: MenuEntry[], by: HTMLElement): void;
  /** Tells something in the frame. `long` is for what has to be read with care. */
  say(message: string, long?: boolean): void;
  /** Opens a file in a tab. */
  open(path: string): void;
  /** Gives the keyboard to a row, by its path. */
  focus(path: string): void;
  /** Opens a folder in the list. */
  unfold(folder: string): void;
}

const inWords = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const named = (path: string) => (path === "" ? "the project itself" : path.replace(/\/$/, ""));

export function createArranger({ files, kinds, node, list, menu, say, open, focus, unfold }: ArrangerOptions) {
  const endings = kinds.map(({ ending }) => ending);
  /** Files have to open in a tab, and folders need no ending. */
  const problemWith = (path: string, moving?: string) => {
    const isFile = !path.endsWith("/"), problem = files.problemWith(path, moving);
    if (isFile && lastOf(path) !== "" && !endings.some((ending) => path.endsWith(ending))) return `The name needs one of these endings: ${endings.join(", ")}.`;
    return problem;
  };
  /** Says why a ready-made file stays where it is. Gives whether it does. */
  const stays = (path: string) => {
    const locked = files.isLocked(path);
    if (locked) say(path.endsWith("/") ? `${lastOf(path)} has ready-made files in it, so it stays where it is.` : `${lastOf(path)} is ready-made, so it stays where it is. Edit anyway, in its menu, unlocks it.`);
    return locked;
  };
  const failed = (error: unknown) => say(error instanceof Error ? error.message : String(error), true);

  // --- Names

  /** Lets someone type a name right in the list. `check` says what is wrong with it. */
  function askName(place: HTMLElement, instead: HTMLElement | undefined, label: string, value: string, check: (name: string) => string | undefined, done: (name: string) => void): void {
    const input = element("input", "ws-naming"), problem = element("p", "ws-naming-problem"), row = element("li", "", input, problem);
    input.value = value;
    input.spellcheck = false;
    input.autocapitalize = "off";
    input.setAttribute("aria-label", label);
    problem.setAttribute("role", "alert");
    if (instead) instead.hidden = true;
    place.insertBefore(row, instead ?? place.firstChild);
    let over = false;
    const end = (name?: string) => {
      if (over) return;
      over = true;
      row.remove();
      if (instead) instead.hidden = false;
      if (name !== undefined) done(name);
    };
    const look = () => {
      const wrong = input.value === value ? undefined : check(input.value.trim());
      input.setAttribute("aria-invalid", String(wrong !== undefined));
      problem.textContent = wrong ?? "";
      return wrong;
    };
    input.addEventListener("input", look);
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        end();
        instead?.querySelector<HTMLElement>(".ws-row")?.focus();
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (input.value.trim() === value) {
          end();
          instead?.querySelector<HTMLElement>(".ws-row")?.focus();
        } else if (look() === undefined) end(input.value.trim());
      }
    });
    // Clicking somewhere else takes a name that is right, and forgets one that isn't.
    input.addEventListener("blur", () => end(input.value.trim() !== value && look() === undefined ? input.value.trim() : undefined));
    input.focus();
    const dot = value.lastIndexOf(".");
    input.setSelectionRange(0, dot > 0 ? dot : value.length);
  }

  const rowsIn = (folder: string) => (folder === "" ? list.querySelector<HTMLElement>(":scope > ul")! : list.querySelector<HTMLElement>(`li[data-path="${CSS.escape(folder)}"] > ul`)!);
  const rowOf = (path: string) => list.querySelector<HTMLElement>(`li[data-path="${CSS.escape(path)}"]`)!;

  function make(folder: string, isFolder: boolean): void {
    if (folder !== "") unfold(folder);
    const end = isFolder ? "/" : "";
    askName(rowsIn(folder), undefined, isFolder ? "Name of the new folder" : "Name of the new file", "", (name) => problemWith(`${folder}${name}${end}`), (name) => {
      const path = `${folder}${name}${end}`;
      try {
        if (isFolder) {
          files.makeFolder(path);
          unfold(path);
          return focus(path);
        }
        files.make(path, kinds.find(({ ending }) => path.endsWith(ending))!.fresh?.(lastOf(path).replace(/\.[^.]*$/, "")) ?? "");
        open(path);
      } catch (error) {
        failed(error);
      }
    });
  }

  function rename(path: string): void {
    if (stays(path)) return;
    const row = rowOf(path), folder = around(path), end = path.endsWith("/") ? "/" : "";
    askName(row.parentElement!, row, `New name for ${lastOf(path)}`, lastOf(path), (name) => problemWith(`${folder}${name}${end}`, path), (name) => void move(path, `${folder}${name}${end}`));
  }

  // --- Moving

  async function move(from: string, to: string): Promise<void> {
    try {
      const { changed, doubts } = await files.move(from, to), others = changed.filter((one) => one !== to);
      focus(to);
      if (around(from) !== around(to)) unfold(around(to));
      const news = others.length === 0 ? "" : `${inWords(others)} ${others.length === 1 ? "names" : "name"} it, and ${others.length === 1 ? "was" : "were"} changed too.`;
      say([news, doubtful(doubts)].filter(Boolean).join(" ") || `${lastOf(from) === lastOf(to) ? "Moved" : "Renamed"}.`, doubts.length > 0);
    } catch (error) {
      failed(error);
    }
  }
  function doubtful(doubts: readonly Doubt[]): string {
    if (doubts.length === 0) return "";
    const some = doubts.slice(0, 3).map(({ path, line, text }) => `${path}, line ${line} ("${text}")`);
    return `Have a look at ${inWords(doubts.length > 3 ? [...some, `${doubts.length - 3} more`] : some)}: that may still be the old name.`;
  }

  function chooseFolder(path: string, by: HTMLElement): void {
    const fits = ["", ...files.folders].filter((folder) => folder !== around(path) && problemWith(`${folder}${lastOf(path)}${path.endsWith("/") ? "/" : ""}`, path) === undefined);
    if (fits.length === 0) return say("There is no other folder that it can go to. Make one first.");
    menu(`Move ${lastOf(path)} to`, fits.map((folder) => [named(folder), () => void moveInto(path, folder)]), by);
  }
  function moveInto(path: string, folder: string): Promise<void> | void {
    const to = `${folder}${lastOf(path)}${path.endsWith("/") ? "/" : ""}`, problem = to === path ? undefined : problemWith(to, path);
    if (problem !== undefined) return say(problem);
    if (to !== path) return move(path, to);
  }

  // --- Deleting

  async function remove(path: string): Promise<void> {
    if (stays(path)) return;
    try {
      const isFolder = path.endsWith("/"), gone = files.all.filter((one) => one.path === path || (isFolder && one.path.startsWith(path)));
      if (gone.length === files.all.length) return say("A project needs at least one file.");
      if (gone.length > 0) {
        const uses = [...new Set((await files.usesOf(path)).map((one) => `${one.path}, line ${one.line}`))], mine = gone.filter(({ key }) => key.startsWith("//")).length, place = element("div", "wa-dark");
        const text = [
          isFolder ? `${gone.length === 1 ? "One file is" : `${gone.length} files are`} in it: ${inWords(gone.slice(0, 5).map((one) => one.path.slice(path.length)).concat(gone.length > 5 ? [`${gone.length - 5} more`] : []))}.` : "",
          uses.length === 0 ? "" : `It is still used in ${inWords(uses.length > 3 ? [...uses.slice(0, 3), `${uses.length - 3} more places`] : uses)}.`,
          mine === 0 ? "" : mine === gone.length ? "It can't be brought back." : "The files that you made can't be brought back.",
        ].filter(Boolean).join(" ");
        node.append(place);
        const answer = await choose(place, `Delete ${lastOf(path)}?`, text, [{ value: "yes", label: "Delete", variant: "danger" }]);
        place.remove();
        if (answer !== "yes") return focus(path);
      }
      files.remove(path);
      focus(around(path));
    } catch (error) {
      failed(error);
    }
  }

  // --- What the list shows for it

  function openMenu(path: string, by: HTMLElement): void {
    const isFolder = path.endsWith("/"), free = (act: () => void) => (files.isLocked(path) ? undefined : act);
    menu(lastOf(path), [
      ...(isFolder ? [["New file", () => make(path, false)], ["New folder", () => make(path, true)]] satisfies MenuEntry[] : []),
      ...(!isFolder && files.isLocked(path) ? [["Edit anyway", () => { files.unlock(path); open(path); }]] satisfies MenuEntry[] : []),
      ["Rename", free(() => rename(path))], ["Move to…", free(() => chooseFolder(path, by))], ["Delete", free(() => void remove(path))],
    ], by);
  }

  let carried: string | undefined;
  const clear = () => { for (const one of [list, ...list.querySelectorAll("[data-over]")]) one.removeAttribute("data-over"); };
  /** The folder under the mouse, also when it is over a file in it. */
  const folderAt = (event: DragEvent) => {
    const path = (event.target as Element).closest<HTMLElement>("li[data-path]")?.dataset.path ?? "";
    return path.endsWith("/") ? path : around(path);
  };
  list.addEventListener("dragover", (event) => {
    if (carried === undefined) return;
    clear();
    const folder = folderAt(event);
    if (folder === around(carried) || (carried.endsWith("/") && folder.startsWith(carried))) return;
    event.preventDefault();
    (folder === "" ? list : rowOf(folder)).setAttribute("data-over", "");
  });
  list.addEventListener("dragleave", (event) => { if (!list.contains(event.relatedTarget as Node | null)) clear(); });
  list.addEventListener("drop", (event) => {
    if (carried === undefined) return;
    event.preventDefault();
    const path = carried;
    carried = undefined;
    clear();
    void moveInto(path, folderAt(event));
  });

  return {
    /** The buttons next to the title of the project. */
    buttons: ([["New file", FilePlus, false], ["New folder", FolderPlus, true]] as const).map(([label, sign, isFolder]) => {
      const one = element("button", "ws-icon", icon(sign, label));
      one.type = "button";
      one.title = `${label}. A / in its name puts it into a folder, such as animals/bear`;
      one.addEventListener("click", () => make("", isFolder));
      return one;
    }),
    /** Lets a row be renamed, moved and deleted. */
    equip(item: HTMLElement, row: HTMLElement, path: string): void {
      item.dataset.path = path;
      const more = element("button", "ws-icon ws-row-more", icon(Ellipsis, "More"));
      more.type = "button";
      more.title = "Rename, move or delete";
      more.tabIndex = -1; // the keyboard has Shift+F10, F2 and Delete
      more.setAttribute("aria-haspopup", "menu");
      more.addEventListener("click", () => openMenu(path, more));
      row.after(more);
      row.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openMenu(path, row);
      });
      row.addEventListener("keydown", (event) => {
        if (event.key === "F2") rename(path);
        else if (event.key === "Delete") void remove(path);
        else return;
        event.preventDefault();
      });
      row.draggable = !files.isLocked(path);
      row.addEventListener("dragstart", (event) => {
        carried = path;
        event.dataTransfer!.setData("text/plain", lastOf(path));
        event.dataTransfer!.effectAllowed = "move";
      });
      row.addEventListener("dragend", () => {
        carried = undefined;
        clear();
      });
    },
  };
}
