// Code and data of a project as tabs.
import { placeIn } from "@lasse-engine/notebook";
import { mountCodeBox, type CodeBoxOptions } from "@lasse-engine/notebook/src/view";
import { BuildError, jsonMistake, type Mistake } from "@lasse-engine/player";
import { button, element, icon } from "@lasse-engine/studio/src/parts";
import { choose } from "@lasse-engine/studio/src/ui";
import { Braces, FileCode, LockKeyhole, LockOpen, Play, Undo2 } from "lucide";
import type { Bench } from "./bench";
import type { FileContext, FileView, Kind } from "./kinds";
import type { WorkspaceOptions } from "./workspace";

export type Words = Pick<CodeBoxOptions, "words">;
type Opens = Pick<FileContext, "openFile">;

/** For the bar above a file's text: brings back its first version, and for a ready-made file, says what it is and unlocks it. */
export function createLock(bench: Bench, path: () => string) {
  const { files } = bench, note = element("p", "ws-given");
  const edit = button({ icon: LockOpen, label: "Edit anyway", hint: "Unlock this file, to try changes of your own. Start again brings back the ready-made one", onClick: () => files.unlock(path()) });
  const undo = button({ icon: Undo2, label: "Start again", hint: "Bring back the file as it was at first. Ctrl+Z brings back yours", onClick: () => files.reset(path()) });
  note.setAttribute("role", "status");
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const update = () => {
    const given = files.isGiven(path()), locked = files.isLocked(path());
    clearTimeout(quiet);
    delete note.dataset.loud;
    edit.hidden = !locked;
    undo.hidden = locked;
    undo.title = given ? "Bring back the ready-made file, and lock it again. Edit anyway and then Ctrl+Z brings back yours" : "Bring back the file as it was at first. Ctrl+Z brings back yours";
    undo.disabled = !given && !files.isChanged(path());
    note.hidden = !given;
    note.replaceChildren(icon(locked ? LockKeyhole : LockOpen), locked ? "Ready-made" : "Ready-made, unlocked");
  };
  const off = [files.on("change", update), files.on("lock", update)];
  update();
  return {
    nodes: [note, edit, undo] as HTMLElement[],
    update,
    /** Someone typed in a locked file. */
    refused() {
      note.replaceChildren(icon(LockKeyhole), "This file is ready-made. To change it, choose Edit anyway.");
      note.dataset.loud = "";
      clearTimeout(quiet);
      quiet = setTimeout(update, 5000);
    },
    destroy() {
      clearTimeout(quiet);
      for (const stop of off) stop();
    },
  };
}

/** The text of a file, with its mistakes underlined. Every change goes to the project's files at once. */
export function mountText(place: HTMLElement, path: string, bench: Bench, { openFile, ...options }: Words & Opens & { onRun(): void; onRefused(): void }): FileView & { focus(): void; moved(file: { path?: string }): void } {
  const { files } = bench, source = files.textOf(path);
  // Until they are there, names are only followed in this file.
  if (path.endsWith(".ts")) files.openWith(path).catch((error: unknown) => console.warn("The other files of this game couldn't be loaded", error));
  const box = mountCodeBox(place, {
    ...options, code: source, label: `Code: ${path}`, bare: true, readOnly: files.isLocked(path),
    onChange: (code) => files.write(path, code),
    ...(path.endsWith(".ts") && { project: {
      get path() { return path; },
      files: () => Object.entries(files.textsWith(path)).flatMap(([one, source]) => (one.endsWith(".ts") ? [{ path: one, source }] : [])),
      goTo: (to: string, line: number, column: number) => void openFile(`/${to}`, `${line}:${column}`),
    } }),
    ...(!path.endsWith(".ts") && { read: (code: string) => {
      const mistake = jsonMistake(code);
      return mistake ? { error: mistake.message, ...(mistake.line !== undefined && { line: mistake.line }), plain: true } : {};
    } }),
  });
  const mark = (mistake: Mistake | undefined) => { if (mistake?.path === path) box.showProblem(mistake); };
  mark(bench.mistake);
  const off = [
    bench.on("mistake", mark),
    files.on("lock", (changed) => { if (changed === path) box.readOnly = files.isLocked(path); }),
    // Another place changed the same file, such as Start again.
    files.on("change", (changed) => { if (changed === path && box.code !== files.textOf(path)) box.code = files.textOf(path); }),
  ];
  return {
    focus: () => box.focus(),
    moved(file) {
      path = file.path!;
      box.label = `Code: ${path}`;
    },
    goTo(at) {
      // A name, a line, or a line and a column.
      const [, row, column = "1"] = /^(\d+):(\d+)$/.exec(at) ?? [], { line } = placeIn(box.code, row ?? at), lines = box.code.split("\n");
      if (line === undefined) return false;
      const from = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0) + Math.min(Number(column) - 1, lines[line - 1]!.length);
      box.select(from, from);
      return true;
    },
    destroy() {
      for (const stop of off) stop();
      box.destroy();
    },
  };
}

