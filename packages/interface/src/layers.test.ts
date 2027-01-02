import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Knowledge goes one way (docs/engine/LAYERS.md): the interface knows the game, and nothing below knows of the interface.
const importsOf = (folder: string) => readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".ts") && !file.includes("generated"))
  .flatMap((file) => [...readFileSync(`${folder}/${file}`, "utf8").matchAll(/(?<!")(?:from|import)\s*\(?\s*"([^"]+)"/g)].map(([, from]) => ({ file, from: from! })));

it("keeps the layers apart", () => {
  for (const below of ["core", "wasm", "render", "audio", "assets", "world", "player"]) {
    const all = importsOf(`packages/${below}/src`);
    expect(all.filter(({ from }) => from.startsWith("@lasse-engine/interface") || from.includes("/interface/src")), below).toEqual([]);
  }
  expect(importsOf("packages/world/src").length).toBeGreaterThan(50);
  const used = new Set(importsOf("packages/interface/src").filter(({ file, from }) => !file.endsWith(".test.ts") && !from.startsWith(".")).map(({ from }) => from));
  expect([...used].sort()).toEqual(["@lasse-engine/core", "@lasse-engine/world"]);
  // Whoever plays knows only the interface, and the interface nothing of who plays.
  expect([...new Set(importsOf("packages/autoplay/src").filter(({ file, from }) => !file.endsWith(".test.ts") && !from.startsWith(".")).map(({ from }) => from))]).toEqual(["@lasse-engine/interface"]);
  expect(importsOf("packages/interface/src").filter(({ from }) => from.includes("autoplay"))).toEqual([]);
  // The relay only passes things on, so it needs nothing from here.
  expect([...readFileSync("scripts/mcp.mjs", "utf8").matchAll(/from "([^"]+)"/g)].map(([, from]) => from)).toEqual(["node:crypto", "node:http"]);
});
