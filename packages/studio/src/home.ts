import "@awesome.me/webawesome/dist/components/card/card.js";
import { gameSources } from "@lasse-engine/games/sources";
import { Hash, Play } from "lucide";
import { button, element, icon } from "./ui";

/** Shows the list of games. `onOpen` is called with the id of the game that was picked. */
export function mountGamesList(parent: HTMLElement, options: { onOpen(gameId: string): void }): { destroy(): void } {
  const cards = Object.entries(gameSources).map(([id, game]) => {
    const picture = element("div", "jq-card-picture", icon(Hash));
    const open = button({ icon: Play, label: "Open", variant: "brand", onClick: () => options.onOpen(id) });
    const card = element("wa-card", "", picture, element("h2", "", game.title), element("p", "", game.description), open);
    return card;
  });
  const root = element("div", "jq-home wa-dark", element("h1", "", "Games"), element("div", "jq-cards", ...cards));
  parent.append(root);
  return { destroy: () => root.remove() };
}