function codeTab(place: HTMLElement, bench: Bench, words: Words, { file, at, openFile, openBeside }: FileContext): FileView {
  const { files } = bench;
  let path = file.path!;
  const run = () => void bench.sceneFor(path).then((scene) => {
    openBeside(`/${scene}`);
    bench.ask(scene);
  }, (error: unknown) => { if (!(error instanceof BuildError)) throw error; });
  const news = element("p", "ws-mistake"), lock = createLock(bench, () => path);
  news.setAttribute("role", "alert");
  const bar = element("div", "ws-bar", button({ icon: Play, label: "Run", hint: "Run (Ctrl+Enter)", variant: "brand", onClick: run }), ...lock.nodes, news), code = element("div", "ws-code");
  place.className = "ws-column wa-dark";
  place.append(bar, code);
  const tell = (mistake: Mistake | undefined) => {
    news.replaceChildren(...(mistake?.path === path ? [mistake.line === undefined ? mistake.message : `Line ${mistake.line}: ${mistake.message}`] : []));
  };
  const text = mountText(code, path, bench, { ...words, openFile, onRun: run, onRefused: lock.refused }), off = [bench.on("mistake", tell), lock.destroy];
  lock.update(); // its text is open by now
  tell(bench.mistake);
  if (at !== undefined) text.goTo!(at);
  return {
    ...text,
    moved(file) {
      path = file.path!;
      text.moved(file);
      lock.update();
    },
    destroy() {
      for (const stop of off) stop();
      text.destroy();
    },
  };
}

/** A button below the list of files: brings back every file as it was at first, after a question. What notebooks keep, such as progress, stays. */
export const startAgain = (bench: Bench): NonNullable<WorkspaceOptions["actions"]>[number] => ({
  label: "Start the project again", hint: "Bring back all files as they were at first", icon: Undo2,
  async onClick(node) {
    const { files } = bench, { changed, moved, made, deleted, folders } = await files.differences(), place = element("div", "wa-dark");
    node.append(place);
    const news = [
      changed.length === 0 ? "" : `This brings back the first version of ${changed.join(", ")}. Your changes to ${changed.length === 1 ? "it" : "them"} are lost.`,
      made.length === 0 ? "" : `${made.join(", ")} ${made.length === 1 ? "is" : "are"} deleted, because you made ${made.length === 1 ? "it" : "them"}.`,
      deleted.length === 0 ? "" : `${deleted.join(", ")} ${deleted.length === 1 ? "comes" : "come"} back.`,
      moved.length === 0 ? "" : `${moved.join(", ")} ${moved.length === 1 ? "goes" : "go"} back to ${moved.length === 1 ? "its first place" : "their first places"}.`,
    ].filter(Boolean).join(" ");
    const answer = news === "" && folders.length === 0 ? await choose(place, "Start the project again", "Nothing is different from how it was at first.", []) : await choose(place, "Start the project again?", news || "This removes the empty folders.", [{ value: "yes", label: "Start again", variant: "danger" }]);
    place.remove();
    if (answer === "yes") await files.startAgain();
  },
});

export const code = (bench: Bench, words: Words = {}): Kind[] => ([["code", ".ts", FileCode], ["data", ".json", Braces]] as const).map(([name, ending, icon]) => ({
  name, ending, icon, ...(name === "data" && { fresh: () => "{\n}\n" }), open: async (place, _, context) => codeTab(place, bench, words, context),
}));
