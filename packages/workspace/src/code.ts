// Code and data of a project as tabs.
import { placeIn } from "@lasse-engine/notebook";
import { mountCodeBox, type CodeBoxOptions } from "@lasse-engine/notebook/src/view";
import { BuildError, jsonMistake, type Mistake } from "@lasse-engine/player";
import { button, element } from "@lasse-engine/studio/src/parts";
import { choose } from "@lasse-engine/studio/src/ui";
import { Braces, FileCode, Play, Undo2 } from "lucide";
import type { Bench } from "./bench";
import type { FileContext, FileView, Kind } from "./kinds";
import type { WorkspaceOptions } from "./workspace";

export type Words = Pick<CodeBoxOptions, "words">;

/** The text of a file, with its mistakes underlined. Every change goes to the project's files at once. */
export function mountText(place: HTMLElement, path: string, bench: Bench, options: Words & { onRun(): void }): FileView & { focus(): void } {
  const { files } = bench, source = files.textOf(path);
  const box = mountCodeBox(place, {
    ...options, code: source, label: `Code: ${path}`, bare: true,
    onChange: (code) => files.write(path, code),
    ...(!path.endsWith(".ts") && { read: (code: string) => {
      const mistake = jsonMistake(code);
      return mistake ? { error: mistake.message, ...(mistake.line !== undefined && { line: mistake.line }), plain: true } : {};
    } }),
  });
  const mark = (mistake: Mistake | undefined) => { if (mistake?.path === path) box.showProblem(mistake); };
  mark(bench.mistake);
  const off = [
    bench.on("mistake", mark),
    // Another place changed the same file, such as Start again.
    files.on("change", (changed) => { if (changed === path && box.code !== files.textOf(path)) box.code = files.textOf(path); }),
  ];
  return {
    focus: () => box.focus(),
    goTo(at) {
      const { line } = placeIn(box.code, at), lines = box.code.split("\n");
      if (line === undefined) return false;
      const from = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      box.select(from, from);
      return true;
    },
    destroy() {
      for (const stop of off) stop();
      box.destroy();
    },
  };
}

function codeTab(place: HTMLElement, bench: Bench, words: Words, { file, at, openBeside }: FileContext): FileView {
  const { files } = bench, path = file.path!;
  const run = () => void bench.sceneFor(path).then((scene) => {
    openBeside(`/${scene}`);
    bench.ask(scene);
  }, (error: unknown) => { if (!(error instanceof BuildError)) throw error; });
  const news = element("p", "ws-mistake"), undo = button({ icon: Undo2, label: "Start again", hint: "Bring back the file as it was at first. Ctrl+Z brings back yours", onClick: () => files.reset(path) });
  news.setAttribute("role", "alert");
  const bar = element("div", "ws-bar", button({ icon: Play, label: "Run", hint: "Run (Ctrl+Enter)", variant: "brand", onClick: run }), undo, news), code = element("div", "ws-code");
  place.className = "ws-column wa-dark";
  place.append(bar, code);
  const show = () => (undo.disabled = !files.isChanged(path));
  const tell = (mistake: Mistake | undefined) => {
    news.replaceChildren(...(mistake?.path === path ? [mistake.line === undefined ? mistake.message : `Line ${mistake.line}: ${mistake.message}`] : []));
  };
  const text = mountText(code, path, bench, { ...words, onRun: run }), off = [files.on("change", show), bench.on("mistake", tell)];
  show();
  tell(bench.mistake);
  if (at !== undefined) text.goTo!(at);
  return {
    ...text,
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
    const { files } = bench, changed = await files.allChanged(), place = element("div", "wa-dark");
    node.append(place);
    const answer = changed.length === 0 ? await choose(place, "Start the project again", "No file is different from how it was at first.", []) : await choose(place, "Start the project again?", `This brings back the first version of ${changed.join(", ")}. Your changes to ${changed.length === 1 ? "it" : "them"} are lost.`, [{ value: "yes", label: "Start again", variant: "danger" }]);
    place.remove();
    if (answer === "yes") for (const path of changed) files.reset(path);
  },
});

export const code = (bench: Bench, words: Words = {}): Kind[] => ([["code", ".ts", FileCode], ["data", ".json", Braces]] as const).map(([name, ending, icon]) => ({
  name, ending, icon, open: async (place, _, context) => codeTab(place, bench, words, context),
}));
