import { folderOf, filesOf, makeBuild, Player, sceneName } from "@lasse-engine/player";
import { fillWhenTurned } from "@lasse-engine/workspace/src/turned";
import { button, element } from "@lasse-engine/studio/src/ui";
import { LayoutGrid, RotateCcw } from "lucide";
import { texts } from "./play";
import "./start.css";

/** One of the games of `#play` alone on the page, as it came with the site: `#try/board/jump.scene`. For trying it on a phone. */
export function mountTry(page: HTMLElement, path: string): { destroy(): void } {
  const wrong = element("p"), place = element("div", "try-game");
  wrong.setAttribute("role", "status");
  const title = path.replace(/^.*\/|\.scene$/g, ""), player = new Player(place, { title, onMistake: ({ message, path, line }) => tell(message, path, line), onTapped: () => turned.hideBar(), onAgain: () => void run() });
  const turned = fillWhenTurned(place, { ready: () => player.current !== undefined && wrong.textContent === "" });
  page.replaceChildren(element("div", "try wa-dark", element("div", "try-bar",
    button({ icon: LayoutGrid, label: "All games", onClick: () => (location.hash = "") }), button({ icon: RotateCcw, label: "Start again", onClick: () => void run() }), turned.button, wrong), place));
  const tell = (message: string, path?: string, line?: number) => void (turned.end(), wrong.textContent = `${path === undefined ? "" : `${path}${line === undefined ? "" : `, line ${line}`}: `}${message}`);
  async function run(): Promise<void> {
    wrong.textContent = "";
    if (!Object.hasOwn(texts, path)) return tell(`There is no game at ${path}.`);
    try {
      const paths = Object.keys(texts), folder = folderOf(path, paths), build = makeBuild(1, folder, Object.fromEntries(filesOf(folder, paths).map((one) => [one, texts[one]!])));
      const mistake = await player.run({ build, scene: sceneName(path, folder) });
      if (mistake === "replaced") return;
      if (mistake) tell(mistake.message, mistake.path, mistake.line);
      else {
        player.focus();
        turned.update();
      }
    } catch (error) {
      tell((error as Error).message);
    }
  }
  void run();
  return { destroy: () => { turned.destroy(); player.destroy(); } };
}
