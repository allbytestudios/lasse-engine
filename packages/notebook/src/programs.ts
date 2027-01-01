// Which programs a notebook has, what each of them sees, and which tests belong to them or to a file of the project.
import type { Notebook, Program, Test, Title } from "./file";
import type { Tested } from "./project";

interface UnderTitle {
  /** The nearest title above it. */
  title?: Title;
  /** It is in an optional part, so its tests don't count. */
  optional: boolean;
}

export interface FileTest extends UnderTitle {
  tested: Tested;
  test: Test;
  solutions: Program[];
}

export interface ProgramPlace extends UnderTitle {
  program: Program;
  /** The programs that it can use, from top to bottom. */
  above: Program[];
  tests: Test[];
  solutions: Program[];
}

export const programsOf = (notebook: Notebook): ProgramPlace[] => placesOf(notebook).programs;

/** The tests for files of the project. */
export const fileTestsOf = (notebook: Notebook): FileTest[] => placesOf(notebook).files;

function placesOf({ about, parts }: Notebook): { programs: ProgramPlace[]; files: FileTest[] } {
  const programs: ProgramPlace[] = [], files: FileTest[] = [];
  let title: Title | undefined;
  let optionalFrom = Infinity;
  let above: Program[] = [];
  let now: ProgramPlace | undefined;
  /** What a solution belongs to: the last one that was tested. */
  let tested: { solutions: Program[] } | undefined;
  for (const part of parts) {
    if (part.kind === "title") {
      title = part;
      now = tested = undefined;
      if (about.shares === "title") above = [];
      if (part.level <= optionalFrom) optionalFrom = part.optional ? part.level : Infinity;
      continue;
    }
    for (const item of part.kind === "fold" ? part.parts : [part]) {
      const under = { ...(title && { title }), optional: optionalFrom < Infinity };
      if (item.kind === "test") {
        if (!item.tested) {
          now?.tests.push(item);
          tested = now;
        } else {
          const place: FileTest = { tested: item.tested, test: item, ...under, solutions: [] };
          files.push(place);
          tested = place;
        }
      }
      if (item.kind !== "program") continue;
      if (item.solution) {
        tested?.solutions.push(item);
        continue;
      }
      tested = undefined;
      now = { program: item, ...under, above: [...above], tests: [], solutions: [] };
      programs.push(now);
      above.push(item);
      if (item.closed) now = undefined;
    }
  }
  return { programs, files };
}
