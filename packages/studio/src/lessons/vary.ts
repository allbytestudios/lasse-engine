import type { ProgramUse } from "@lasse-engine/lessons";
import { parse, type Node } from "acorn";
import { transform } from "sucrase";

const LOOPS = /^(For|ForOf|ForIn|While|DoWhile)Statement$/;

/**
 * Changes a program to find out whether it really uses something: without its loops, with empty lists, or with every
 * value twice. If it still prints the same, that part does nothing. Returns undefined when the program has no such part.
 * The program must be free of syntax errors.
 */
export function vary(source: string, use: ProgramUse): string | undefined {
  const { code } = transform(source, { transforms: ["typescript"], disableESTransforms: true });
  const changes: { start: number; end: number; text: string }[] = [];
  let lists = 0;
  const visit = (node: Node) => {
    const text = code.slice(node.start, node.end);
    const change = (to: string) => void changes.push({ start: node.start, end: node.end, text: to });
    const called = calledMethod(node);
    if (use === "loop") {
      if (LOOPS.test(node.type) || called === "forEach") return change(";");
    } else if (node.type === "ArrayExpression") {
      lists++;
      return change(use === "list" ? "[]" : `[...${text}, ...${text}]`);
    } else if (called === "push") {
      return change(use === "list" ? ";" : `{${text};${text}}`);
    }
    children(node).forEach(visit);
  };
  visit(parse(code, { ecmaVersion: "latest", sourceType: "module" }));
  if (use === "loop" ? changes.length === 0 : lists === 0) return undefined;
  return changes.reverse().reduce((result, { start, end, text }) => result.slice(0, start) + text + result.slice(end), code);
}

/** For a line such as `list.push(1);`: "push". */
function calledMethod(node: Node): string | undefined {
  const { type, expression } = node as Node & { expression?: any };
  if (type !== "ExpressionStatement" || expression.type !== "CallExpression") return undefined;
  return expression.callee.property?.name;
}

function children(node: Node): Node[] {
  return Object.values(node).flat().filter((value): value is Node => typeof value?.type === "string");
}
