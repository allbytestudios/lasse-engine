// Checks notebook files without a page: their form, that every solution passes, and that the first code doesn't.
// `npm run check:notebooks -- lessons/a.jnote lessons/b.jnote`. With `--words words.json` it also names the words and signs that have no explanation.
// With `--books books.json` it also names the books in `{later 205}` that aren't in that list.
// With `--project project.json` it checks all notebooks of a project, and that their ids and titles are the ones in its list.
// It also runs their tests for the project's files. With `--finished folder`, which has the files that a learner changes as they are
// in the end, these tests must pass with them, and must not pass with the files that the project starts with.
// New files can be in that folder too. One that should be gone in the end is there without any text.
// It runs the programs in them, so only use it for files that you trust.
import { access, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const files = process.argv.slice(2);
const option = files.indexOf("--words"), wordsFile = option < 0 ? undefined : files.splice(option, 2)[1];
const booksAt = files.indexOf("--books"), booksFile = booksAt < 0 ? undefined : files.splice(booksAt, 2)[1];
const projectAt = files.indexOf("--project"), projectFile = projectAt < 0 ? undefined : files.splice(projectAt, 2)[1];
const finishedAt = files.indexOf("--finished"), finishedFolder = finishedAt < 0 ? undefined : files.splice(finishedAt, 2)[1];
if (finishedFolder && !projectFile) {
  console.error("--finished needs --project");
  process.exit(2);
}
if (files.length === 0 && !projectFile) {
  console.error("Which files? npm run check:notebooks -- one.jnote two.jnote");
  process.exit(2);
}
const { outputFiles } = await build({
  stdin: { contents: 'export { checkNotebook, withoutBooks, withoutWords, wordsFrom } from "./packages/notebook/src/index"; export { nodeRunner } from "./packages/notebook/src/node"; export { placesIn, readProject, resolve } from "./packages/workspace/src/project";', resolveDir: process.cwd() },
  bundle: true, platform: "node", format: "esm", target: "node22", write: false, logLevel: "error",
  banner: { js: 'import { createRequire } from "node:module"; import { fileURLToPath as __path } from "node:url"; const require = createRequire(import.meta.url), __filename = __path(import.meta.url), __dirname = __path(new URL(".", import.meta.url));' },
});
const folder = await mkdtemp(join(tmpdir(), "notebooks-"));
try {
  await writeFile(join(folder, "check.mjs"), outputFiles[0].text);
  const { checkNotebook, nodeRunner, placesIn, readProject, resolve, withoutBooks, withoutWords, wordsFrom } = await import(pathToFileURL(join(folder, "check.mjs")).href);
  const runner = nodeRunner();
  const words = wordsFile && wordsFrom(JSON.parse(await readFile(wordsFile, "utf8")));
  const books = booksFile && JSON.parse(await readFile(booksFile, "utf8"));
  const ids = new Map();
  /** What the project's list says about each file. */
  const listed = new Map(), paths = [];
  if (projectFile) {
    for (const { file } of placesIn(readProject(JSON.parse(await readFile(projectFile, "utf8"))))) {
      if (file.path) paths.push(file.path);
      if (!file.path?.endsWith(".jnote")) continue;
      const path = join(dirname(projectFile), file.path);
      listed.set(path, file);
      if (!files.includes(path)) files.push(path);
    }
  }
  /** The files of the list that are really there, and those in the finished folder, which can have new ones. */
  const there = [], changed = [];
  for (const path of paths) await access(join(dirname(projectFile), path)).then(() => there.push(path), () => {});
  if (finishedFolder) for (const one of await readdir(finishedFolder, { recursive: true, withFileTypes: true })) if (one.isFile()) changed.push(join(one.parentPath, one.name).slice(join(finishedFolder, sep).length).replaceAll(sep, "/"));
  for (const file of files) {
    const from = listed.get(file)?.path;
    /** The project's files for this notebook. Those in the later folders take the place of the ones before. */
    const filesIn = (...roots) => {
      const all = new Map(roots.flatMap(([root, paths]) => paths.map((path) => [path, join(root, path)])));
      return {
        // Seen from the notebook, or else from the project.
        find: (path) => [resolve(from, path), path].find((one) => one !== undefined && all.has(one)),
        open: async (path) => (all.has(path) ? (await readFile(all.get(path), "utf8")).replaceAll("\r\n", "\n") : undefined),
        paths: () => [...all.keys()],
      };
    };
    const start = [projectFile && dirname(projectFile), there];
    const around = from === undefined ? {} : { files: filesIn(start), ...(finishedFolder && { finished: filesIn(start, [finishedFolder, changed]) }) };
    const { notebook, mistakes, unchecked } = await checkNotebook(await readFile(file, "utf8"), runner, around);
    if (words && notebook) for (const { line, word } of withoutWords(notebook, words)) mistakes.push({ line, message: `There is no explanation for \`${word}\`.` });
    if (books && notebook) mistakes.push(...withoutBooks(notebook, books));
    const id = notebook?.about.id, entry = listed.get(file);
    if (notebook && entry) {
      for (const what of ["id", "title"]) if (entry[what] !== notebook.about[what]) mistakes.push({ line: 1, message: `Its ${what} is \`${notebook.about[what]}\`, but the project calls it \`${entry[what]}\`.` });
    }
    if (id && ids.has(id)) mistakes.push({ line: 1, message: `The id \`${id}\` is also used by ${ids.get(id)}.` });
    if (id) ids.set(id, file);
    console.log(`${mistakes.length === 0 ? "good " : "WRONG"}  ${file}`);
    for (const { line, message } of mistakes) console.log(`       ${file}:${line} ${message}`);
    for (const { line, message } of unchecked) console.log(`       ${file}:${line} not checked: ${message}`);
    if (mistakes.length > 0) process.exitCode = 1;
  }
} finally {
  await rm(folder, { recursive: true });
}
