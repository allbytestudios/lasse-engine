// Where a link into a code file leads: `rules.ts#damageOf`, `fight.ts#Battle.attack`, `fight.ts#attack` when only one thing is called that, or `rules.ts#12`.
import { typescriptLanguage } from "@codemirror/lang-javascript";

interface Made { name: string; line: number }

/** Everything that a file makes outside of its functions, with what it is in: `Battle`, `Battle.attack`. */
function madeIn(source: string): Made[] {
  const found: Made[] = [], around: { name: string; to: number }[] = [];
  typescriptLanguage.parser.parse(source).iterate({
    enter({ name: kind, from, to, node }) {
      if (kind === "Block" || kind === "ParamList" || kind === "TypeAnnotation") return false;
      const makes = /^(Variable|Type|Property|PrivateProperty)Definition$/.test(kind) || (kind === "PropertyName" && node.parent?.name === "EnumBody");
      if (!makes) return undefined;
      while (around.length > 0 && around.at(-1)!.to <= from) around.pop();
      const name = [...around.map((one) => one.name), source.slice(from, to).replace(/^#|^["']|["']$/g, "")].join(".");
      found.push({ name, line: source.slice(0, from).split("\n").length });
      // What comes next up to the end of the whole thing is inside it.
      const whole = node.parent!;
      if (whole.name !== "EnumBody") around.push({ name: name.slice(name.lastIndexOf(".") + 1), to: kind === "VariableDefinition" && whole.name === "VariableDeclaration" ? endOf(node) : whole.to });
      return undefined;
    },
  });
  return found;
}

/** The end of the value of a variable. `const a = {}, b = 1` has two of them in one declaration. */
function endOf(node: { nextSibling: { name: string; to: number; nextSibling: any } | null; to: number }): number {
  let end = node.to;
  for (let next = node.nextSibling; next && next.name !== "," && next.name !== ";"; next = next.nextSibling) end = next.to;
  return end;
}

/** The line that a link means, or why there is none. When several things have the name, the error comes with the first of them. */
export function placeIn(source: string, at: string): { line?: number; error?: string } {
  if (/^\d+$/.test(at)) {
    const line = Number(at), last = source.split("\n").length;
    return line >= 1 && line <= last ? { line } : { error: `it has only ${last} lines` };
  }
  const all = madeIn(source), exact = all.find(({ name }) => name === at);
  if (exact) return { line: exact.line };
  const inside = all.filter(({ name }) => name.endsWith(`.${at}`)), names = [...new Set(inside.map(({ name }) => name))];
  if (names.length === 0) return { error: `nothing in it is called \`${at}\`` };
  return { line: inside[0]!.line, ...(names.length > 1 && { error: `several things in it are called that: ${names.map((name) => `\`${name}\``).join(", ")}` }) };
}
