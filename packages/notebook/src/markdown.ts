// Reads the text between programs: paragraphs, lists, tables, and what is inside a line. Needs no page.
import { bookIn } from "./later";

export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "bold" | "italic"; inside: Inline[] }
  /** A page elsewhere, always https. */
  | { kind: "page"; address: string; inside: Inline[] }
  /** Another notebook, a title in one, or both. */
  | { kind: "open"; file?: string; name?: string; inside: Inline[] }
  /** A word that a later book explains. The book is empty when it isn't decided yet. */
  | { kind: "later"; book: string; inside: Inline[] };

const ITEM = /^(?:([-*])|(\d+)\.) +(.*)$/;

export function readBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.split("\n");
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (line.trimStart().startsWith("|") && /^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(lines[i + 1] ?? "")) {
      const head = cellsOf(line), rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i]!.trimStart().startsWith("|"); i++) {
        const cells = cellsOf(lines[i]!);
        rows.push(head.map((_, at) => cells[at] ?? ""));
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }
    const first = ITEM.exec(line);
    if (first) {
      const ordered = first[2] !== undefined, items: string[] = [];
      for (; i < lines.length; i++) {
        const item = ITEM.exec(lines[i]!);
        if (item && (item[2] !== undefined) === ordered) items.push(item[3]!);
        else if (!item && /^\s+\S/.test(lines[i]!)) items.push(`${items.pop()} ${lines[i]!.trim()}`); // the item goes on
        else break;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const text = [line.trim()];
    for (i++; i < lines.length && !ITEM.test(lines[i]!) && !lines[i]!.trimStart().startsWith("|"); i++) text.push(lines[i]!.trim());
    blocks.push({ kind: "paragraph", text: text.join(" ") });
  }
  return blocks;
}

/** The cells in a row. A `|` between backticks, or after a backslash, doesn't end one. */
function cellsOf(row: string): string[] {
  const cells: string[] = [];
  let cell = "", inCode = false;
  const text = row.trim().replace(/^\|/, "");
  for (let i = 0; i < text.length; i++) {
    const sign = text[i]!;
    if (sign === "\\" && text[i + 1] === "|") cell += text[++i];
    else if (sign === "|" && !(inCode && text.indexOf("`", i) >= 0)) {
      cells.push(cell.trim());
      cell = "";
    } else {
      if (sign === "`") inCode = !inCode;
      cell += sign;
    }
  }
  if (cell.trim() !== "") cells.push(cell.trim());
  return cells;
}

const INLINE = /(`+)(.+?)\1(?!`)|\*\*(?=\S)(.+?\S|\S)\*\*|(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])|\[([^\[\]]+)\](?:\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)|(\{later(?: [\w.-]+)?\}))/;

export function readInline(text: string): Inline[] {
  const parts: Inline[] = [];
  const plain = (piece: string) => void (piece !== "" && parts.push({ kind: "text", text: piece }));
  for (let found; (found = INLINE.exec(text)); text = text.slice(found.index + found[0].length)) {
    plain(text.slice(0, found.index));
    const [whole, , code, bold, italic, label, address, later] = found;
    if (code !== undefined) parts.push({ kind: "code", text: /^ .*\S.* $/.test(code) ? code.slice(1, -1) : code });
    else if (bold !== undefined) parts.push({ kind: "bold", inside: readInline(bold) });
    else if (italic !== undefined) parts.push({ kind: "italic", inside: readInline(italic) });
    else if (later !== undefined) parts.push({ kind: "later", book: bookIn(later)!, inside: readInline(label!) });
    else {
      const target = readAddress(address!);
      if (target) parts.push({ ...target, inside: readInline(label!) });
      else plain(whole);
    }
  }
  plain(text);
  return parts;
}

/** Only pages over https, files of the project, and titles. Behind a code file, the name is what it makes: `rules.ts#damageOf`, `fight.ts#Battle.attack`. Anything else, such as `javascript:`, isn't a link. */
function readAddress(address: string): { kind: "page"; address: string } | { kind: "open"; file?: string; name?: string } | undefined {
  if (/^https:\/\/[^\s/]/.test(address) && URL.canParse(address)) return { kind: "page", address };
  const [, file, name] = /^([\w-]+(?:\/[\w-]+)*\.(?:jnote|ts|scene|json))?(?:#([\w$.-]+))?$/.exec(address) ?? [];
  return file || name ? { kind: "open", ...(file && { file }), ...(name && { name }) } : undefined;
}
