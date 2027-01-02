import { button, element, icon } from "@lasse-engine/studio/src/ui";
import { ArrowRight, Bot, Code, Gamepad2, Hash, NotebookText, PencilRuler, Play, type IconNode } from "lucide";
import { build } from "./version";
import "./start.css";

interface Card { title: string; about: string; to: string; button: string; icon: IconNode }

const games: Card[] = [
  { title: "Catch", about: "Run and jump with a fox. Made for two thumbs on a phone, and for keys.", to: "try/run/catch.scene", button: "Play Catch", icon: Gamepad2 },
  { title: "The room", about: "Walk around, open the chest, talk to someone and go out into the yard.", to: "room", button: "Play The room", icon: Gamepad2 },
  { title: "A program plays", about: "Watch a program that doesn't know the room try everything in it, and say what it found.", to: "room/watch", button: "Watch it play", icon: Bot },
  { title: "Hall", about: "A hall with depth: whoever goes to the back gets smaller, and so do the squares.", to: "try/board/hall.scene", button: "Open the hall", icon: Gamepad2 },
  { title: "Jump", about: "A fox that jumps like the knight in chess has to get to the bear.", to: "try/board/jump.scene", button: "Play Jump", icon: Gamepad2 },
  { title: "March", about: "A board with turns, ways and things to go around.", to: "try/board/march.scene", button: "Play March", icon: Gamepad2 },
  { title: "Duel", about: "A short fight against a bear.", to: "try/duel.scene", button: "Play Duel", icon: Gamepad2 },
];
const tools: Card[] = [
  { title: "Code and scenes", about: "The files of the games above. Change anything and press Run. Your changes stay in this browser.", to: "play", button: "Open the files", icon: Code },
  { title: "Editor", about: "Sprite sheets, animations, shapes and rooms, without code. It works best on a computer.", to: "editor", button: "Open the editor", icon: PencilRuler },
  { title: "Notebook", about: "Text and small programs on one page.", to: "notebook", button: "Open the notebook", icon: NotebookText },
  { title: "Tic-tac-toe", about: "Write its functions one at a time, until the game works.", to: "tic-tac-toe", button: "Open", icon: Hash },
];

/** The first page: what there is to play and to try. */
export function mountStart(page: HTMLElement): { destroy(): void } {
  const cards = (all: Card[]) => element("div", "start-cards", ...all.map(({ title, about, to, button: label, icon: sign }) =>
    element("section", "start-card", element("h3", "", icon(sign), title), element("p", "", about), button({ icon: to.startsWith("try/") || to.startsWith("room") ? Play : ArrowRight, label, variant: "brand", onClick: () => (location.hash = to) }))));
  const link = element("a", "", "The engine's code");
  link.href = "https://github.com/allbytestudios/lasse-engine";
  const root = element("div", "jq-home start wa-dark", element("h1", "", "Lasse Engine: try it out"),
    element("p", "", "Small games for testing the engine, and the tools they're made with. Things here change often and may be broken."),
    element("h2", "", "Play"), cards(games), element("h2", "", "Make"), cards(tools),
    element("p", "start-foot", link, ...(build ? [` · build ${build}`] : [])));
  page.replaceChildren(root);
  return { destroy: () => root.remove() };
}
