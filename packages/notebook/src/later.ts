// What a later book explains: a box for a paragraph, `::: Topic {later 205}`, and a sign after a word, `[word]{later 205}`. Without a number the book isn't decided yet.
import type { Mistake, Notebook } from "./file";
import { readBlocks, readInline, type Inline } from "./markdown";

/** The titles of the books, by their number: `{ "205": "C, Memory and Assembly" }`. The list belongs to a project and not to the notebook. */
export type Books = Readonly<Record<string, string>>;

/** The book of `{later 205}`, or an empty text for `{later}`. Undefined when it is something else. */
export const bookIn = (mark: string): string | undefined => /^\{later(?: ([\w.-]+))?\}$/.exec(mark)?.slice(1).map((book) => book ?? "")[0];

/** What a book is called on the page. */
export function bookName(book: string, books: Books = {}): string {
  return Object.hasOwn(books, book) ? `book ${book}, ${books[book]}` : `book ${book}`;
}

/** The words themselves, without what they look like. */
export const plainText = (parts: readonly Inline[]): string => parts.map((part) => ("inside" in part ? plainText(part.inside) : part.text)).join("");

/** Every text between the programs, line by line, so that a mistake can say where it is. */
function* linesOf({ parts }: Notebook): Generator<{ line: number; text: string }> {
  for (const part of parts) {
    for (const item of part.kind === "fold" ? part.parts : [part]) {
      if (item.kind === "text") yield* item.markdown.split("\n").map((text, i) => ({ line: item.line + i, text }));
    }
  }
}

const pieces = (parts: readonly Inline[]): Inline[] => parts.flatMap((part) => ("inside" in part ? [part, ...pieces(part.inside)] : [part]));
const piecesOf = (text: string): Inline[] => readBlocks(text).flatMap((block) => (block.kind === "paragraph" ? [block.text] : block.kind === "list" ? block.items : [...block.head, ...block.rows.flat()]))
  .flatMap((one) => pieces(readInline(one)));

/** Signs in the text that are written wrong. Otherwise they would just be shown as they were typed. */
export function wrongSigns(notebook: Notebook): Mistake[] {
  return [...linesOf(notebook)].flatMap(({ line, text }) => piecesOf(text).flatMap((part) => (part.kind === "text" ? [...part.text.matchAll(/\[[^[\]]+\](\{[^{}]*\})/g)] : []))
    .map(([, mark]) => ({ line, message: `After \`[ ]\`, \`{ }\` can have \`later\`, or \`later\` and the number of a book, such as \`{later 205}\`. This is something else: \`${mark}\`.` })));
}

/** Where the links in the text lead, without those to pages elsewhere. */
export const linksOf = (notebook: Notebook): { line: number; file?: string; name?: string }[] =>
  [...linesOf(notebook)].flatMap(({ line, text }) => piecesOf(text).flatMap((part) => (part.kind === "open" ? [{ line, ...(part.file !== undefined && { file: part.file }), ...(part.name !== undefined && { name: part.name }) }] : [])));

/** The books that a notebook names and the list doesn't have. */
export function withoutBooks(notebook: Notebook, books: Books): Mistake[] {
  const named = [
    ...notebook.parts.flatMap((part) => (part.kind === "fold" && part.later !== undefined ? [{ line: part.line, book: part.later }] : [])),
    ...[...linesOf(notebook)].flatMap(({ line, text }) => piecesOf(text).flatMap((part) => (part.kind === "later" ? [{ line, book: part.book }] : []))),
  ];
  return named.filter(({ book }) => book !== "" && !Object.hasOwn(books, book)).sort((a, b) => a.line - b.line)
    .map(({ line, book }) => ({ line, message: `There is no book \`${book}\` in the list.` }));
}
