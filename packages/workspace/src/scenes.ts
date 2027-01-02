// Scenes of a project as tabs, and below the programs of notebooks. Each one runs in a closed frame, from the project's own files.
import type { OpenScene } from "@lasse-engine/notebook";
import { endings, sceneName, type Settings } from "@lasse-engine/player";
import { button, element } from "@lasse-engine/studio/src/parts";
import { Clapperboard, Play } from "lucide";
import type { Bench } from "./bench";
import { createLock, mountText, type Words } from "./code";
import type { FileContext, FileView, Kind } from "./kinds";
import { createStage } from "./stage";

function sceneTab(place: HTMLElement, bench: Bench, words: Words, { file, openFile }: FileContext): FileView {
  const textPlace = element("div", "ws-code");
  let path = file.path!;
  const stage = createStage(bench, { title: file.title, onAgain: () => void run(), openFile: (to, at) => {
    if (to === `/${path}`) showText(true);
    openFile(to, at);
  } });

  async function run(): Promise<void> {
    bench.take(path);
    showText(false);
    if ((await stage.run(path, bench.starts.get(path))) !== undefined) return;
    bench.played(stage.player.current!.build, path);
    stage.player.focus();
  }

  const start = button({ icon: Play, label: "Run", hint: "Run from the start (Ctrl+Enter)", variant: "brand", onClick: () => void run() });
  const sides = button({ icon: Clapperboard, label: "File", hint: "Show the scene's file, or the scene", onClick: () => showText(textPlace.hidden === true) });
  let text: ReturnType<typeof mountText> | undefined;
  /** Only next to the file, because it isn't about the scene that runs. */
  const lock = createLock(bench, () => path), lockPlace = element("div", "ws-lock", ...lock.nodes);
  function showText(shown: boolean): void {
    if (shown) text ??= mountText(textPlace, path, bench, { ...words, openFile, onRun: () => void run(), onRefused: lock.refused });
    textPlace.hidden = lockPlace.hidden = !shown;
    stage.view.hidden = shown;
    sides.setAttribute("aria-pressed", String(shown));
    sides.appearance = shown ? "accent" : "filled";
  }

  textPlace.hidden = lockPlace.hidden = true;
  place.className = "ws-column wa-dark";
  place.append(element("div", "ws-bar", start, ...stage.buttons, sides, lockPlace, stage.news), stage.wrong, stage.view, textPlace, stage.output);
  // It goes on behind another tab, unless there are too many.
  const watch = new IntersectionObserver((seen) => stage.player.see(seen.at(-1)!.isIntersecting));
  watch.observe(place);
  const off = bench.on("run", (scene) => { if (scene === path) void run(); });
  if (bench.take(path)) void run();
  return {
    // The scene whose tab is clicked gets the keys.
    focus: () => (textPlace.hidden ? stage.player.focus() : text!.focus()),
    moved(file) {
      path = file.path!;
      text?.moved(file);
      lock.update();
    },
    goTo(at) {
      showText(true);
      return text!.goTo!(at);
    },
    destroy() {
      off();
      lock.destroy();
      watch.disconnect();
      text?.destroy();
      stage.destroy();
    },
  };
}

export const scenes = (bench: Bench, words: Words = {}): Kind => ({ name: "scene", ending: endings.scene, icon: Clapperboard, fresh: () => '{\n  "children": []\n}\n', open: async (place, _, context) => sceneTab(place, bench, words, context) });

/** What `scene("battle/fight")` shows in the notebook `from`. The name is seen from the notebook, or else from the project. */
export const scenesIn = (bench: Bench, from: () => string, openFile: FileContext["openFile"]): OpenScene => (place, { title, onAgain }) => {
  const stage = createStage(bench, { title, amongTexts: true, onAgain, openFile: (path, at) => void openFile(path, at) });
  place.className = "ws-inline wa-dark";
  place.append(stage.wrong, stage.view, element("div", "ws-bar", ...stage.buttons, stage.news), stage.output);
  // Only what can be seen plays.
  const watch = new IntersectionObserver((seen) => stage.see(seen.at(-1)!.isIntersecting));
  watch.observe(stage.view);
  return {
    async run(scene, settings) {
      const path = bench.files.find(`${scene}${endings.scene}`, from());
      if (path === undefined) {
        const known = bench.files.paths.filter((one) => one.endsWith(endings.scene)).map((one) => `"${sceneName(one, "")}"`);
        return { message: known.length === 0 ? "This project has no scenes yet." : `There's no scene "${scene}". There is ${known.join(", ")}.` };
      }
      const mistake = await stage.run(path, settings as Settings);
      // The notebook shows what is wrong with the call itself, next to its line.
      if (mistake && mistake !== "replaced" && mistake.path === undefined) stage.wrong.replaceChildren();
      return mistake === "replaced" ? undefined : mistake;
    },
    set: (values) => stage.player.set(values as Settings),
    focus: () => stage.player.focus(),
    destroy() {
      watch.disconnect();
      stage.destroy();
    },
  };
};
