// Shows the text of a notebook. It only ever makes these few elements, and everything else stays the text that it is: a file can come from anyone.
import { element, icon } from "@lasse-engine/studio/src/parts";
import { keys } from "@lasse-engine/studio/src/tools";
import { Telescope } from "lucide";
import { plainText } from "../later";
import { readBlocks, readInline, type Inline } from "../markdown";

/** Opens another notebook, or a title in this one. Without it, such a link is plain text. */
export type OpenLink = (link: { file?: string; name?: string }) => void;

/** Says which later book explains a word, next to the sign that was pressed. */
export type ShowLater = (word: string, book: string, sign: HTMLElement) => void;

export const inline = (text: string, open?: OpenLink, later?: ShowLater): Node[] => show(readInline(text), open, later);

/** The word with a small sign behind it. The sign never stands alone at the start of a line. */
function withSign(inside: Inline[], book: string, later: ShowLater): HTMLElement {
  const word = plainText(inside), sign = element("button", "nb-sign", icon(Telescope));
  sign.type = "button";
  sign.setAttribute("aria-label", `${word}: explained in a later book`);
  sign.addEventListener("click", () => later(word, book, sign));
  const last = inside.at(-1)!;
  if (last.kind !== "text") return element("span", "", ...show(inside.slice(0, -1)), element("span", "nb-together", ...show([last]), sign));
  const [, start, end] = /^(.*\s)?(\S*\s*)$/s.exec(last.text) as unknown as [string, string | undefined, string];
  return element("span", "", ...show(inside.slice(0, -1)), start ?? "", element("span", "nb-together", end, sign));
}

function show(parts: Inline[], open?: OpenLink, later?: ShowLater): Node[] {
  return parts.map((part): Node => {
    switch (part.kind) {
      case "text": return document.createTextNode(keys(part.text)); // shortcuts as they are on this computer
      case "code": return element("code", "", part.text);
      case "bold": return element("strong", "", ...show(part.inside, open, later));
      case "italic": return element("em", "", ...show(part.inside, open, later));
      case "later": return later ? withSign(part.inside, part.book, later) : element("span", "", ...show(part.inside));
      case "page": {
        const link = element("a", "", ...show(part.inside));
        Object.assign(link, { href: part.address, target: "_blank", rel: "noopener noreferrer" });
        return link;
      }
      case "open": {
        if (!open) return element("span", "", ...show(part.inside));
        const link = element("button", "nb-link", ...show(part.inside));
        link.type = "button";
        link.addEventListener("click", () => open({ ...(part.file !== undefined && { file: part.file }), ...(part.name !== undefined && { name: part.name }) }));
        return link;
      }
    }
  });
}

export function showText(markdown: string, open?: OpenLink, later?: ShowLater): HTMLElement[] {
  return readBlocks(markdown).map((block) => {
    if (block.kind === "paragraph") return element("p", "", ...inline(block.text, open, later));
    if (block.kind === "list") return element(block.ordered ? "ol" : "ul", "", ...block.items.map((item) => element("li", "", ...inline(item, open, later))));
    const row = (cells: string[], tag: "th" | "td") => element("tr", "", ...cells.map((cell) => {
      const node = element(tag, "", ...inline(cell, open, later));
      if (tag === "th") (node as HTMLTableCellElement).scope = "col";
      return node;
    }));
    const table = element("div", "nb-table", element("table", "", element("thead", "", row(block.head, "th")), element("tbody", "", ...block.rows.map((cells) => row(cells, "td")))));
    table.tabIndex = 0; // a wide one scrolls, also with the keyboard
    table.setAttribute("role", "region");
    table.setAttribute("aria-label", "Table");
    return table;
  });
}
