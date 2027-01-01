// Bundles the code that runs inside the studio's sandboxed frames into strings, because those frames cannot load
// files from the site they are on. Also bundles the type checker, which runs in a worker of the page and is only loaded
// by lessons about types. Writes `src/generated/` in packages/studio, packages/notebook and packages/player.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const outDir = "packages/studio/src/generated", notebookDir = "packages/notebook/src/generated", playerDir = "packages/player/src/generated";
for (const dir of [outDir, notebookDir, playerDir]) await mkdir(dir, { recursive: true });

for (const [file, entry] of [
  [`${outDir}/runner`, "studio/src/sandbox/runner.ts"], [`${outDir}/checker`, "studio/src/checks/worker.ts"], [`${outDir}/program`, "studio/src/lessons/worker.ts"],
  [`${notebookDir}/program`, "notebook/src/worker.ts"], [`${playerDir}/runner`, "player/src/runner.ts"],
]) {
  const result = await build({
    entryPoints: [`packages/${entry}`],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    write: false,
  });
  // These sequences would end or confuse the inline <script> the code is placed in. They only occur in strings.
  const code = result.outputFiles[0].text.replace(/<(?=\/script|script|!--)/gi, "\\x3C");
  // The page that it runs in allows this script and no other (`sandbox/closed-page.ts`).
  const hash = `sha256-${createHash("sha256").update(code).digest("base64")}`;
  await writeFile(`${file}.ts`, `export default ${JSON.stringify(code)};\nexport const hash = "${hash}";\n`);
}

// The files that describe JavaScript's own functions, with everything they refer to.
const libs = {};
async function addLib(name) {
  if (libs[name]) return;
  const text = await readFile(`node_modules/typescript-js/lib/${name}`, "utf8");
  libs[name] = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n/g, "\n"); // without the comments
  for (const [, other] of text.matchAll(/<reference lib="(.+?)"/g)) await addLib(`lib.${other}.d.ts`);
}
await addLib("lib.es2023.d.ts");
await writeFile(`${outDir}/type-libs.ts`, `const libs: Record<string, string> = ${JSON.stringify(libs)};\nexport default libs;\n`);

// Everything that browsers have by name, for the message about a name that a program can't use.
const dom = await readFile("node_modules/typescript-js/lib/lib.dom.d.ts", "utf8");
const browserNames = [...new Set([...dom.matchAll(/^declare (?:var|function|const) ([\w$]+)/gm)].map(([, name]) => name))].filter((name) => name !== "console").sort();
await writeFile(`${outDir}/browser-names.ts`, `export default ${JSON.stringify(browserNames.join(" "))};\n`);

const types = await build({
  entryPoints: ["packages/studio/src/types/worker.ts"],
  bundle: true,
  minify: true,
  legalComments: "none", // the studio's LICENSE-typescript.txt has them
  format: "iife",
  target: "es2022",
  write: false,
  logLevel: "error",
});
await writeFile(`${outDir}/types.ts`, `const code: string = ${JSON.stringify(types.outputFiles[0].text)};\nexport default code;\n`);
