import { typescriptLanguage } from "@codemirror/lang-javascript";
import { madeNames } from "@lasse-engine/studio/src/tools";
import type { SyntaxNode } from "@lezer/common";
import { outlineOf } from "./closed";
import type { Notebook } from "./file";
import { programsOf } from "./programs";

/** What a word or sign means. The texts belong to a project and not to the notebook. */
export interface WordText {
  title: string;
  what: string;
  example?: string;
  /** Where to read more, such as `maps.jnote#total`. */
  topic?: string;
}

export interface Explained extends WordText {
  /** Nothing is known about it: no text, and nothing in the program makes it. */
  unknown?: true;
  /** Where it stands in the code. */
  from: number;
  to: number;
}

/**
 * The texts by word or sign. Many signs mean different things in different places, and have a key for each: `list [`, `position [`, `type [`. What stands after a dot
 * begins with one: `.push`. `withoutWords` finds what a notebook uses and nobody has explained.
 */
export type WordTexts = Readonly<Record<string, WordText>>;

/** Explains the words and signs in a program. `above` is the code of the programs above. */
export interface Words {
  at(code: string, at: number, above?: string[]): Explained | undefined;
  /** Everything in the program that has an explanation, once each. */
  all(code: string, above?: string[]): Explained[];
  /** A short text for something that is suggested after a dot, such as "push". */
  describe?(name: string): string | undefined;
}

/** The last program that was read, because one is usually asked about word by word. */
let last: { code: string; node: SyntaxNode } | undefined;
const read = (code: string): SyntaxNode => {
  if (last?.code !== code) last = { code, node: typescriptLanguage.parser.parse(code).topNode };
  return last.node;
};

/**
 * The words and signs in a notebook's programs and solutions that have no explanation, with the line where each comes first. A name that nothing creates may be the mistake that a
 * learner has to find: that is so in a program with a solution, when the solution doesn't have it any more. Someone who clicks on it reads that nothing creates it.
 */
export function withoutWords(notebook: Notebook, words: Words): { line: number; word: string }[] {
  const found = new Map<string, number>();
  for (const { program, above, solutions } of programsOf(notebook)) {
    // A program may use what still has to be written, as its solution does.
    const before = [...above, ...solutions].map(({ code }) => code);
    if (program.closed) {
      // Only what is shown needs an explanation. All of it is said to be on the first line of the block.
      const { text } = outlineOf(program.code);
      for (const { 0: word, index } of text.matchAll(/[\w$]+|[^\s\w]/g)) {
        const explained = words.at(text, index, before);
        if ((!explained || explained.unknown) && !found.has(word)) found.set(word, program.line);
      }
      continue;
    }
    for (const { code, line } of [program, ...solutions]) {
      for (const { 0: word, index } of code.matchAll(/[\w$]+|[^\s\w]/g)) {
        const explained = words.at(code, index, before);
        const toFind = explained?.unknown && code === program.code && solutions.length > 0
          && !solutions.some((solution) => [...solution.code.matchAll(/[\w$]+/g)].some((other) => other[0] === word && words.at(solution.code, other.index, before)?.unknown));
        if ((!explained || (explained.unknown && !toFind)) && !found.has(word)) found.set(word, line + code.slice(0, index).split("\n").length);
      }
    }
  }
  return [...found].map(([word, line]) => ({ line, word })).sort((a, b) => a.line - b.line);
}

const withoutTitle = (text: WordText | undefined): Partial<WordText> => {
  const { title: _, ...rest } = text ?? { title: "" };
  return rest;
};

