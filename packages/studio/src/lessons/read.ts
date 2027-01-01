import { news } from "@lasse-engine/lessons";
import type { Rules } from "@lasse-engine/studio/src/tools";
import { read as readProgram, type ReadResult } from "@lasse-engine/notebook/src/read";

/** Reads a program in a lesson. No lesson needs a single `&` or `|`, so they are errors. */
export const read = (source: string, rules: Rules = {}): ReadResult => readProgram(source, { bits: !news.shown, ...rules });
