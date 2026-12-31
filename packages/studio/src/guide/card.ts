import type { GameGuide } from "@lasse-engine/games/guides";
import { BookOpen, Code, X } from "lucide";
import { button, element } from "../ui";
import type { Topic } from "./explain";
import type { Page } from "./panel";
import { createPopup } from "./popup";
import { richText } from "./text";

interface CardOptions {
  guide: GameGuide;
  /** Opens the guide at a page. */
  onMore(page: Page): void;
  onShowCode(topic: Topic): void;
  /** The card was closed from the keyboard or with its button. */
  onDismiss(): void;
}

/** A short explanation shown next to a word in the code. */
export function createCard({ guide, onMore, onShowCode, onDismiss }: CardOptions) {
  const popup = createPopup(onDismiss);
  const { node, close, dismiss } = popup;
  const more = (page: Page) => {
    close();
    onMore(page);
  };

  /** Shows the card next to `at`. */
  function show(topic: Topic, word: string | undefined, at: { left: number; top: number; bottom: number }): void {
    const { name, kind, path, what, when, exact } = topic;
    const page: Page = kind === "function" ? { kind, id: name } : { kind: "file", path, ...(kind !== "file" && { part: name }) };
    const rich = (text: string) => element("p", "", ...richText(text, guide, more, name));
    const around: (Node | string)[] = word
      ? [element("code", "", word), " has no explanation of its own yet, but it is part of this:"]
      : ["This line is part of:"];
    node.setAttribute("aria-label", `About ${name}`);
    node.replaceChildren(
      ...(exact ? [] : [element("p", "jq-note", ...around)]),
      element("header", "", element("h2", "", name), element("span", "jq-badge", kind),
        button({ icon: X, label: "Close", hint: "Close (Esc)", iconOnly: true, onClick: dismiss })),
      rich(what),
      ...(when ? [element("h3", "", "When the game uses it"), rich(when)] : []),
      element("div", "jq-actions",
        button({ icon: BookOpen, label: "Tell me more", variant: "brand", onClick: () => more(page) }),
        button({ icon: Code, label: "Show the code", onClick: () => { close(); onShowCode(topic); } })),
    );
    popup.showAt(at);
  }

  return { node, show, close, destroy: popup.destroy };
}
