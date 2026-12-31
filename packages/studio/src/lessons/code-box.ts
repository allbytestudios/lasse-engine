import { glossary, type GlossaryEntry } from "@lasse-engine/lessons";
import { mountCodeBox as mount, type CodeBox, type CodeBoxOptions as Options } from "@lasse-engine/notebook/src/view/code-box";
import { wordsFrom } from "@lasse-engine/notebook/src/words";
import { read } from "./read";
import "./lessons.css";

export type { CodeBox, ProgramAbove } from "@lasse-engine/notebook/src/view/code-box";

export interface CodeBoxOptions extends Omit<Options, "words" | "read"> {
  /** Names that come with a game, with their explanations. */
  names?: Record<string, GlossaryEntry>;
}

/** The notebook's editor, with the explanations of the lessons. */
export const mountCodeBox = (parent: HTMLElement, { names, ...options }: CodeBoxOptions): CodeBox => mount(parent, {
  ...options,
  read,
  words: wordsFrom(glossary, names),
});
