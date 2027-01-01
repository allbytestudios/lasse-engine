import { parse, type Node } from "acorn";
import { transform } from "sucrase";
import { compile, type CompileResult, type Rules } from "@lasse-engine/studio/src/tools";

type Operator = "and" | "or" | "not";
const SIGNS: Record<Operator, string> = { and: "&&", or: "||", not: "!" };
const uses = (word: Operator) =>
  `To say "${word}", JavaScript and TypeScript use \`${SIGNS[word]}\`, like C, C++, Java and C#.`;

/** An error in our own words needs nothing added, unlike one from the parser. */
export type ReadResult = CompileResult & { plain?: true };

/**
 * Reads a program, and says so when it has the "and", "or" or "not" of another language. JavaScript allows a single `&` or
 * `|`, but they work on the bits of a number, and beginners write them for `&&` and `||`. Without `bits` they are errors, and
 * the program doesn't run: that is what a red line always means.
 */
export function read(source: string, { bits = true, ...rules }: { bits?: boolean } & Rules = {}): ReadResult {
  const result = compile(source, false, rules);
  if ("error" in result && result.stopped) return { ...result, error: `${result.error}.`, plain: true };
  if ("error" in result) {
    const word = result.line === undefined ? undefined : wordIn(source.split("\n")[result.line - 1] ?? "");
    return word ? { error: `${uses(word)} The word \`${word}\` comes from other languages, such as Python.`, line: result.line!, plain: true } : result;
  }
  if (bits) return result;
  const { code } = transform(source, { transforms: ["typescript"], disableESTransforms: true });
  const single = singleSign(parse(code, { ecmaVersion: "latest", sourceType: "module", locations: true }));
  if (!single) return result;
  const word = single.sign === "&" ? "and" : "or";
  return { error: `${uses(word)} A single \`${single.sign}\` does something else: it works on the bits of a number.`, line: single.line, plain: true };
}

/** The operator that is written as a word in a line that can't be read. */
function wordIn(line: string): Operator | undefined {
  const code = line.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, '""').replace(/\/\/.*/, "");
  const between = code.match(/[\w$)\]"]\s+(and|or)\s+(?:not\s+)?[\w$("![-]/i)?.[1];
  if (between) return between.toLowerCase() as Operator;
  return /(?:[=(,&|!?:]|\b(?:if|while|return))\s*not\b\s*[\w$("[]/i.test(code) ? "not" : undefined;
}

/** The first `&` or `|` between two values. Those in types are gone by now. */
function singleSign(node: Node): { sign: "&" | "|"; line: number } | undefined {
  const { type, operator, left } = node as Node & { operator?: string; left?: Node };
  if ((type === "BinaryExpression" || type === "AssignmentExpression") && /^[&|]=?$/.test(operator!)) {
    return singleSign(left!) ?? { sign: operator![0] as "&" | "|", line: left!.loc!.end.line };
  }
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      const found = typeof child?.type === "string" ? singleSign(child as Node) : undefined;
      if (found) return found;
    }
  }
  return undefined;
}
