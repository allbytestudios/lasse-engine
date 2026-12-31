import { glossary, type GlossaryEntry } from "@lasse-engine/lessons";
import { wordsFrom, type Explained } from "@lasse-engine/notebook/src/words";

export type { Explained };
type Names = Record<string, GlossaryEntry>;

/** Explains the word or sign at a position in a program, with the texts of the lessons. `names` come with a game. */
export const explainAt = (code: string, at: number, above: string[] = [], names: Names = {}): Explained | undefined => wordsFrom(glossary, names).at(code, at, above);

/** Everything in a program that has an explanation, once each, in the order it first appears. */
export const explainAll = (code: string, above: string[] = [], names: Names = {}): Explained[] => wordsFrom(glossary, names).all(code, above);
