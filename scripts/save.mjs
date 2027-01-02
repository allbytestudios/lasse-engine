// Saves what the sound tool of the editor changes: the `cues` of an animation, in a JSON file of one folder on this computer.
// Start it with `npm run save -- <folder>`. Only pages from this computer can reach it, it only changes JSON files that are there already, and only in that folder.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { chmod, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { putList } from "./json-edit.mjs";
import { putInPlace } from "./put-in-place.mjs";

const LARGEST = 200_000;
const isLocal = (host) => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host ?? "");
/** Any website that someone has open could try to talk to this. Only pages from this computer may, and a page always says where it is from. */
function isAllowed({ headers: { host, origin } }) {
  try {
    return isLocal(host) && isLocal(new URL(origin).host);
  } catch {
    return false;
  }
}

/** A mistake that whoever asked can do something about. */
class Refused extends Error {}

async function placeOf(folder, file) {
  if (typeof file !== "string" || !file.endsWith(".json")) throw new Refused("only JSON files can be changed");
  const wanted = resolve(folder, file);
  // Links are followed first, so that none of them leads out of the folder.
  const real = await realpath(wanted).catch(() => { throw new Refused(`there is no file ${file}`); }), inside = relative(folder, real);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) throw new Refused(`${file} isn't in the folder`);
  if (inside.split(sep).some((part) => part === "node_modules" || part.startsWith("."))) throw new Refused(`${file} isn't a file of the game`);
  return real;
}

const isCue = (cue) => typeof cue === "object" && cue !== null && !Array.isArray(cue) && Object.entries(cue).every(([key, value]) =>
  ["name", "sound"].includes(key) ? typeof value === "string" : ["at", "frame", "shift", "volume"].includes(key) && Number.isFinite(value));

/** Writes the cues, if they are still as the page knew them. */
export async function saveCues(folder, { file, path, cues, before = [] }) {
  if (!Array.isArray(path) || !path.every((name) => typeof name === "string")) throw new Refused("`path` has to be a list of names");
  if (!Array.isArray(cues) || !cues.every(isCue)) throw new Refused("these aren't cues");
  const root = await realpath(folder), place = await placeOf(root, file), text = await readFile(place, "utf8");
  const targetIn = (data) => path.reduce((at, name) => (at && Object.hasOwn(at, name) ? at[name] : undefined), data), parse = (text) => JSON.parse(text.replace(/^\uFEFF/, ""));
  let data;
  try {
    data = parse(text);
  } catch {
    throw new Refused(`${file} isn't JSON`);
  }
  const target = targetIn(data);
  if (typeof target !== "object" || target === null || Array.isArray(target)) throw new Refused(`${file} has no ${path.join(" > ")}`);
  if (!isDeepStrictEqual(target.cues ?? [], before)) throw new Refused(`the cues in ${file} were changed by someone else. Load the page again to see them`);
  const changed = putList(text, path, "cues", cues);
  // Nothing else may be different.
  if (cues.length > 0) target.cues = cues; else delete target.cues;
  if (!isDeepStrictEqual(parse(changed), data)) throw new Error("the change didn't come out right, so nothing was saved");
  if (changed === text) return;
  // First beside it and then in its place, so that the file is never half written.
  const beside = `${place}.${randomUUID()}.saving`;
  try {
    await writeFile(beside, changed, { flag: "wx" });
    await chmod(beside, (await stat(place)).mode);
    if (!(await putInPlace(beside, place, async () => (await readFile(place, "utf8").catch(() => undefined)) === text))) throw new Refused(`${file} was changed by someone else. Load the page again to see it`);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}

export function serve(folder, port) {
  let turn = Promise.resolve();
  const server = createServer(async (request, response) => {
    const { method, url, headers: { origin } } = request;
    const answer = (status, data) => response.writeHead(status, { "Content-Type": "application/json" }).end(data === undefined ? "" : JSON.stringify(data));
    if (!isAllowed(request)) return answer(403, { error: "only for pages on this computer" });
    for (const [name, value] of Object.entries({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Private-Network": "true", Vary: "Origin" })) response.setHeader(name, value);
    if (method === "OPTIONS") return answer(204);
    if (method !== "POST" || url !== "/cues") return answer(404, { error: "there is only POST /cues" });
    try {
      let size = 0;
      const parts = [];
      for await (const part of request) {
        if ((size += part.length) > LARGEST) throw new Refused("that is too large");
        parts.push(part);
      }
      let asked;
      try {
        asked = JSON.parse(Buffer.concat(parts).toString("utf8")) ?? {};
      } catch {
        throw new Refused("that isn't JSON");
      }
      // One after the other, so that two changes to a file don't meet.
      const mine = turn.then(() => saveCues(folder, asked));
      turn = mine.catch(() => {});
      await mine;
      answer(200, { ok: true });
    } catch (error) {
      if (!(error instanceof Refused)) console.error(error);
      answer(error instanceof Refused ? 400 : 500, { error: error instanceof Refused ? error.message : "it couldn't be saved. The window of the program says why" });
    }
  });
  return new Promise((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", () => done(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2], port = Number(process.env.LASSE_SAVE_PORT ?? 8171);
  if (!folder) {
    console.error("Which folder? npm run save -- <folder of the game>");
    process.exit(1);
  }
  await serve(await realpath(folder), port);
  console.log(`Saves the cues of animations in ${folder}. The page talks to http://127.0.0.1:${port}. Stop it with Ctrl+C.`);
}
