import type { GameGuide } from "@lasse-engine/games/guides";
import { element } from "../ui";
import type { Page } from "./panel";

/**
 * Turns **bold** and `code` in a text into elements. Names of functions and files become links to their pages,
 * except `self`, the one being read about.
 */
export function richText(text: string, guide: GameGuide, onOpen: (page: Page) => void, self?: string): Node[] {
  const link = (name: string, page: Page) => {
    const item = element("button", "jq-link", name);
    item.addEventListener("click", () => onOpen(page));
    return element("code", "", item);
  };
  return text.split(/(`[^`]*`|\*\*[^*]+\*\*)/).filter(Boolean).map((part) => {
    if (part.startsWith("**")) return element("strong", "", part.slice(2, -2));
    if (!part.startsWith("`")) return document.createTextNode(part);
    const name = part.slice(1, -1);
    if (guide.functions[name] && name !== self) return link(name, { kind: "function", id: name });
    if (guide.files[name] && name !== self) return link(name, { kind: "file", path: name });
    return element("code", "", name);
  });
}
