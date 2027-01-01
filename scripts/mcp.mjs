// Passes commands on from MCP to a game that runs on a page, and its answers back. It has no logic of its own: the game brings its tools along (packages/interface).
// Start it with `npm run mcp`, and open a game that calls `connectGame`. MCP clients use http://127.0.0.1:8170/mcp. Only this computer can reach it.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.LASSE_MCP_PORT ?? 8170), LONGEST = 11 * 60_000, LARGEST = 20_000_000;
/** The page that plays now: the one that came last. */
let game;
let count = 0;
const waiting = new Map();

const isLocal = (host) => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host ?? "");
/** A website that someone has open could try to talk to this. Only pages from this computer may. */
function isAllowed({ headers: { host, origin } }) {
  if (!isLocal(host)) return false;
  if (origin === undefined) return true;
  try {
    return isLocal(new URL(origin).host);
  } catch {
    return false;
  }
}
async function bodyOf(request) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    if ((size += part.length) > LARGEST) throw new Error("too large");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}
const setup = (about) => ({ ok: false, setup: about });

function ask(name, given) {
  if (!game?.tools) return Promise.resolve(setup("no game is connected. Open its page on this computer"));
  const id = ++count, { stream, number } = game;
  return new Promise((resolve) => {
    const timer = setTimeout(() => end(setup("the page doesn't answer")), LONGEST);
    const end = (answer) => {
      clearTimeout(timer);
      waiting.delete(id);
      resolve(answer);
    };
    waiting.set(id, { end, number });
    stream.write(`event: call\ndata: ${JSON.stringify({ id, name, given })}\n\n`);
  });
}
function lost(number, about) {
  for (const one of [...waiting.values()]) if (one.number === number) one.end(setup(about));
}

async function rpc({ id, method, params = {} }) {
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  if (method === "initialize") return reply({ protocolVersion: params.protocolVersion ?? "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "lasse-game", version: "1" }, instructions: "Plays and tests a game made with Lasse Engine that is open on this computer. Begin with `look`. An answer with `setup` says nothing about the game: the page is closed, paused or gone." });
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools: game?.tools ?? [] });
  if (method === "tools/call") {
    const { picture, ...answer } = await ask(params.name, params.arguments ?? {}), image = /^data:(image\/\w+);base64,(.*)$/.exec(picture ?? "");
    return reply({ content: [{ type: "text", text: JSON.stringify(answer) }, ...(image ? [{ type: "image", mimeType: image[1], data: image[2] }] : [])], isError: answer.setup !== undefined || answer.why === "bad command" });
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `there is no method ${method}` } };
}

const server = createServer(async (request, response) => {
  const { method, url = "", headers: { origin } } = request, path = url.split("?")[0];
  const answer = (status, data) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(data === undefined ? "" : JSON.stringify(data));
  };
  if (!isAllowed(request)) return answer(403, { error: "only for this computer" });
  if (origin) for (const [name, value] of Object.entries({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Private-Network": "true", Vary: "Origin" })) response.setHeader(name, value);
  if (method === "OPTIONS") return answer(204);
  try {
    if (path === "/game/calls" && method === "GET") {
      response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      if (game) {
        lost(game.number, "another page with a game has taken over");
        game.stream.end("event: over\ndata: {}\n\n");
      }
      const mine = (game = { stream: response, number: ++count, tools: undefined });
      response.write(`retry: 1000\nevent: hello\ndata: ${JSON.stringify({ game: mine.number })}\n\n`);
      const beat = setInterval(() => response.write(": still here\n\n"), 15_000);
      request.on("close", () => {
        clearInterval(beat);
        lost(mine.number, "the page with the game was closed");
        if (game === mine) game = undefined;
      });
    } else if (path === "/game/hello" && method === "POST") {
      const { game: number, build, tools } = await bodyOf(request);
      if (game?.number === number) Object.assign(game, { build, tools });
      console.log(`a game is connected, build ${build}`);
      answer(200, {});
    } else if (path === "/game/answer" && method === "POST") {
      const { id, answer: given } = await bodyOf(request);
      waiting.get(id)?.end(given);
      answer(200, {});
    } else if (path === "/mcp" && method === "POST") {
      const asked = await bodyOf(request), session = request.headers["mcp-session-id"] ?? randomUUID();
      response.setHeader("Mcp-Session-Id", session);
      const answers = (await Promise.all([asked].flat().filter(({ id }) => id !== undefined).map(rpc)));
      if (answers.length === 0) answer(202);
      else answer(200, Array.isArray(asked) ? answers : answers[0]);
    } else if (path === "/mcp" && method === "DELETE") answer(200, {});
    else answer(path === "/mcp" ? 405 : 404, { error: "not here" });
  } catch (error) {
    if (!response.headersSent) answer(400, { error: error instanceof Error ? error.message : String(error) });
  }
});
server.requestTimeout = 0;
server.listen(PORT, "127.0.0.1", () => console.log(`MCP: http://127.0.0.1:${PORT}/mcp`));
