import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Folder, serve } from "./live.mjs";

let base, root, folder, changes, problems;
const open = async () => (folder = await Folder.open(root, { onChange: (change) => changes.push(change), onProblem: (problem) => problems.push(`${problem}`) }));
const until = async (is) => { for (let i = 0; !is(); i++) { if (i > 200) throw new Error("it never happened"); await new Promise((done) => setTimeout(done, 20)); } };
const version = (path) => folder.files.get(path)?.version ?? 0;
const kept = async () => (await readdir(join(root, ".lasse-history")).catch(() => [])).filter((name) => name !== ".gitignore");

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "lasse-live-"));
  root = join(base, "game");
  [changes, problems] = [[], []];
  await mkdir(join(root, "board"), { recursive: true });
  await writeFile(join(root, "a.ts"), "one\r\ntwo\r\n");
  await writeFile(join(root, "board/jump.scene"), "{}");
});
afterEach(async () => {
  folder?.close();
  folder = undefined;
  await rm(base, { recursive: true, force: true });
});

describe("a folder that is followed", () => {
  it("has only the files of a game", async () => {
    for (const name of ["node_modules", ".git", ".lasse-history"]) {
      await mkdir(join(root, name));
      await writeFile(join(root, name, "x.ts"), "x");
    }
    await writeFile(join(root, "secret.env"), "x");
    await writeFile(join(root, "large.json"), " ".repeat(1_000_001));
    await open();
    expect([...folder.files.keys()].sort()).toEqual(["a.ts", "board/jump.scene"]);
    expect(folder.files.get("a.ts").text).toBe("one\ntwo\n");
    expect(problems).toEqual([expect.stringContaining("large.json")]);
  });

  it("tells what others change, make and delete, and keeps what was there", async () => {
    await open();
    changes.length = 0;
    await writeFile(join(root, "a.ts"), "three\n");
    await writeFile(join(root, "board/new.ts"), "new");
    await rm(join(root, "board/jump.scene"));
    await until(() => changes.length >= 3);
    expect(changes.map(({ path, text }) => [path, text]).sort()).toEqual([["a.ts", "three\n"], ["board/jump.scene", undefined], ["board/new.ts", "new"]]);
    const names = await kept();
    expect(names.map((name) => name.split(" ")[1]).sort()).toEqual(["a.ts", "board__jump.scene"]);
    expect(await readFile(join(root, ".lasse-history", names.find((name) => name.endsWith("a.ts"))), "utf8")).toBe("one\ntwo\n");
    expect(await readFile(join(root, ".lasse-history/.gitignore"), "utf8")).toBe("*\n");
  });

  it("writes what the page changes, with the line ends that the file had", async () => {
    await open();
    const { version: next } = await folder.write({ path: "a.ts", version: version("a.ts"), text: "one\nthree\n" });
    expect(await readFile(join(root, "a.ts"), "utf8")).toBe("one\r\nthree\r\n");
    await folder.write({ path: "a.ts", version: next, text: "one\nfour\n" });
    // One copy is enough for someone who types.
    expect(await kept()).toHaveLength(1);
    await folder.write({ path: "far/away/b.ts", version: 0, text: "b" });
    expect(await readFile(join(root, "far/away/b.ts"), "utf8")).toBe("b");
    await folder.write({ path: "a.ts", version: version("a.ts") });
    expect((await readdir(root)).sort()).toEqual([".lasse-history", "board", "far"]);
    expect(await kept()).toHaveLength(1);
  });

  it("never writes over what someone else just saved", async () => {
    await open();
    const old = version("a.ts");
    await writeFile(join(root, "a.ts"), "theirs");
    expect(await folder.write({ path: "a.ts", version: old, text: "mine" })).toMatchObject({ old: true, text: "theirs" });
    expect(await folder.write({ path: "board/jump.scene", version: 0, text: "mine" })).toMatchObject({ old: true, text: "{}" });
    expect(await readFile(join(root, "a.ts"), "utf8")).toBe("theirs");
  });

  it("stays inside", async () => {
    const outside = join(base, "outside");
    await mkdir(outside);
    await symlink(outside, join(root, "link"), "junction");
    await open();
    for (const path of ["../x.ts", "link/x.ts", "/x.ts", "C:/x.ts", "a\\..\\..\\x.ts", ".git/x.ts", "node_modules/x.ts", "x.mjs", "x.ts ", "", 7]) {
      await expect(folder.write({ path, version: 0, text: "x" }), `${path}`).rejects.toThrow();
    }
    await expect(folder.write({ path: "b.ts", version: 0, text: 7 })).rejects.toThrow();
    await expect(folder.write({ path: "A.ts", version: 0, text: "x" })).rejects.toThrow("other capital letters");
    expect(await readdir(outside)).toEqual([]);
  });
});

it("answers only its own page on this computer", async () => {
  const site = join(base, "site");
  await mkdir(site);
  await writeFile(join(site, "index.html"), "the page");
  await writeFile(join(base, "site.json"), "secret");
  const server = await serve(root, 0, site), { port } = server;
  const ask = (path, headers = {}, body) => new Promise((done, failed) => {
    const asked = request({ port, host: "127.0.0.1", path, method: body === undefined ? "GET" : "POST", headers: { Host: `localhost:${port}`, ...headers } }, (answer) => {
      answer.once("data", (data) => { done([answer.statusCode, `${data}`]); answer.destroy(); });
    });
    asked.on("error", failed);
    asked.end(body);
  });
  try {
    const own = { "Sec-Fetch-Site": "same-origin" }, from = { ...own, Origin: `http://localhost:${port}`, "Content-Type": "application/json" };
    expect(await ask("/")).toEqual([200, "the page"]);
    expect((await ask("/", { Host: "evil.example" }))[0]).toBe(403);
    for (const path of ["/../site.json", "/%2e%2e/site.json", "/..%5csite.json", "/nothing.js"]) expect((await ask(path))[0], path).toBe(404);
    expect((await ask("/live", own))[1]).toContain('"a.ts"');
    const change = JSON.stringify({ path: "b.ts", version: 0, text: "b" });
    for (const headers of [{}, { "Sec-Fetch-Site": "cross-site" }]) expect((await ask("/live", headers))[0]).toBe(403);
    for (const headers of [{ ...from, Origin: "null" }, { ...from, Origin: "http://localhost:1" }, { ...from, "Sec-Fetch-Site": "same-site" }, { ...from, Host: "evil.example" }]) expect((await ask("/live", headers, change))[0]).toBe(403);
    expect((await ask("/live", { ...from, "Content-Type": "text/plain" }, change))[0]).toBe(405);
    expect((await ask("/live", from, "{"))[0]).toBe(400);
    expect((await readdir(root)).includes("b.ts")).toBe(false);
    expect((await ask("/live", from, change))[0]).toBe(200);
    expect(await readFile(join(root, "b.ts"), "utf8")).toBe("b");
  } finally {
    await server.close();
  }
});
