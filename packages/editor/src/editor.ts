// The editor for sprite sheets, animations, objects with their shapes, and rooms.
import { cellSize } from "@lasse-engine/core";
import { openRecords, type Records } from "@lasse-engine/studio/src/records";
import { button, choose, element, icon } from "@lasse-engine/studio/src/ui";
import { ArrowLeft, Compass, DoorClosed, Download, FilePlus, Film, FolderOpen, Footprints, House, Image as ImageIcon, ImagePlus, Plus, Redo2, Shapes, Undo2, UserRound, X } from "lucide";
import { animationPanel, walkingSpeed } from "./animation-panel";
import { guessFeet, guessGrid, isEmptyCell, shareFeet } from "./cut";
import { askDirections, hasDirection } from "./directions";
import { door, isDoor } from "./doors";
import "./editor.css";
import { nameField } from "./fields";
import { readProject, writeProject } from "./file";
import { History } from "./history";
import { Pictures, readAsAddress, TYPES } from "./pictures";
import { addDirections, addSet, addSheet, cellOf, emptyProject, framesOf, freeName, putAnimation, removeSet, renameSet, scenesWith, splitName, type Project } from "./project";
import { sheetPanel } from "./sheet-panel";
import { objectPanel } from "./object-panel";
import { addObject, animatedThing, filledPart, guessBase, guessFeetCircle, person, thing } from "./objects";
import { openRoom, playRoom, walkingSet, type RoomOptions } from "./room";
import { roomPanel } from "./room-panel";
import { DRAGGED } from "./room-view";
import { isRoom, newRoom } from "./rooms";

export type Selection = { kind: "sheet"; name: string } | { kind: "set"; set: string } | { kind: "animation"; set: string; name: string } | { kind: "object"; name: string } | undefined;

/** What the panels may use. */
export interface Shared {
  readonly project: Project;
  readonly pictures: Pictures;
  /** Changes the project. Edits in the same group are one step to undo. `then` is what to show afterwards. */
  edit(change: (before: Project) => Project, group?: string, then?: Selection): void;
  endGroup(): void;
  say(message: string): void;
}

export interface Panel {
  readonly middle: HTMLElement;
  readonly side: HTMLElement;
  /** Shows the project as it is now. */
  refresh(): void;
  /** Plays or pauses. */
  toggle?(): void;
  destroy?(): void;
}

const SAVED = "editor/";
/** Frames up to this high are taken for pixel art, which stays sharp when it is enlarged. */
const PIXEL_ART = 128;
const NOT_ALL = "Walking needs all eight directions, such as walk-down and walk-upLeft. Open a sheet and choose “Eight directions”.";

