// The files that a tested file imports, and the ones that those import, ready to run in one script.
import { typescriptLanguage } from "@codemirror/lang-javascript";
import { parse } from "acorn";
import { transform } from "sucrase";
import { read } from "./read";
import type { Problem } from "./script";

/** Where a tested file is in its project, and how to get the others. Paths are seen from the same place as its own. */
export interface FilesAround {
  path: string;
  open(path: string): string | undefined | Promise<string | undefined>;
}

export interface LinkedFile {
  path: string;
  source: string;
  /** Every line is where it was in the file. */
  code: string;
  /** Which file each address in an import means. */
  links: Record<string, string>;
}

export interface Linked {
  path: string;
  links: Record<string, string>;
  files: LinkedFile[];
  /** All files that the type checker needs, by path. Some are only imported for their types, so they don't run. */
  sources: Record<string, string>;
}

/** Finds all files that `source` needs, or says what is wrong with one of them. */
export async function linkedFiles(source: string, { path, open }: FilesAround, { bits = true } = {}): Promise<Linked | { error: Problem }> {
  const files = new Map<string, LinkedFile>();
  /** What was wrong first. */
  let error: Problem | undefined;

  async function linksOf(text: string, from: string): Promise<Record<string, string>> {
    const links: Record<string, string> = {}, where = from === path ? {} : { path: from };
    const code = transform(text, { transforms: ["typescript"], disableESTransforms: true }).code;
    for (const node of parse(code, { ecmaVersion: "latest", sourceType: "module", locations: true }).body) {
      if (error || !("source" in node) || !node.source) continue;
      const to = String(node.source.value), line = node.loc!.start.line;
      if (!/^\.{1,2}\//.test(to)) {
        error = { message: `This file imports "${to}". A test in a notebook can only use the project's own files.`, line, ...where };
        continue;
      }
      const found = await nearest(placesOf(to, from));
      if (found === undefined) error ??= { message: `There is no file "${to}".`, line, ...where };
      else links[to] = found;
    }
    return links;
  }

  /** The first of these that is there. It is read along with everything that it needs itself. */
  async function nearest(names: string[]): Promise<string | undefined> {
    for (const name of names) {
      if (name === path || files.has(name)) return name;
      const text = await open(name);
      if (text === undefined) continue;
      const compiled = read(text, { bits });
      if ("error" in compiled) {
        error ??= { message: compiled.error, path: name, ...(compiled.line !== undefined && { line: compiled.line }) };
        return name;
      }
      const file: LinkedFile = { path: name, source: text, code: transform(text, { transforms: ["typescript", "imports"], disableESTransforms: true }).code, links: {} };
      files.set(name, file); // before its own imports, because two files can need each other
      file.links = await linksOf(text, name);
      return name;
    }
    return undefined;
  }

  const links = "error" in read(source, { bits }) ? {} : await linksOf(source, path);
  if (error) return { error };
  const sources = Object.fromEntries([...files.values()].map((one) => [one.path, one.source]));
  return { path, links, files: [...files.values()], sources: await withTypes(source, { path, open }, sources) };
}

/** Where an import can lead to, seen from the file that has it. */
function placesOf(to: string, from: string): string[] {
  const target = decodeURI(new URL(to, `file:///${from}`).pathname.slice(1));
  return [target, `${target}.ts`, `${target}/index.ts`].filter((name) => name.endsWith(".ts"));
}

/** Adds the files that are only imported for their types. Compiling takes those imports away, so they are read from the file itself. What is missing is left to the type checker. */
async function withTypes(source: string, { path, open }: FilesAround, known: Record<string, string>): Promise<Record<string, string>> {
  const sources = { ...known }, toRead: [path: string, text: string][] = [[path, source], ...Object.entries(known)];
  for (const [from, text] of toRead) {
    for (const to of importsIn(text)) {
      if (!/^\.{1,2}\//.test(to)) continue;
      for (const name of placesOf(to, from)) {
        if (name === path || Object.hasOwn(sources, name)) break;
        const found = await open(name);
        if (found === undefined) continue;
        sources[name] = found;
        toRead.push([name, found]);
        break;
      }
    }
  }
  return sources;
}

/** Every address that a file imports or exports from, also for types only. */
function importsIn(source: string): string[] {
  const found: string[] = [];
  for (let node = typescriptLanguage.parser.parse(source).topNode.firstChild; node; node = node.nextSibling) {
    if (node.name !== "ImportDeclaration" && node.name !== "ExportDeclaration") continue;
    const address = node.getChild("String");
    if (address) found.push(source.slice(address.from + 1, address.to - 1));
  }
  return found;
}
