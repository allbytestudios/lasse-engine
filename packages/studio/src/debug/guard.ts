import type { AnyNode, Program } from "acorn";

/** Code that goes on for this long without a pause counts as endless, in milliseconds. */
const LONGEST = 2000;
/** Looking at the clock takes longer than counting, so it only happens once in this many rounds. */
const ROUNDS = 1024;

const FUNCTIONS = ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"];
const LOOPS = ["WhileStatement", "DoWhileStatement", "ForStatement", "ForInStatement", "ForOfStatement"];

/** Lets every loop call `__jq.loop(line)` in each round, and every function `__jq.call(line)` when it begins, without moving any line. `program` must be parsed from `code` with `locations`. */
export function guardLoops(code: string, program: Program): string {
  const added: { at: number; text: string }[] = [];
  const visit = (node: AnyNode): void => {
    if (LOOPS.includes(node.type)) {
      const { body } = node as AnyNode & { body: AnyNode }, call = `__jq.loop(${node.loc!.start.line});`;
      if (body.type === "BlockStatement") added.push({ at: body.start + 1, text: call });
      else added.push({ at: body.start, text: `{${call}` });
    }
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child.type === "string") visit(child as AnyNode);
    }
    if (LOOPS.includes(node.type)) {
      const { body } = node as AnyNode & { body: AnyNode };
      if (body.type !== "BlockStatement") added.push({ at: body.end, text: "}" });
    }
    if (FUNCTIONS.includes(node.type)) {
      const { body } = node as AnyNode & { body: AnyNode }, call = `__jq.call(${node.loc!.start.line})`;
      if (body.type !== "BlockStatement") added.push({ at: body.start, text: `(${call},` }, { at: body.end, text: ")" });
      else {
        // "use strict" only counts as the first thing in a function.
        const first = body.body.filter((one) => one.type === "ExpressionStatement" && one.directive).at(-1);
        added.push({ at: first?.end ?? body.start + 1, text: `;${call};` });
      }
    }
  };
  visit(program);
  // From the back, so that the places before stay right. What ends at the same place was added from the inside out.
  return added.sort((a, b) => a.at - b.at).reduceRight((text, { at, text: more }) => text.slice(0, at) + more + text.slice(at), code);
}

export class EndlessLoop extends Error {
  constructor(readonly file: string, readonly line: number, what: "loop" | "function" = "loop") {
    super(what === "loop" ? "This loop didn't end, so it was stopped." : "Functions kept calling each other, or themselves, and didn't come to an end, so they were stopped.");
  }
}

/** Stops loops that don't end. It can't stop a single slow call of the language itself. The page does that, by closing the frame. */
export class LoopGuard {
  private rounds = 0;
  private since: number | undefined;
  private readonly pause = new MessageChannel();

  constructor(private readonly longest = LONGEST, private readonly clock = () => performance.now()) {
    // This only arrives once the code that is running has ended. Unlike a timer, it also comes quickly when the page can't be seen.
    this.pause.port1.onmessage = () => (this.since = undefined);
  }

  /** What the code of one file gets as `__jq`. */
  forFile(file: string): { loop(line: number): void; call(line: number): void } {
    const count = (line: number, what: "loop" | "function") => {
      if (++this.rounds % ROUNDS !== 0) return;
      const now = this.clock();
      if (this.since === undefined) {
        this.since = now;
        this.pause.port2.postMessage(0);
      } else if (now - this.since > this.longest) throw new EndlessLoop(file, line, what);
    };
    return { loop: (line) => count(line, "loop"), call: (line) => count(line, "function") };
  }

  close(): void { this.pause.port1.close(); }
}