export async function mountEditor(parent: HTMLElement, { onExit }: { onExit?(): void } = {}): Promise<{ destroy(): void }> {
  const records = await openRecords();
  const pictures = new Pictures();
  const status = element("p", "jq-message");
  status.setAttribute("role", "status");
  const say = (message: string) => void (status.textContent = message);
  const history = new History(await savedProject(records, pictures, say));
  const save = saver(records, say);

  let selection: Selection;
  let panel: Panel | undefined;
  let panelOf = "";
  let lastSet: string | undefined;

  const shared: Shared = {
    get project() { return history.now; },
    pictures,
    edit(change, group, then) {
      say("");
      history.edit(change, group);
      if (then) selection = then;
      changed();
    },
    endGroup: () => history.endGroup(),
    say,
  };
  const step = (by: "undo" | "redo") => {
    say("");
    history[by]();
    changed();
  };
  const changed = () => {
    save(history.now);
    refresh();
  };
  const select = (to: Selection) => {
    history.endGroup();
    selection = to;
    say("");
    refresh();
  };

  // The top bar
  const undo = button({ icon: Undo2, label: "Undo", hint: "Undo (Ctrl+Z)", iconOnly: true, onClick: () => step("undo") });
  const redo = button({ icon: Redo2, label: "Redo", hint: "Redo (Ctrl+Shift+Z)", iconOnly: true, onClick: () => step("redo") });
  const chooseFile = (accept: string, multiple: boolean, use: (files: File[]) => Promise<void>) => {
    const input = Object.assign(element("input"), { type: "file", accept, multiple, hidden: true });
    input.addEventListener("change", () => {
      void use([...input.files ?? []]);
      input.value = "";
    });
    return input;
  };
  const pictureInput = chooseFile(TYPES.join(), true, (files) => importPictures(files));
  pictureInput.setAttribute("aria-label", "Pictures to import");
  const projectInput = chooseFile(".json,application/json", false, async ([file]) => { if (file) await openFile(file); });
  projectInput.setAttribute("aria-label", "Project to open");
  const importButton = () => button({ icon: ImagePlus, label: "Import pictures", variant: "brand", onClick: () => pictureInput.click() });
  const bar = element("div", "jq-bar",
    ...(onExit ? [button({ icon: ArrowLeft, label: "Back", iconOnly: true, onClick: onExit })] : []),
    element("h1", "jq-title", "Game editor"), undo, redo, importButton(),
    button({ icon: FilePlus, label: "New", onClick: () => void replaceWith(emptyProject(), "Start with an empty project?") }),
    button({ icon: FolderOpen, label: "Open", onClick: () => projectInput.click() }),
    button({ icon: Download, label: "Save a copy", hint: "Downloads the project as one file", onClick: saveCopy }), pictureInput, projectInput);

  // The list on the left
  const sheetList = element("div", "jq-list"), setList = element("div", "jq-list"), objectList = element("div", "jq-list"), roomList = element("div", "jq-list");
  const side = element("nav", "jq-side", element("div", "jq-section", element("h3", "", "Sheets"), sheetList),
    element("div", "jq-section", element("h3", "", "Animations"), setList,
      button({ icon: Plus, label: "New set", onClick: () => {
        const set = freeName("character", history.now.files.animations ?? {});
        shared.edit((before) => addSet(before, set), undefined, { kind: "set", set });
      } })),
    element("div", "jq-section", element("h3", "", "Objects"), objectList),
    element("div", "jq-section", element("h3", "", "Rooms"), roomList, button({ icon: Plus, label: "Empty room", hint: "A new room without a floor", onClick: () => makeRoom() })));
  side.setAttribute("aria-label", "Project");
  const center = element("div", "jq-editor-center"), properties = element("div", "jq-editor-side");
  const kept = element("p", "jq-kept", records.lasting ? "Kept in this browser only. Save a copy now and then." : "This browser keeps nothing. Save a copy before you close the page.");
  const root = element("div", "jq-studio jq-sprites wa-dark", bar, element("div", "jq-main", side, center, properties), element("div", "jq-foot", status, kept));

  function refresh(): void {
    const { files } = history.now;
    const there = (what: Selection) => what && (what.kind === "sheet" ? Object.hasOwn(files.sheets, what.name) : what.kind === "object" ? Object.hasOwn(files.scenes, what.name)
      : Object.hasOwn(files.animations ?? {}, what.set) && (what.kind === "set" || Object.hasOwn(files.animations![what.set]!, what.name)));
    if (!there(selection)) {
      const set = selection && "set" in selection ? selection.set : undefined;
      const [first] = Object.keys(files.sheets);
      selection = set !== undefined && there({ kind: "set", set }) ? { kind: "set", set } : first === undefined ? undefined : { kind: "sheet", name: first };
    }
    if (selection && "set" in selection) lastSet = selection.set;
    undo.disabled = !history.canUndo;
    redo.disabled = !history.canRedo;
    showLists();

    // A panel stays while the same thing is selected, so that someone can go on typing. Some have a list of the sheets or objects, so they are made again for a new one.
    const inRoom = selection?.kind === "object" && isRoom(files.scenes[selection.name]!);
    const wanted = JSON.stringify([selection, (inRoom || selection?.kind === "animation") && Object.keys(files.sheets), inRoom && Object.keys(files.scenes)]);
    if (!panel || wanted !== panelOf) {
      side.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
      panel?.destroy?.();
      panel = makePanel();
      panelOf = wanted;
      center.replaceChildren(panel.middle);
      properties.replaceChildren(panel.side);
    }
    panel.refresh();
  }

  function showLists(): void {
    const { sheets, animations = {}, scenes } = history.now.files;
    const item = (label: string, sign: typeof Film, to: NonNullable<Selection>, className = "") => {
      const link = element("button", `jq-link ${className}`, icon(sign), ` ${label}`);
      link.type = "button";
      if (JSON.stringify(to) === JSON.stringify(selection)) link.setAttribute("aria-current", "true");
      link.addEventListener("click", () => select(to));
      return link;
    };
    // The buttons are made again, so the keyboard goes back to the one it was at.
    const focused = side.contains(document.activeElement) ? document.activeElement!.textContent : undefined;
    sheetList.replaceChildren(...Object.keys(sheets).map((name) => item(name, ImageIcon, { kind: "sheet", name })));
    setList.replaceChildren(...Object.entries(animations).flatMap(([set, all]) =>
      [item(set, Footprints, { kind: "set", set }), ...Object.keys(all).map((name) => item(name, Film, { kind: "animation", set, name }, "jq-inside"))]));
    const objects = Object.entries(scenes).filter(([, scene]) => !isRoom(scene)), rooms = Object.entries(scenes).filter(([, scene]) => isRoom(scene));
    objectList.replaceChildren(...objects.map(([name, scene]) => {
      const link = item(name, scene.kind === "Character" ? UserRound : isDoor(history.now, name) ? DoorClosed : Shapes, { kind: "object", name });
      link.draggable = true;
      link.addEventListener("dragstart", (event) => event.dataTransfer!.setData(DRAGGED, name));
      return link;
    }));
    roomList.replaceChildren(...rooms.map(([name]) => item(name, House, { kind: "object", name })));
    if (objects.length === 0) objectList.replaceChildren(element("p", "jq-note", "Make one from a sheet or a set."));
    if (focused) [...side.querySelectorAll<HTMLElement>(".jq-link")].find((link) => link.textContent === focused && link.ariaCurrent)?.focus();
  }

  function makePanel(): Panel {
    if (!selection) return emptyPanel();
    if (selection.kind === "sheet") {
      const { name } = selection;
      return sheetPanel(shared, name, { animate: () => animate(name), directions: () => void makeDirections(name), object: () => makeThing(name), room: () => makeRoom(name), door: () => makeDoor(name) });
    }
    if (selection.kind === "object") {
      const { name } = selection;
      if (isRoom(history.now.files.scenes[name]!)) return roomPanel(shared, name, { play: () => void play(name), open: (object) => select({ kind: "object", name: object }) });
      return objectPanel(shared, name, { tryIt: () => void room({ object: name }) });
    }
    if (selection.kind === "animation") {
      const { set, name } = selection;
      return animationPanel(shared, set, name, { walk: () => void walk(set, name), object: () => makeAnimatedThing(set, name) });
    }
    return setPanel(selection.set);
  }

  function emptyPanel(): Panel {
    return {
      middle: element("div", "jq-locked", element("h2", "", "Drop a picture here"),
        element("p", "", "A PNG, JPEG or WebP with one frame or many. It stays on this computer."), importButton()),
      side: element("div"),
      refresh() {},
    };
  }

  function setPanel(set: string): Panel {
    const name = nameField("Name", (to) => {
      if (Object.hasOwn(history.now.files.animations!, to)) say(`There is already a set called ${to}.`);
      else shared.edit((before) => renameSet(before, set, to), undefined, { kind: "set", set: to });
    });
    return {
      middle: element("div", "jq-locked", element("h2", "", set),
        element("p", "", "A set has all animations of one character. Choose a sheet on the left, and make animations from it. They go into the set that was open last.")),
      side: element("div", "jq-properties", element("h2", "", "Set of animations"), name.element,
        element("div", "jq-actions", button({ icon: Footprints, label: "Walk around", onClick: () => void walk(set, "") }),
          button({ icon: UserRound, label: "New character", hint: "Someone who walks with these animations", onClick: () => makePerson(set) }),
          button({ icon: X, label: "Delete set", onClick: () => {
            const uses = scenesWith(history.now, set);
            if (uses.length > 0) say(`${uses.join(", ")} shows this set. Delete that first.`);
            else shared.edit((before) => removeSet(before, set));
          } }))),
      refresh: () => name.set(set),
    };
  }

  // Actions

  /** Where new animations go: the set that was open last, or else one with the name of the sheet, unless that is a direction. */
  function setFor(sheet: string): string {
    const sets = history.now.files.animations ?? {};
    return lastSet !== undefined && Object.hasOwn(sets, lastSet) ? lastSet : Object.keys(sets)[0] ?? (hasDirection(sheet) ? "character" : sheet);
  }

  function animate(sheet: string): void {
    const { files } = history.now, cut = files.sheets[sheet]!, set = setFor(sheet);
    const { pixels } = pictures.of(history.now, sheet);
    const cells = Array.from({ length: (cut.columns ?? 1) * (cut.rows ?? 1) }, (_, i) => i).filter((cell) => !isEmptyCell(pixels, cut, cell));
    const name = freeName(sheet, files.animations?.[set] ?? {});
    shared.edit((before) => putAnimation(before, set, name, { sheet, frames: cells.length > 0 ? cells : [0], framesPerSecond: 8 }), undefined, { kind: "animation", set, name });
  }

  async function makeDirections(sheet: string): Promise<void> {
    const answer = await askDirections(root, history.now, pictures, sheet);
    if (!answer) return;
    const made = Object.keys(answer.animations), set = setFor(sheet);
    if (made.length === 0) return say("No direction has a row, so nothing was made.");
    const { base } = answer;
    const timed = Object.fromEntries(Object.entries(answer.animations).map(([direction, animation]) => [direction, { ...animation, framesPerSecond: 8 }]));
    shared.edit((before) => addDirections(before, set, base, timed), undefined, { kind: "animation", set, name: `${base}-${made[0]}` });
    say(made.length === 8 ? "All eight directions are there. Try “Walk around”." : `${made.length} of the eight directions are there.`);
  }

  async function walk(set: string, name: string): Promise<void> {
    const animations = walkingSet(history.now, set, name);
    if (!animations) return say(NOT_ALL);
    await room({ walk: { animations, speed: walkingSpeed() } });
  }

  async function room(options: RoomOptions): Promise<void> {
    try {
      say(await openRoom(root, history.now, pictures, options) ?? "");
    } catch (error) {
      say((error as Error).message);
    }
  }

  async function play(name: string): Promise<void> {
    try {
      await playRoom(root, history.now, name);
    } catch (error) {
      say((error as Error).message);
    }
  }

  function makeRoom(sheet?: string): void {
    const name = objectName("room");
    const floor = sheet === undefined ? undefined : { sheet, box: filled(sheet, 0) };
    shared.edit((before) => addObject(before, name, newRoom(floor)), undefined, { kind: "object", name });
  }

  /** The filled part of one frame, for the first guess of a shape. */
  const filled = (sheet: string, cell: number) => filledPart(pictures.of(history.now, sheet).pixels, history.now.files.sheets[sheet]!, cell);
  /** Names of objects have no slash, because scripts find nodes with paths such as `things/table`. */
  const objectName = (name: string) => freeName(name.replaceAll("/", "-"), history.now.files.scenes);

  function makeThing(sheet: string): void {
    const name = objectName(sheet);
    shared.edit((before) => addObject(before, name, thing(sheet, guessBase(filled(sheet, 0)))), undefined, { kind: "object", name });
  }

  function makeDoor(sheet: string): void {
    const name = objectName(sheet);
    shared.edit((before) => addObject(before, name, door(sheet, filled(sheet, 0))), undefined, { kind: "object", name });
  }

  function makeAnimatedThing(set: string, animation: string): void {
    const file = history.now.files.animations![set]![animation]!, name = objectName(animation);
    const base = guessBase(filled(file.sheet, cellOf(framesOf(history.now, file)[0]!)));
    shared.edit((before) => addObject(before, name, animatedThing(set, animation, base)), undefined, { kind: "object", name });
  }

  function makePerson(set: string): void {
    const all = history.now.files.animations![set]!;
    const file = Object.entries(all).find(([animation]) => splitName(animation).direction === "down")?.[1];
    if (!file || !walkingSet(history.now, set)) return say(NOT_ALL);
    const name = objectName(set), feet = guessFeetCircle(filled(file.sheet, cellOf(framesOf(history.now, file)[0]!)));
    shared.edit((before) => addObject(before, name, person(set, feet, walkingSpeed())), undefined, { kind: "object", name });
  }

  async function importPictures(files: File[]): Promise<void> {
    const problems: string[] = [];
    const added: { name: string; address: string }[] = [];
    for (const file of files) {
      try {
        if (!TYPES.includes(file.type)) throw new Error("It has to be a PNG, JPEG or WebP.");
        const address = await readAsAddress(file);
        await pictures.open(address);
        added.push({ address, name: file.name.replace(/\.[^.]+$/, "").trim() || "picture" });
      } catch (error) {
        problems.push(`${file.name}: ${(error as Error).message}`);
      }
    }
    if (added.length > 0) {
      let first = "";
      const next = await withPictures(added);
      shared.edit((before) => {
        let project = before;
        for (const { name, address, cut } of next) {
          const free = freeName(name, { ...project.files.sheets, ...project.pictures });
          first ||= free;
          project = addSheet(project, free, address, cut);
        }
        return project;
      });
      select({ kind: "sheet", name: first });
    }
    if (problems.length > 0) say(problems.join(" "));
    else if (added.length > 0) say(added.length === 1 ? "This is a first guess. Check the columns, the rows and the feet." : `${added.length} pictures were added. Check the columns, rows and feet of each.`);
  }

  async function withPictures(added: { name: string; address: string }[]) {
    const guesses = await Promise.all(added.map(async (one) => {
      const { pixels } = await pictures.open(one.address);
      const grid = guessGrid(pixels);
      return { ...one, grid, frame: cellSize(pixels, grid), feet: guessFeet(pixels, grid) };
    }));
    return shareFeet(guesses).map(({ name, address, grid, frame, feet }) => ({ name, address, cut: { ...grid, feet, smooth: frame.height > PIXEL_ART } }));
  }

  async function openFile(file: File): Promise<void> {
    try {
      const project = await readProject(await file.text());
      await pictures.openAll(project);
      await replaceWith(project, "Open this project instead of the one that is here?");
    } catch (error) {
      say(`${file.name}: ${(error as Error).message}`);
    }
  }

  async function replaceWith(project: Project, question: string): Promise<void> {
    if (Object.keys(history.now.files.sheets).length > 0) {
      const answer = await choose(root, question, "Save a copy first if you want to keep this one. Undo brings it back until you close the page.", [{ value: "yes", label: "Continue", variant: "brand" }]);
      if (!answer) return;
    }
    selection = undefined;
    shared.edit(() => project);
  }

  function saveCopy(): void {
    const address = URL.createObjectURL(new Blob([writeProject(history.now)], { type: "application/json" }));
    Object.assign(element("a"), { href: address, download: "project.jacquard.json" }).click();
    setTimeout(() => URL.revokeObjectURL(address), 10_000);
  }

  // The whole page takes pictures and projects that are dropped on it.
  root.addEventListener("dragover", (event) => event.preventDefault());
  root.addEventListener("drop", (event) => {
    event.preventDefault();
    const files = [...event.dataTransfer?.files ?? []];
    const project = files.find((file) => file.name.endsWith(".json"));
    if (project) void openFile(project);
    else if (files.length > 0) void importPictures(files);
  });
  // Leaving a field ends its step to undo, and shows the value that counts.
  properties.addEventListener("focusout", () => {
    history.endGroup();
    setTimeout(() => { if (root.isConnected) panel?.refresh(); });
  });
  const onKey = (event: KeyboardEvent) => {
    const target = event.composedPath()[0];
    if (target instanceof HTMLInputElement && !["checkbox", "file"].includes(target.type)) return; // the field has its own undo
    if (root.querySelector("wa-dialog[open]")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      step(key === "y" || event.shiftKey ? "redo" : "undo");
    } else if (key === " " && !(target instanceof Element && target.closest("button, input, [role=switch]"))) {
      event.preventDefault();
      panel?.toggle?.();
    }
  };
  addEventListener("keydown", onKey);

  parent.append(root);
  refresh();
  return {
    destroy() {
      removeEventListener("keydown", onKey);
      panel?.destroy?.();
      root.remove();
    },
  };
}

/** The project of last time. One that can't be read any more isn't thrown away: it stays saved until the first change. */
async function savedProject(records: Records, pictures: Pictures, say: (message: string) => void): Promise<Project> {
  const { project } = await records.all(SAVED) as { project?: string };
  if (project === undefined) return emptyProject();
  try {
    const read = await readProject(project);
    await pictures.openAll(read);
    return read;
  } catch (error) {
    say(`The project of last time couldn't be opened. ${(error as Error).message}`);
    return emptyProject();
  }
}

/** Saves one version at a time, and skips the ones that are already old by then. */
function saver(records: Records, say: (message: string) => void): (project: Project) => void {
  let waiting: Project | undefined;
  let saving = false;
  return async (project) => {
    waiting = project;
    if (saving) return;
    saving = true;
    while (waiting) {
      const next = waiting;
      waiting = undefined;
      try {
        await records.put(`${SAVED}project`, writeProject(next));
      } catch {
        say("The browser couldn't save this. Save a copy, so that nothing gets lost.");
      }
    }
    saving = false;
  };
}
