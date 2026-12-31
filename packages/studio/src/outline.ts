// Reads facts about the learner's functions from a game's own code, so the guide always matches it.

export interface FunctionInfo {
  id: string;
  /** The file it is in. */
  path: string;
  /** Its first line, without the opening brace. */
  signature: string;
  /** Taught functions it calls, and those that call it. */
  uses: string[];
  usedBy: string[];
}

/** Matches a whole function. Works because the games' code always closes a function with an unindented brace. */
const FUNCTION = /^export function (\w+)(\(.*) \{\n([\s\S]*?)^\}/gm;

const normalize = (source: string) => source.replace(/\r\n?/g, "\n");

/** Describes the functions in `ids`, in that order. */
export function outline(files: { path: string; source: string }[], ids: string[]): FunctionInfo[] {
  const found = new Map<string, FunctionInfo>();
  for (const { path, source } of files) {
    for (const [, id, rest, body] of normalize(source).matchAll(FUNCTION)) {
      const uses = ids.filter((other) => other !== id && new RegExp(`\\b${other}\\(`).test(body!));
      found.set(id!, { id: id!, path, signature: `${id}${rest}`, uses, usedBy: [] });
    }
  }
  const list = ids.map((id) => {
    const info = found.get(id);
    if (!info) throw new Error(`Function not found: ${id}`);
    return info;
  });
  for (const info of list) info.usedBy = list.filter((other) => other.uses.includes(info.id)).map((other) => other.id);
  return list;
}

/** Splits a signature such as `f(a: A, b: B): C` into what the function is given and what it returns. */
export function parts(signature: string): { given: { name: string; type: string }[]; returns: string } {
  const [, given, returns] = signature.match(/^\w+\((.*?)\): (.+)$/)!;
  return {
    given: given ? given.split(", ").map((item) => ({ name: item.split(": ")[0]!, type: item.split(": ")[1]! })) : [],
    returns: returns!,
  };
}

/**
 * Which of `files` each file imports, by path. A folder counts as all of its files, and a package such as
 * "@lasse-engine/core" is listed under its short name, "core".
 */
export function imports(files: { path: string; source: string }[]): Map<string, string[]> {
  return new Map(files.map(({ path, source }) => {
    const found = [...source.matchAll(/^import .* from "(.+)";/gm)].flatMap(([, from]) => {
      if (!from!.startsWith(".")) return [from!.split("/").pop()!];
      const target = new URL(from!, `file:///${path}`).pathname.slice(1);
      return files.map((file) => file.path).filter((other) => other === `${target}.ts` || other.startsWith(`${target}/`));
    });
    return [path, [...new Set(found)]];
  }));
}

/** The line where something is defined in a file, or 1. */
export function lineOf(source: string, name: string): number {
  const defined = new RegExp(`\\b(function|const|let|class|type|interface)\\s+${name}\\b|^  (private )?${name}\\(`);
  return source.split("\n").findIndex((line) => defined.test(line)) + 1 || 1;
}

const marker = (id: string) => `${id} is not built yet`;

/** Takes the insides out of every function in `ids`, leaving a place to write them. */
export function blank(source: string, ids: string[]): string {
  return normalize(source).replace(FUNCTION, (whole, id: string, rest: string) =>
    ids.includes(id)
      ? `export function ${id}${rest} {\n  // Write your code here, in place of the next line.\n  throw new Error("${marker(id)}");\n}`
      : whole);
}

export function isBlank(source: string, id: string): boolean {
  return source.includes(marker(id));
}
