// Tests for files of a project: for one that the test names, or for functions wherever they are.
import { typescriptLanguage } from "@codemirror/lang-javascript";
import { linkedFiles } from "./linked";
import { NO_TYPE_ERRORS, runTest, type RunOptions, type Runner, type TestResult } from "./run";
import { callsIn } from "./script";
import type { Case } from "./test-cell";

/** The files of a project, for the tests of a notebook. */
export interface TestFiles {
  /** Where the file is that the notebook calls this, or undefined when there is none. */
  find(name: string): string | undefined;
  /** The text of a file, by where it is. */
  open(path: string): string | undefined | Promise<string | undefined>;
  /** Where all files are. */
  paths(): readonly string[];
}

/** What a test is for, when that isn't the program above it: a file, or things that files export, such as functions. */
export type Tested = { file: string } | { finds: string[] };

interface Made { name: string; exported: boolean }

/** What a file makes outside of everything else. What it only passes on from another file isn't its own. */
function madeIn(source: string): Made[] {
  const made: Made[] = [], passed: string[] = [];
  for (let node = typescriptLanguage.parser.parse(source).topNode.firstChild; node; node = node.nextSibling) {
    const isExport = node.name === "ExportDeclaration", group = isExport && !node.getChild("String") ? node.getChild("ExportGroup") : null;
    // `export { a, b as c }` has the names of other lines.
    if (group) for (const one of source.slice(group.from + 1, group.to - 1).split(",")) passed.push(one.trim().split(/\s+as\s+/).at(-1)!);
    const inside = isExport ? [node.getChild("FunctionDeclaration"), node.getChild("ClassDeclaration"), node.getChild("VariableDeclaration"), node.getChild("EnumDeclaration")].find(Boolean) : node;
    if (!inside || !/^(Function|Class|Variable|Enum)Declaration$/.test(inside.name)) continue;
    for (const { from, to } of [...inside.getChildren("VariableDefinition"), ...inside.getChildren("TypeDefinition")]) made.push({ name: source.slice(from, to), exported: isExport });
  }
  return [...made.map((one) => ({ ...one, exported: one.exported || passed.includes(one.name) })), ...passed.filter((name) => name !== "" && !made.some((one) => one.name === name)).map((name) => ({ name, exported: true }))];
}

/** Runs a test for the project. Undefined when the file that it names isn't there. */
export async function runFileTest(runner: Runner, tested: Tested, cases: Case[], files: TestFiles, options: RunOptions & { types?: boolean } = {}): Promise<TestResult | undefined> {
  const open = (path: string) => files.open(path);
  if ("file" in tested) {
    const path = files.find(tested.file), source = path === undefined ? undefined : await open(path);
    if (source === undefined) return undefined;
    const result = await runTest(runner, source, cases, { ...options, file: { path: path!, open } });
    return result.problem?.line === undefined ? result : { ...result, problem: { path: path!, ...result.problem } };
  }

  const sources = new Map<string, string>(), places = new Map(tested.finds.map((name) => [name, { exported: [] as string[], hidden: [] as string[] }]));
  for (const path of files.paths()) {
    const source = path.endsWith(".ts") ? await open(path) : undefined;
    if (source === undefined) continue;
    sources.set(path, source);
    for (const { name, exported } of madeIn(source)) places.get(name)?.[exported ? "exported" : "hidden"].push(path);
  }
  const fails = (message: string): TestResult => ({ passed: false, cases: [], problem: { message } });
  for (const [name, { exported, hidden }] of places) {
    if (exported.length > 1) return fails(`\`${name}\` is in more than one file: ${exported.join(" and ")}. Keep only one of them.`);
    if (exported.length === 0) return fails(hidden.length > 0 ? `\`${name}\` is in ${hidden[0]}, but other files can't use it yet. Write \`export\` in front of it.` : `No file of the project has \`${name}\` yet.`);
  }
  const found = [...new Set([...places.values()].map(({ exported }) => exported[0]!))];

  // A file that only brings them together. Nobody sees it.
  const source = [...places].map(([name, { exported }], i) => `import { ${name} as __${i} } from "./${exported[0]}";\nexport const ${name} = __${i};`).join("\n");
  const calls = new Set(found.flatMap((path) => [...callsIn(sources.get(path)!)]));
  const result = await runTest(runner, source, cases, { ...options, calls, file: { path: "(test).ts", open } });
  if (!options.types || result.problem) return result;
  for (const path of found) {
    const linked = await linkedFiles(sources.get(path)!, { path, open }, options);
    if ("error" in linked) return { passed: false, cases: [], problem: linked.error };
    const [first] = (await runner.types({ source: sources.get(path)!, path, files: linked.sources })).problems;
    if (first) return { passed: false, cases: [{ name: NO_TYPE_ERRORS, passed: false, given: [], expected: [], actual: [], detail: `There's one in ${path}, line ${first.line}: ${first.message}` }, ...result.cases] };
  }
  return result;
}
