// Checks notebook files without a page: their form, that every solution passes, and that the first code doesn't.
// `npm run check:notebooks -- lessons/a.jnote lessons/b.jnote`. With `--words words.json` it also names the words and signs that have no explanation.
// With `--books books.json` it also names the books in `{later 205}` that aren't in that list.
// With `--project project.json` it checks all notebooks of a project, and that their ids and titles are the ones in its list.
// It also runs their tests for the project's files. With `--finished folder`, which has the files that a learner changes as they are
// in the end, these tests must pass with them, and must not pass with the files that the project starts with.
// It runs the programs in them, so only use it for files that you trust.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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
  stdin: { contents: 'export { checkNotebook, withoutBooks, withoutWords, wordsFrom } from "./packages/notebook/src/index"; export { nodeRunner } from "./packages/notebook/src/node"; export { placesIn, readProject, seenFrom } from "./packages/workspace/src/project";', resolveDir: process.cwd() },
  bundle: true, platform: "node", format: "esm", target: "node22", write: false, logLevel: "error",
  banner: { js: 'import { createRequire } from "node:module"; import { fileURLToPath as __path } from "node:url"; const require = createRequire(import.meta.url), __filename = __path(import.meta.url), __dirname = __path(new URL(".", import.meta.url));' },
});
const folder = await mkdtemp(join(tmpdir(), "notebooks-"));
try {
  await writeFile(join(folder, "check.mjs"), outputFiles[0].text);
  const { checkNotebook, nodeRunner, placesIn, readProject, seenFrom, withoutBooks, withoutWords, wordsFrom } = await import(pathToFileURL(join(folder, "check.mjs")).href);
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
  for (const file of files) {
    const from = listed.get(file)?.path;
    const openIn = (root) => async (path) => {
      const there = seenFrom(from, path, paths);
      if (there === undefined) return undefined;
      try {
        return (await readFile(join(root, there), "utf8")).replaceAll("\r\n", "\n");
      } catch (error) {
        if (error.code === "ENOENT") return undefined;
        throw error;
      }
    };
    const around = from === undefined ? {} : { file: openIn(dirname(projectFile)), ...(finishedFolder && { finished: openIn(finishedFolder) }) };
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
