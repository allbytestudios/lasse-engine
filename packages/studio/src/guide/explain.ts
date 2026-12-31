import type { GameGuide } from "@lasse-engine/games/guides";
import { lineOf, type FunctionInfo } from "../outline";

/** What the guide knows about a place in the code. */
export interface Topic {
  /** The function, named part or file. */
  name: string;
  kind: "function" | "type" | "engine" | "file";
  path: string;
  what: string;
  when?: string;
  /** False when the guide doesn't know the word itself, and this is what it is part of. */
  exact: boolean;
}

export interface Place {
  path: string;
  /** Counted from 1. */
  line: number;
  word?: string | undefined;
}

/** Finds the explanation for a word in the code, or else for the smallest explained thing around it. */
export function findTopic(guide: GameGuide, functions: FunctionInfo[], source: string, { path, line, word }: Place): Topic {
  const inFile = (file: string, name: string, exact: boolean): Topic | undefined => {
    const part = guide.files[file]?.parts?.find((item) => item.name === name);
    return part && { name, kind: file === "types.ts" ? "type" : "engine", path: file, what: part.what, exact };
  };
  const taught = (name: string, exact: boolean): Topic | undefined => {
    const info = functions.find((item) => item.id === name);
    if (!info) return undefined;
    const { what, when } = guide.functions[name]!;
    return { name, kind: "function", path: info.path, what, when, exact };
  };

  if (word) {
    const known = taught(word, true) ?? inFile(path, word, true);
    if (known) return known;
    // Another file's names only mean the same thing here when they are imported.
    if (new RegExp(`^import [^;]*\\b${word.replaceAll("$", "\\$")}\\b[^;]* from `, "m").test(source)) {
      for (const file of Object.keys(guide.files)) {
        const imported = inFile(file, word, true);
        if (imported) return imported;
      }
    }
  }

  const names = [
    ...functions.filter((item) => item.path === path).map(({ id }) => id),
    ...(guide.files[path]?.parts ?? []).map(({ name }) => name),
  ];
  const lines = source.split("\n");
  const around = names
    .map((name) => ({ name, start: lineOf(source, name) }))
    .filter(({ name, start }) => surrounds(lines, name, start, line))
    .sort((a, b) => b.start - a.start)[0];
  const topic = around && (taught(around.name, false) ?? inFile(path, around.name, false));
  return topic ?? { name: path, kind: "file", path, what: guide.files[path]!.what, exact: false };
}

/** Is `line` part of the thing called `name`, which starts at `start`? Relies on the games' code being indented. */
function surrounds(lines: string[], name: string, start: number, line: number): boolean {
  const first = lines[start - 1]!;
  if (!first.includes(name) || line < start) return false;
  if (line === start) return true;
  if (/[;}]\s*$/.test(first)) return false; // it is only one line long
  const indent = first.search(/\S/);
  return !lines.slice(start, line - 1).some((text) => /^\s*[}\]]/.test(text) && text.search(/\S/) <= indent);
}
