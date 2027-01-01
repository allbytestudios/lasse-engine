import { FileError, named } from "../files";
import { node, readCommand, type About, type Command } from "./parts";

/** A command in the middle of a text: it happens when the text has got there. */
export interface InText { /** After this many letters. */ at: number; command: Command }

/** `@name` or `@name{value}`, and `@@` for an @ that is only a letter. */
const MARKS = /@@|@([a-zA-Z]\w*)(?:\{([^{}]*)\})?/g;

/**
 * Takes the commands out of a text of the project, such as `"Really?@emote{question} @delay{0.5}Well..."`. They are the same commands as in an event. What is in the
 * braces goes to the field that the command says, and whoever speaks is its `who`. `@fact{coins}` is replaced by what the game remembers.
 */
export function readText(source: string, where: string, about: About, memory?: ReadonlyMap<string, unknown>): { text: string; commands: InText[] } {
  const commands: InText[] = [];
  let text = "", from = 0;
  const add = (part: string) => {
    // A space that only separates a command from the text isn't part of either.
    text += text === "" && commands.length > 0 ? part.trimStart() : part;
  };
  for (const found of source.matchAll(MARKS)) {
    add(source.slice(from, found.index));
    from = found.index + found[0].length;
    const [whole, name, value = ""] = found, at = `${where}, ${whole}`;
    if (name === undefined) text += "@";
    else if (name === "fact") {
      if (about.facts && !about.facts.has(value)) throw new FileError(at, `there is no fact "${value}". There is ${[...about.facts.keys()].map((one) => `"${one}"`).join(", ")}`);
      text += String(memory?.get(value) ?? 0);
    } else {
      const kind = named(about.kinds.commands, name, "command", `${at} (an @ that is only a letter is written @@)`);
      if (!kind.inText) throw new FileError(at, "this command can't be in a text");
      const file = { do: name, ...(kind.fields.who === node && { who: "speaker" }), ...kind.inText(value) };
      commands.push({ at: [...text].length, command: readCommand(file, at, { ...about, inText: true }) });
    }
  }
  add(source.slice(from));
  if (commands.length > 0) text = text.trimEnd();
  const length = [...text].length;
  return { text, commands: commands.map(({ at, command }) => ({ at: Math.min(at, length), command })) };
}
