import { spawn } from "node:child_process";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

let relay, address, pages = [];
beforeAll(async () => {
  relay = spawn(process.execPath, ["scripts/mcp.mjs"], { env: { ...process.env, LASSE_MCP_PORT: "0" }, stdio: ["ignore", "pipe", "inherit"] });
  address = await new Promise((resolve) => relay.stdout.once("data", (text) => resolve(/http:\/\/[\d.:]+/.exec(`${text}`)[0])));
});
afterAll(() => relay.kill());
afterEach(async () => {
  for (const page of pages.splice(0)) page.close();
  while ((await client()("games")).games.length > 0) await new Promise((done) => setTimeout(done, 10));
});

const post = (path, data, headers = {}) => fetch(`${address}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(data) });
/** Stands in for a page with a game. It says who was asked, or answers with `answers`. */
async function open(name, { build = "one", answers = (call) => ({ ok: true, by: name, call }) } = {}) {
  const stop = new AbortController(), calls = [], { body } = await fetch(`${address}/game/calls?name=${name}`, { signal: stop.signal });
  let ready, number;
  const isReady = new Promise((resolve) => (ready = resolve));
  void (async () => {
    let text = "";
    for await (const part of body.pipeThrough(new TextDecoderStream())) {
      const events = (text += part).split("\n\n");
      text = events.pop();
      for (const one of events) {
        const kind = /^event: (.*)$/m.exec(one)?.[1], data = JSON.parse(/^data: (.*)$/m.exec(one)?.[1] ?? "{}");
        if (kind === "hello") {
          number = data.game;
          await post("/game/hello", { game: number, build, tools: [{ name: "look", description: "", inputSchema: { type: "object", properties: {} } }] });
          ready(data.name);
        } else if (kind === "call") {
          calls.push(data);
          const answer = answers(data);
          if (answer) void post("/game/answer", { game: number, id: data.id, answer });
        }
      }
    }
  })().catch(() => {});
  const page = { name: await isReady, number, calls, close: () => stop.abort() };
  pages.push(page);
  return page;
}
/** Stands in for an MCP client that keeps its session. */
function client(path = "/mcp") {
  let session;
  const rpc = async (method, params) => {
    const response = await post(path, { jsonrpc: "2.0", id: 1, method, params }, session && { "Mcp-Session-Id": session });
    session = response.headers.get("mcp-session-id");
    return (await response.json()).result;
  };
  const call = async (name, given = {}) => JSON.parse((await rpc("tools/call", { name, arguments: given })).content[0].text);
  return Object.assign(call, { rpc });
}
const gone = async (name) => { while ((await client()("games")).games.some((one) => one.name === name)) await new Promise((done) => setTimeout(done, 10)); };

it("gives each of two games only its own commands, also at the same time", async () => {
  await open("left"), await open("right", { build: "two" });
  const call = client(), all = await Promise.all(Array.from({ length: 20 }, (_, i) => call("look", { game: i % 2 ? "left" : "right", n: i })));
  expect(all.map(({ by }) => by)).toEqual(all.map((_, i) => (i % 2 ? "left" : "right")));
  expect(all[0].game).toMatchObject({ name: "right", build: "two" });
  expect(all[0].call.given).toEqual({ n: 0 }); // the name of the game is only for the relay
});

it("doesn't guess which one is meant", async () => {
  expect((await client()("look")).setup).toMatch("no game is connected");
  const left = await open("left"), call = client();
  expect((await call("look")).by).toBe("left");
  // Another one that opens changes nothing for who plays already. Who is new has to say it.
  await open("right");
  expect((await call("look")).by).toBe("left");
  expect((await client()("look")).setup).toMatch('several games are open, so say which one with "game". There is "left", "right"');
  expect((await call("look", { game: "up" })).setup).toMatch("the game \"up\" isn't connected");
  // And when its game is gone, it doesn't get the other one.
  left.close();
  await gone("left");
  expect((await call("look")).setup).toMatch("the game \"left\" isn't connected any more. There is \"right\"");
  expect((await call("look", { game: "right" })).by).toBe("right");
  expect((await call("look")).by).toBe("right");
});

it("says once that a page was loaded again, and does nothing then", async () => {
  const before = await open("left"), call = client();
  await call("look");
  before.close();
  await gone("left");
  const now = await open("left", { build: "two" });
  expect((await call("look")).setup).toMatch("was loaded again, with build two");
  expect(now.calls).toEqual([]);
  expect((await call("look")).game).toEqual({ name: "left", page: now.number, build: "two" });
});

it("gives a second game with the same name a number, and has an address for one game", async () => {
  expect([(await open("left")).name, (await open("left")).name]).toEqual(["left", "left-2"]);
  const call = client("/mcp/left-2");
  expect((await call("look")).game.name).toBe("left-2");
  expect((await call("look", { game: "left" })).setup).toMatch("only for the game \"left-2\"");
  const names = async (one) => (await one.rpc("tools/list")).tools.map(({ name, inputSchema }) => [name, "game" in inputSchema.properties]);
  expect([await names(call), await names(client())]).toEqual([[["games", false], ["look", false]], [["games", false], ["look", true]]]);
});

it("doesn't say that something worked when its page closes, and takes no answer from another page", async () => {
  const left = await open("left", { answers: () => undefined }), right = await open("right"), waits = client()("look", { game: "left" });
  while (left.calls.length === 0) await new Promise((done) => setTimeout(done, 10));
  await post("/game/answer", { game: right.number, id: left.calls[0].id, answer: { ok: true } });
  left.close();
  expect(await waits).toMatchObject({ ok: false, setup: expect.stringContaining("isn't known") });
});

it("only listens to pages on this computer", async () => {
  expect((await post("/mcp", {}, { Origin: "https://example.com" })).status).toBe(403);
});
