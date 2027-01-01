import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { putList } from "./json-edit.mjs";
import { serve } from "./save.mjs";

const cue = { at: 0.18, sound: "swish" };

describe("changing one list in a JSON file", () => {
  it("leaves everything else as it is, in any style", () => {
    const styles = {
      lines: ['{\n  "b": 1.50,\n  "a": {\n    "go": { "sheet": "s",   "frames": [0,1] },\n    "x": {\n      "sheet": "s\\"}"\n    }\n  }\n}\n', "x", ',\n      "cues": [\n        { "at": 0.18, "sound": "swish" }\n      ]'],
      oneLine: ['{\n  "a": {\n    "x": { "sheet": "s", "frames": [0, 1] }\n  },\n  "z": 1e3\n}', "x", ', "cues": [{ "at": 0.18, "sound": "swish" }]'],
      tight: ['{"a":{"x":{"sheet":"s","frames":[0,1]}},"z":[]}', "x", ',"cues":[{"at":0.18,"sound":"swish"}]'],
      tabs: ['\uFEFF{\r\n\t"a": {\r\n\t\t"x": {\r\n\t\t\t"sheet": "s"\r\n\t\t}\r\n\t}\r\n}\r\n', "x", ',\r\n\t\t\t"cues": [\r\n\t\t\t\t{ "at": 0.18, "sound": "swish" }\r\n\t\t\t]'],
    };
    for (const [text, name, added] of Object.values(styles)) {
      const changed = putList(text, ["a", name], "cues", [cue]);
      expect(changed.replace(added, "")).toBe(text);
      expect(changed).not.toBe(text);
      // Again is the same, and without any the key goes and the file is as it was.
      expect(putList(changed, ["a", name], "cues", [cue])).toBe(changed);
      expect(putList(changed, ["a", name], "cues", [])).toBe(text);
    }
  });

  it("finds the list wherever it is, and says when there is no such place", () => {
    expect(putList('{"x":{"cues":[1,{"cues":2}],"b":1}}', ["x"], "cues", [])).toBe('{"x":{"b":1}}');
    expect(putList('{"x":{"cues":[]}}', ["x"], "cues", [cue])).toBe('{"x":{"cues":[{"at":0.18,"sound":"swish"}]}}');
    expect(putList('{"x": {}}', ["x"], "cues", [cue])).toBe('{"x": { "cues": [{ "at": 0.18, "sound": "swish" }] }}');
    expect(() => putList('{"x":[1]}', ["x"], "cues", [cue])).toThrow('the file has no "x"');
    expect(() => putList('{"x":', ["x"], "cues", [cue])).toThrow();
  });
});

describe("the program that saves", () => {
  const PORT = 18_971, text = '{\n  "hero": {\n    "swing": { "sheet": "s", "frames": [0, 1] }\n  }\n}\n';
  let base, folder, server;
  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "lasse-save-"));
    folder = join(base, "game");
    for (const inside of ["game/.git", "game/node_modules", "game-other"]) await mkdir(join(base, inside), { recursive: true });
    server = await serve(folder, PORT);
  });
  afterAll(async () => {
    await new Promise((done) => server.close(done));
    await rm(base, { recursive: true, force: true });
  });
  beforeEach(async () => { for (const file of ["game/a.json", "game/.git/a.json", "game/node_modules/a.json", "game-other/a.json", "a.json", "game/a.txt"]) await writeFile(join(base, file), text); });

  const ask = (body, { origin = "http://localhost:5188", host = `127.0.0.1:${PORT}`, method = "POST", type = "application/json" } = {}) => new Promise((done, failed) => {
    const sent = request({ port: PORT, host: "127.0.0.1", path: "/cues", method, agent: false, headers: { host, "content-type": type, ...(origin && { origin }) } }, async (response) => {
      let all = "";
      for await (const part of response) all += part;
      done({ status: response.statusCode, error: all && JSON.parse(all).error, allowed: response.headers["access-control-allow-origin"] });
    });
    sent.on("error", failed);
    sent.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  const good = { file: "a.json", path: ["hero", "swing"], cues: [cue], before: [] };
  const now = (file) => readFile(join(base, file), "utf8");

  it("writes the cues and nothing else", async () => {
    expect(await ask(good)).toMatchObject({ status: 200, allowed: "http://localhost:5188" });
    expect(await now("game/a.json")).toBe(text.replace("[0, 1]", '[0, 1], "cues": [{ "at": 0.18, "sound": "swish" }]'));
    expect((await readdir(folder)).sort()).toEqual([".git", "a.json", "a.txt", "node_modules"]);
  });

  it("doesn't write over what someone else has changed", async () => {
    await ask(good);
    expect(await ask({ ...good, cues: [] })).toMatchObject({ status: 400, error: expect.stringContaining("changed by someone else") });
    expect(await ask({ ...good, cues: [], before: [cue] })).toMatchObject({ status: 200 });
    expect(await now("game/a.json")).toBe(text);
  });

  it("stays in its folder", async () => {
    // A link out of the folder. Windows allows this kind without special rights.
    await symlink(join(base, "game-other"), join(folder, "link"), "junction");
    for (const file of ["../a.json", "../game-other/a.json", join(base, "a.json"), "link/a.json", "node_modules/a.json", ".git/a.json", "a.txt", "none.json", "", 5, "x/../../a.json"]) expect(await ask({ ...good, file }), String(file)).toMatchObject({ status: 400 });
    for (const file of ["a.json", "game-other/a.json", "game/.git/a.json", "game/node_modules/a.json", "game/a.txt"]) expect(await now(file), file).toBe(text);
  });

  it("only listens to pages on this computer", async () => {
    for (const other of [{ origin: "https://example.com" }, { origin: undefined }, { origin: "null" }, { origin: "http://localhost.example.com" }, { host: "example.com" }, { origin: "https://example.com", method: "OPTIONS" }]) {
      const { status, allowed } = await ask(good, { ...other, ...("origin" in other && other.origin === undefined && { origin: "" }) });
      expect([status, allowed], JSON.stringify(other)).toEqual([403, undefined]);
    }
    expect(await now("game/a.json")).toBe(text);
  });

  it("refuses what isn't a cue or a place", async () => {
    for (const wrong of [{ cues: [{ at: "x" }] }, { cues: [{ at: 1, more: 2 }] }, { cues: {} }, { path: ["hero", "jump"] }, { path: ["__proto__"] }, { path: "hero" }, { path: ["hero", "swing", "frames"] }]) expect(await ask({ ...good, ...wrong }), JSON.stringify(wrong)).toMatchObject({ status: 400 });
    expect((await ask("{")).status).toBe(400);
    expect((await ask("null")).status).toBe(400);
    expect((await ask({ ...good, cues: Array.from({ length: 20_000 }, () => cue) })).status).toBe(400);
    expect(await now("game/a.json")).toBe(text);
  });
});
