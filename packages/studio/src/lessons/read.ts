import { news } from "@lasse-engine/lessons";
import { read as readProgram, type ReadResult } from "@lasse-engine/notebook/src/read";

/** Reads a program in a lesson. No lesson needs a single `&` or `|`, so they are errors. */
export const read = (source: string): ReadResult => readProgram(source, { bits: !news.shown });
