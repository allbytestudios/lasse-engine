// Passes commands on from MCP to a game that runs on a page, and its answers back. It has no logic of its own: the game brings its tools along (packages/interface).
// Start it with `npm run mcp`, and open a game that calls `connectGame`. MCP clients use http://127.0.0.1:8170/mcp, or /mcp/left for only the game "left". Only this computer can reach it.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.LASSE_MCP_PORT ?? 8170), LONGEST = 11 * 60_000, LARGEST = 20_000_000;
/** The open pages with a game, by their names. None ever takes the place of another one. */
const games = new Map();
/** Which games a client has played, and the number of the page that had each. With one game it doesn't have to say which. */
const clients = new Map();
let count = 0, lastTools = [];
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

/** Which game is meant. It never guesses: with several open games and no name, nobody gets the command. */
function gameFor(played, named) {
  const open = [...games.values()], which = open.length === 0 ? "No game is connected" : `There is ${open.map(({ name }) => `"${name}"`).join(", ")}`;
  if (named !== undefined) for (const name of played.keys()) if (!games.has(name)) played.delete(name);
  const name = named ?? (played.size === 1 ? [...played.keys()][0] : played.size === 0 && open.length === 1 ? open[0].name : undefined);
  if (name === undefined) return open.length === 0 ? setup("no game is connected. Open its page on this computer") : setup(`several games are open, so say which one with "game". ${which}`);
  const game = games.get(name), before = played.get(name);
  if (!game?.tools) return setup(game ? `the game "${name}" is just opening` : `the game "${name}" isn't connected${before === undefined ? "" : " any more"}. ${which}`);
  played.set(name, game.number);
  if (before !== undefined && before !== game.number) return setup(`the page of "${name}" was loaded again, with build ${game.build}. This command wasn't carried out. The game began anew, so look at it before going on`);
  return game;
}

async function ask(client, name, { game: named, ...given }) {
  if (name === "games") return { ok: true, games: [...games.values()].map(({ name, number, build }) => ({ name, page: number, build })) };
  if (named !== undefined && typeof named !== "string") return setup("game: expected the name of an open game");
  if (named !== undefined && client.only !== undefined && named !== client.only) return setup(`this address is only for the game "${client.only}"`);
  const game = gameFor(client.played, client.only ?? named);
  if (!game.stream) return game;
  return { ...await send(game, name, given), game: { name: game.name, page: game.number, build: game.build } };
}
function send({ stream, number }, name, given) {
  const id = ++count;
  return new Promise((resolve) => {
    const timer = setTimeout(() => end(setup("the page doesn't answer. Whether the command was carried out isn't known")), LONGEST);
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
  for (const one of [...waiting.values()]) if (one.number === number) one.end(setup(`${about}. Whether the command was carried out isn't known`));
}

/** All tools can say which game they mean. */
function toolsNow(only) {
  const now = new Map([...games.values()].filter(({ name }) => only === undefined || name === only).flatMap(({ tools = [] }) => tools).map((tool) => [tool.name, tool]));
  if (now.size > 0) lastTools = [...now.values()];
  return [
    { name: "games", description: "The games that are open on this computer, each with its name, the number of its page and its build.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    ...lastTools.map((tool) => (only !== undefined ? tool : { ...tool, inputSchema: { ...tool.inputSchema, properties: { ...tool.inputSchema.properties, game: { type: "string", description: "Which game, by its name. Needed when several are open" } } } })),
  ];
}

async function rpc(client, { id, method, params = {} }) {
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  if (method === "initialize") return reply({ protocolVersion: params.protocolVersion ?? "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "lasse-game", version: "1" }, instructions: "Plays and tests a game made with Lasse Engine that is open on this computer. Begin with `look`. With several open games, `games` lists them, and `game` says which one is meant. An answer with `setup` says nothing about the game: the page is closed, paused or gone." });
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools: toolsNow(client.only) });
  if (method === "tools/call") {
    const { picture, ...answer } = await ask(client, params.name, params.arguments ?? {}), image = /^data:(image\/\w+);base64,(.*)$/.exec(picture ?? "");
    return reply({ content: [{ type: "text", text: JSON.stringify(answer) }, ...(image ? [{ type: "image", mimeType: image[1], data: image[2] }] : [])], isError: answer.setup !== undefined || answer.why === "bad command" });
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `there is no method ${method}` } };
}

const server = createServer(async (request, response) => {
  const { method, url = "", headers: { origin } } = request, path = url.split("?")[0], [isMcp, only] = /^\/mcp(?:\/([\w-]+))?$/.exec(path) ?? [];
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
      const asked = (new URL(url, "http://here").searchParams.get("name") ?? "").replace(/[^\w-]/g, "").slice(0, 40) || "game";
      let name = asked;
      for (let i = 2; games.has(name); i++) name = `${asked}-${i}`;
      const mine = { name, stream: response, number: ++count, build: undefined, tools: undefined };
      games.set(name, mine);
      response.write(`retry: 1000\nevent: hello\ndata: ${JSON.stringify({ game: mine.number, name })}\n\n`);
      const beat = setInterval(() => response.write(": still here\n\n"), 15_000);
      request.on("close", () => {
        clearInterval(beat);
        lost(mine.number, "the page with the game was closed");
        games.delete(mine.name);
        console.log(`the game "${mine.name}" is gone`);
      });
    } else if (path === "/game/hello" && method === "POST") {
      const { game: number, build, tools } = await bodyOf(request), game = [...games.values()].find((one) => one.number === number);
      if (game) {
        Object.assign(game, { build, tools });
        console.log(`the game "${game.name}" is connected, build ${build}`);
      }
      answer(200, {});
    } else if (path === "/game/answer" && method === "POST") {
      const { game: number, id, answer: given } = await bodyOf(request), asked = waiting.get(id);
      // A page only answers for itself.
      if (asked?.number === number) asked.end(given);
      answer(200, {});
    } else if (isMcp && method === "POST") {
      const asked = await bodyOf(request), session = request.headers["mcp-session-id"] ?? randomUUID();
      response.setHeader("Mcp-Session-Id", session);
      const client = { played: clients.get(session) ?? new Map(), only };
      clients.delete(session), clients.set(session, client.played); // the ones used last are at the end
      if (clients.size > 500) clients.delete(clients.keys().next().value);
      const answers = (await Promise.all([asked].flat().filter(({ id }) => id !== undefined).map((one) => rpc(client, one))));
      if (answers.length === 0) answer(202);
      else answer(200, Array.isArray(asked) ? answers : answers[0]);
    } else if (isMcp && method === "DELETE") answer(200, {});
    else answer(isMcp ? 405 : 404, { error: "not here" });
  } catch (error) {
    if (!response.headersSent) answer(400, { error: error instanceof Error ? error.message : String(error) });
  }
});
server.requestTimeout = 0;
server.listen(PORT, "127.0.0.1", () => console.log(`MCP: http://127.0.0.1:${server.address().port}/mcp`));
