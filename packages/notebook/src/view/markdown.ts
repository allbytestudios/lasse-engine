// Shows the text of a notebook. It only ever makes these few elements, and everything else stays the text that it is: a file can come from anyone.
import { element } from "@lasse-engine/studio/src/parts";
import { keys } from "@lasse-engine/studio/src/tools";
import { readBlocks, readInline, type Inline } from "../markdown";

/** Opens another notebook, or a title in this one. Without it, such a link is plain text. */
export type OpenLink = (link: { file?: string; name?: string }) => void;

export const inline = (text: string, open?: OpenLink): Node[] => show(readInline(text), open);

function show(parts: Inline[], open?: OpenLink): Node[] {
  return parts.map((part): Node => {
    switch (part.kind) {
      case "text": return document.createTextNode(keys(part.text)); // shortcuts as they are on this computer
      case "code": return element("code", "", part.text);
      case "bold": return element("strong", "", ...show(part.inside, open));
      case "italic": return element("em", "", ...show(part.inside, open));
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

export function showText(markdown: string, open?: OpenLink): HTMLElement[] {
  return readBlocks(markdown).map((block) => {
    if (block.kind === "paragraph") return element("p", "", ...inline(block.text, open));
    if (block.kind === "list") return element(block.ordered ? "ol" : "ul", "", ...block.items.map((item) => element("li", "", ...inline(item, open))));
    const row = (cells: string[], tag: "th" | "td") => element("tr", "", ...cells.map((cell) => {
      const node = element(tag, "", ...inline(cell, open));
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