/** Finds the right text for a place in a program. Names that the program made itself are explained from the code. `names` are extra ones, such as what comes with a game. */
export function wordsFrom(texts: WordTexts, names: WordTexts = {}): Words {
  const known = (key: string): WordText | undefined => (Object.hasOwn(texts, key) ? texts[key] : undefined);
  /** Reading more about a name leads to where its kind is explained. */
  const topicOf = (key: string) => {
    const topic = known(key)?.topic;
    return topic === undefined ? {} : { topic };
  };
  return { at: explainAt, all: explainAll, describe: (name) => known(`.${name}`)?.what.replace(/[`*]/g, "") };

  /** Explains the word or sign at a position in a program: one of JavaScript's own, or a name the program made. */
  function explainAt(code: string, at: number, above: string[] = []): Explained | undefined {
    const node = read(code).resolveInner(at, 1);
    if (node.firstChild && !["String", "TemplateString"].includes(node.name)) return undefined; // between the words
    const entry = explainNode(code, node, above);
    // The parser names keywords after themselves.
    const isKeyword = /^[a-z]+$/.test(node.name) && node.name === code.slice(node.from, node.to);
    return entry && { ...entry, ...(isKeyword && { what: `This is a **keyword**, so it's part of the language itself. ${entry.what}` }), from: node.from, to: node.to };
  }

  /** Everything in a program that has an explanation, once each, in the order it first appears. */
  function explainAll(code: string, above: string[] = []): Explained[] {
    const found = new Map<string, Explained>();
    read(code).cursor().iterate((ref) => {
      const { node } = ref;
      if (node.firstChild && node.name !== "TemplateString") return;
      const entry = explainNode(code, node, above);
      if (entry && !found.has(entry.title)) found.set(entry.title, { ...entry, from: node.from, to: node.to });
    });
    return [...found.values()];
  }

  function explainNode(code: string, node: SyntaxNode, above: string[]): (WordText & { unknown?: true }) | undefined {
    const text = code.slice(node.from, node.to);
    const parent = node.parent?.name ?? "";
    switch (node.name) {
      case "Number": return known("number");
      case "String": return known(parent === "LiteralType" ? "type text" : "text");
      case "TemplateString": case "InterpolationStart": case "InterpolationEnd": return known("template");
      case "LineComment": case "BlockComment": return known("comment");
      case "PropertyName": case "PropertyDefinition":
        if (node.name === "PropertyName" && known(`.${text}`)) return known(`.${text}`);
        if (isMethod(code, node)) {
          if (text === "constructor" && parent === "MethodDeclaration") {
            return known("constructor") ?? { title: text, what: "The **constructor** is the method that runs once for each new object, when it's created with `new`." };
          }
          return { title: text, what: `\`${text}\` is a **method**: a function that belongs to an object.`, ...withoutTitle(known("method")) };
        }
        return { ...known("property"), title: text, what: `\`${text}\` is a **property**: a value with a name that belongs to an object.` };
      case "VariableName": case "VariableDefinition": return (Object.hasOwn(names, text) ? names[text] : undefined) ?? explainName(code, text) ?? explainAbove(above, text) ?? known(text) ?? {
        title: text,
        what: `Nothing in this program creates \`${text}\`. It could be a spelling mistake, or a part of JavaScript that we don't explain here yet.`,
        unknown: true,
      };
      case "Equals": return known(parent === "TypeAliasDeclaration" ? "type =" : "set =");
      case "TypeDefinition": case "TypeName": return known(`type ${text}`) ?? explainType(code, text) ?? above.map((other) => explainType(other, text)).find(Boolean) ?? {
        title: text,
        what: `This stands where a type belongs, but nothing in this program creates a type named \`${text}\`. Either it still has to be written, or it's a spelling mistake.`,
        unknown: true,
      };
      case "Optional": return known("type ?");
      case "[": case "]": return known(parent === "ArrayType" ? "type [" : parent === "MemberExpression" ? "position [" : parent === "ArrayPattern" ? "pair [" : "list [");
      case "{": case "}": return known(parent === "ObjectType" ? "type {" : parent.startsWith("Object") ? "object {" : "block {");
      case "(": case ")": return known(parent === "ArgList" ? "call (" : parent === "ParamList" ? "input (" : parent === "ParenthesizedType" ? "type (" : "group (");
      case "<": case ">": return known(parent === "TypeArgList" ? "type <" : text);
      case ";": return known(parent === "ObjectType" ? "type ;" : parent === "ForSpec" || node.parent?.parent?.name === "ForSpec" ? "in-between ;" : "end ;");
      case "for": return known(node.parent?.getChild("ForOfSpec") ? "for of" : "for");
      case ":": return parent === "TypeAnnotation" && node.parent?.parent?.name === "FunctionDeclaration" ? known("result :") : parent === "TypeAnnotation" ? known("type :") : parent === "Property" ? known("property :") : parent.endsWith("Label") ? known("case :") : parent === "ConditionalExpression" ? known("?") : undefined;
      default: return parent === "ConditionalExpression" && text === ":" ? known("?") : known(text);
    }
  }

  /** Whether a name after a dot, in a class, in an object or in an interface is that of a function. */
  function isMethod(code: string, node: SyntaxNode): boolean {
    const parent = node.parent, above = parent?.parent;
    if (parent?.name === "MethodType") return true;
    // One with `get` or `set` is used like any other property.
    if (parent?.name === "MethodDeclaration") return !parent.getChild("get") && !parent.getChild("set");
    if (parent?.name === "Property") return parent.getChild("ParamList") !== null && !/^(get|set)\s+[\w$]/.test(code.slice(parent.from, parent.to));
    return parent?.name === "MemberExpression" && above?.name === "CallExpression" && above.firstChild?.from === parent.from && above.firstChild.to === parent.to;
  }

  /** A type that the program gave a name. */
  function explainType(code: string, name: string): WordText | undefined {
    const safe = name.replaceAll("$", "\\$");
    if (new RegExp(`\\binterface ${safe}(?![\\w$])`).test(code)) {
      return { title: name, what: `\`${name}\` is a name that the programmer chose for an **interface**: a type that describes an object. Its properties are between the curly braces after \`interface ${name}\`.`, ...topicOf("interface") };
    }
    if (new RegExp(`\\bclass ${safe}(?![\\w$])`).test(code)) {
      return { title: name, what: `\`${name}\` is a name that the programmer chose for a **class**. As a type, it means an object that was created from that class, with \`new ${name}\`.`, ...topicOf("class") };
    }
    const made = code.match(new RegExp(`\\btype ${safe} = ([^;\\n]+)`));
    return made ? { title: name, what: `\`${name}\` is a name that the programmer chose for a type. It means \`${made[1]!.trim()}\`.`, ...topicOf("type") } : undefined;
  }

  /** A name from a program above. */
  function explainAbove(above: string[], name: string): WordText | undefined {
    const source = [...above].reverse().find((program) => madeNames(program).includes(name));
    const entry = source && explainName(source, name);
    return entry ? { ...entry, what: `This comes from one of the programs above. ${entry.what}` } : undefined;
  }

  /** Says where a variable of this program comes from and where it changes. It never says what the value will be later. */
  function explainName(code: string, name: string): WordText | undefined {
    const line = (at: number) => code.slice(0, at).split("\n").length;
    const textOf = (node: SyntaxNode | null | undefined) => (node ? code.slice(node.from, node.to) : "");
    let made: SyntaxNode | undefined;
    const changed = new Set<number>();
    read(code).cursor().iterate(({ node }) => {
      if (node.name === "VariableDefinition" && textOf(node) === name) made ??= node;
      const target = node.firstChild;
      const whole = textOf(target) === name;
      const inside = target?.name === "MemberExpression" && textOf(target.firstChild) === name;
      if (node.name === "AssignmentExpression" && (whole || inside)) changed.add(line(node.from));
      if (node.name === "PostfixExpression" && (whole || inside)) changed.add(line(node.from));
      if (node.name === "CallExpression" && inside && ["push", "set", "delete"].includes(textOf(target?.lastChild))) changed.add(line(node.from));
    });
    if (!made) return undefined;
    const spec = made.parent!;
    const kind = `\`${name}\` is a name that the programmer chose`;
    if (spec.name === "ForOfSpec") {
      const list = textOf(spec.getChild("of")?.nextSibling);
      return { title: name, what: `${kind}. In each round of the loop, it's the next value of \`${list}\`.`, ...topicOf("for of") };
    }
    if (spec.name === "ArrayPattern" && spec.parent?.name === "ForOfSpec") {
      const pairs = textOf(spec.parent.getChild("of")?.nextSibling), place = spec.getChildren("VariableDefinition").findIndex((node) => textOf(node) === name);
      return { title: name, what: `${kind}. In each round of the loop, it's the ${place === 0 ? "first" : place === 1 ? "second" : "next"} part of the next pair in \`${pairs}\`, such as the ${place === 0 ? "key" : "value"} in a map.`, ...topicOf("pair [") };
    }
    if (spec.name === "FunctionDeclaration") return { title: name, what: `${kind} for a function. It's created on line ${line(made.from)}, and its lines only run when the function is called.`, ...topicOf("function") };
    if (spec.name === "ClassDeclaration") return { title: name, what: `${kind} for a **class**, a plan for a kind of object. It's created on line ${line(made.from)}, and \`new ${name}\` creates an object from it.`, ...topicOf("class") };
    if (spec.name === "ParamList" && (spec.parent?.name === "MethodDeclaration" || spec.parent?.name === "Property")) {
      const method = textOf(spec.parent.getChild("PropertyDefinition"));
      return method === "constructor"
        ? { title: name, what: `${kind} for an input of the constructor. It gets its value when an object is created with \`new\`.`, ...topicOf("constructor") }
        : { title: name, what: `${kind} for an input of the method \`${method}\`. It gets its value when that method is called.`, ...topicOf("method") };
    }
    if (spec.name === "ParamList" && spec.parent?.name === "FunctionDeclaration") {
      return { title: name, what: `${kind} for an input of the function \`${textOf(spec.parent.getChild("VariableDefinition"))}\`. It gets its value when that function is called.`, ...topicOf("function") };
    }
    if (spec.name !== "VariableDeclaration") return { title: name, what: `${kind}, on line ${line(made.from)}.` };
    const equals = made.nextSibling?.name === "Equals" ? made.nextSibling : made.nextSibling?.nextSibling;
    const start = equals?.name === "Equals" ? textOf(equals.nextSibling) : "";
    const short = start.replace(/\s+/g, " ");
    const lines = [...changed].sort((a, b) => a - b);
    return {
      title: name,
      what: [
        `${kind} for a variable. It's created on line ${line(made.from)}`,
        start ? ` and starts as \`${short.length > 60 ? `${short.slice(0, 59)}…` : short}\`.` : ", without a value yet.",
        lines.length > 0 ? ` It changes on line ${lines.join(" and ")}.` : "",
      ].join(""),
      ...topicOf("const"),
    };
  }
}
