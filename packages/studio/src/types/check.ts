// Finds type errors in a learner's program. It only reads the code, and never runs it. The compiler is a large download,
// so this file is only for the worker (worker.ts) and the tests: everything else uses client.ts.
// It is TypeScript 5, the last version written in JavaScript. TypeScript 7 can't run in a browser.
import ts from "typescript-js";

export interface TypeProblem {
  /** TypeScript's own number for this kind of mistake. */
  code: number;
  message: string;
  /** Counted from the start of the learner's program. */
  line: number;
  from: number;
  to: number;
}

export interface TypeRequest {
  source: string;
  /** The programs above that this one needs, in order. */
  above?: string[];
  /** Lines to try after the program, each on its own. */
  lines?: string[];
  /** Where the program is in its project, and the files that it imports, by path. Only errors in the program itself count. */
  path?: string;
  files?: Readonly<Record<string, string>>;
}

export interface TypeReport {
  problems: TypeProblem[];
  /** For each of `lines`: why it isn't allowed, or null when it is. */
  lines: (string | null)[];
}

/** What programs can use besides the language itself. There is no page, so `name` or `status` are free to use. */
const EXTRAS = `
interface Console { log(...values: unknown[]): void; info(...values: unknown[]): void; warn(...values: unknown[]): void; error(...values: unknown[]): void }
declare var console: Console;
declare function structuredClone<T>(value: T): T;
`;

const options: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  lib: ["lib.es2023.d.ts"],
  types: [],
};

/** Makes a checker. `libs` has the files that describe JavaScript's own functions, by name. */
export function createTypeChecker(libs: Record<string, string>): (request: TypeRequest) => TypeReport {
  const files = new Map<string, ts.SourceFile>();
  let last: ts.Program | undefined;

  const read = (program: string, own: string, others: Readonly<Record<string, string>>) => {
    const text = (path: string) => (path === own ? program : path === "/extras.d.ts" ? EXTRAS : Object.hasOwn(others, path.slice(1)) ? others[path.slice(1)] : libs[path.slice(1)]);
    const host: ts.CompilerHost = {
      getSourceFile(path, language) {
        const known = files.get(path);
        const source = text(path);
        if (source === undefined) return undefined;
        if (known?.text === source) return known;
        const file = ts.createSourceFile(path, source, language, true);
        if (path !== own) files.set(path, file);
        return file;
      },
      fileExists: (path) => text(path) !== undefined,
      readFile: text,
      getDefaultLibFileName: () => "/lib.es2023.d.ts",
      getDefaultLibLocation: () => "/",
      getCurrentDirectory: () => "/",
      getCanonicalFileName: (path) => path,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      writeFile() {},
    };
    last = ts.createProgram({ rootNames: ["/extras.d.ts", own], options, host, ...(last && { oldProgram: last }) });
    const file = last.getSourceFile(own)!;
    return [...last.getSyntacticDiagnostics(file), ...last.getSemanticDiagnostics(file)]
      .filter(({ category }) => category === ts.DiagnosticCategory.Error)
      .map(({ code, messageText, start = 0, length = 0 }) => ({ code, message: ts.flattenDiagnosticMessageText(messageText, "\n"), from: start, to: start + length }));
  };

  return ({ source, above = [], lines = [], path = "program.ts", files: others = {} }) => {
    // Each program in a block of its own, as when it runs, so that a name can be made again further down.
    const before = above.map((program) => `${program}\n{\n`).join("");
    const after = "\n}".repeat(above.length);
    const end = before.length + source.length;
    const problems = read(`${before}${source}${after}`, `/${path}`, others)
      .filter(({ from }) => from >= before.length && from <= end)
      .map(({ from, to, ...problem }) => ({
        ...problem,
        line: source.slice(0, from - before.length).split("\n").length,
        from: from - before.length,
        to: Math.min(to, end) - before.length,
      }));
    if (lines.length === 0) return { problems, lines: [] };

    let program = `${before}${source}\n`;
    const places = lines.map((line) => {
      program += ";(() => {\n";
      const from = program.length;
      program += line;
      const to = program.length;
      program += "\n});\n";
      return { from, to };
    });
    const found = read(`${program}${after}`, `/${path}`, others);
    return { problems, lines: places.map((place) => found.find(({ from }) => from >= place.from && from <= place.to)?.message ?? null) };
  };
}
