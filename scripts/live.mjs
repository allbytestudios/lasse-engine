// Keeps an open page and a folder on this computer the same, in both directions. Whoever saves a file in the folder, a person or an agent, changes the page at once.
// Start it with `npm run live -- <folder of the game>`. It also serves the page itself. Only this computer can reach it. See docs/engine/LIVE.md.
import { createServer } from "node:http";
import { watch } from "node:fs";
import { chmod, lstat, mkdir, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { putInPlace } from "./put-in-place.mjs";

/** The files that belong to a game. Everything else in the folder is never read, sent or changed. */
const ENDINGS = [".ts", ".scene", ".json", ".jnote"];
const LARGEST = 1_000_000, MOST_FILES = 2000;
/** What a file was before each change. The newest ones are kept. */
const HISTORY = ".lasse-history", MOST_KEPT = 1000;
/** Someone who types changes a file many times. This long after the last copy, the next one is made. */
const APART = 60_000;
/** Programs write a file in several goes, and several files after each other. */
const SETTLE = 60;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".wasm": "application/wasm", ".woff2": "font/woff2" };

/** A mistake that whoever asked can do something about. */
class Refused extends Error {}

const isPart = (name) => /^[\w-][\w .-]*$/.test(name) && !/[ .]$/.test(name) && name !== "node_modules";
const isGameFile = (path) => ENDINGS.includes(extname(path)) && path.split("/").every(isPart);
const plain = (text) => text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");

/** A folder, and what changes in it. `onChange` gets each change: `{ path, text, version }`, without a text for a file that is gone. */
export class Folder {
  /** By path: the text with \n as its line ends, and a version that only grows. */
  files = new Map();
  /** Files that are too large, so that it can be said once. */
  skipped = new Set();
  #stamps = new Map();
  #copied = new Map();
  #version = Date.now();
  #turn = Promise.resolve();
  #timer;

  constructor(root, { onChange = () => {}, onProblem = console.error } = {}) {
    Object.assign(this, { root, onChange, onProblem });
  }

  static async open(path, options) {
    const folder = new Folder(await realpath(path), options);
    await folder.look();
    folder.watcher = watch(folder.root, { recursive: true }, (_, name) => {
      if (name !== null && !`${name}`.split(sep).every((part) => isPart(part))) return;
      clearTimeout(folder.#timer);
      folder.#timer = setTimeout(() => folder.look().catch(folder.onProblem), SETTLE);
    });
    folder.watcher.on("error", folder.onProblem);
    return folder;
  }

  close() {
    clearTimeout(this.#timer);
    this.watcher?.close();
  }

  /** One thing after the other, so that two changes never meet. */
  #next(work) {
    const mine = this.#turn.then(work);
    this.#turn = mine.catch(() => {});
    return mine;
  }

  /** Reads what is different in the folder by now. */
  look() { return this.#next(() => this.#look()); }

  async #look() {
    const found = new Map();
    const walk = async (folder) => {
      for (const entry of await readdir(join(this.root, folder), { withFileTypes: true }).catch((error) => { if (folder === "") throw error; return []; })) {
        const path = folder + entry.name;
        // Links aren't followed, so nothing outside the folder is ever read.
        if (entry.isDirectory() && isPart(entry.name)) await walk(`${path}/`);
        else if (entry.isFile() && isGameFile(path)) found.set(path, undefined);
        if (found.size > MOST_FILES) throw new Error(`There are more than ${MOST_FILES} files in this folder. Choose the folder of one game.`);
      }
    };
    await walk("");
    for (const path of found.keys()) {
      const place = join(this.root, path);
      try {
        const { size, mtimeMs, ino } = await stat(place), stamp = `${size} ${mtimeMs} ${ino}`;
        if (this.#stamps.get(path) === stamp && this.files.has(path)) continue;
        if (size > LARGEST) {
          if (!this.skipped.has(path)) this.onProblem(`${path} is left out, because it is larger than 1 MB.`);
          this.skipped.add(path);
          found.delete(path);
          continue;
        }
        const text = plain(await readFile(place, "utf8"));
        this.#stamps.set(path, stamp);
        if (this.files.get(path)?.text === text) continue;
        await this.#keep(path, "folder");
        this.#set(path, text);
      } catch (error) {
        // It went away meanwhile, or another program still holds it. Then it is looked at again.
        if (error.code === "ENOENT") found.delete(path);
        else this.#timer = setTimeout(() => this.look().catch(this.onProblem), 300);
      }
    }
    for (const path of [...this.files.keys()]) {
      if (found.has(path)) continue;
      await this.#keep(path, "folder");
      this.#set(path, undefined);
    }
  }

  #set(path, text) {
    const version = ++this.#version;
    if (text === undefined) {
      this.files.delete(path);
      this.#stamps.delete(path);
    } else this.files.set(path, { text, version });
    this.onChange({ path, version, ...(text !== undefined && { text }) });
    return version;
  }

  /** Keeps a copy of a file as it is now, before `who` changes it. */
  async #keep(path, who) {
    const before = this.files.get(path), last = this.#copied.get(path), now = Date.now();
    if (!before || (who === "page" && last?.who === who && now - last.at < APART)) return;
    const home = join(this.root, HISTORY);
    await mkdir(home, { recursive: true });
    if ((await lstat(home)).isSymbolicLink()) throw new Refused(`${HISTORY} is a link`);
    // Git leaves it out by itself.
    await writeFile(join(home, ".gitignore"), "*\n");
    await writeFile(join(home, `${new Date(now).toISOString().replace(/[:.]/g, "-")} ${path.replaceAll("/", "__")}`), before.text);
    this.#copied.set(path, { who, at: now });
    const all = (await readdir(home)).filter((name) => /^\d{4}-/.test(name)).sort();
    for (const name of all.slice(0, Math.max(0, all.length - MOST_KEPT))) await rm(join(home, name), { force: true });
  }

  /** Writes a file, or deletes it when there is no text. `version` is the one that the page knew, or 0 for a new file. Gives the new version, or what is there instead when the page's was old. */
  write({ path, text, version }) {
    return this.#next(async () => {
      if (typeof path !== "string" || !isGameFile(path)) throw new Refused("that isn't a file of a game");
      if (text !== undefined && (typeof text !== "string" || Buffer.byteLength(text) > LARGEST)) throw new Refused("the file is too large");
      await this.#look();
      if (this.skipped.has(path)) throw new Refused(`${path} is too large`);
      const now = this.files.get(path);
      if (now?.text === text) return { version: now?.version ?? this.#version };
      if ((now?.version ?? 0) !== version) return { old: true, path, version: now?.version ?? this.#version, ...(now && { text: now.text }) };
      if (!now && [...this.files.keys()].some((one) => one.toLowerCase() === path.toLowerCase())) throw new Refused(`there is already a file ${path}, with other capital letters`);
      const place = resolve(this.root, path);
      await this.#check(dirname(place));
      await this.#keep(path, "page");
      if (text === undefined) {
        await rm(place);
        return { version: this.#set(path, undefined) };
      }
      await mkdir(dirname(place), { recursive: true });
      const there = await readFile(place, "utf8").catch(() => ""), begin = there.startsWith("\uFEFF") ? "\uFEFF" : "";
      // First beside it and then in its place, so that the file is never half written.
      const beside = `${place}.${randomUUID()}.saving`;
      try {
        await writeFile(beside, begin + (there.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text), { flag: "wx" });
        const before = await stat(place).catch(() => undefined);
        if (before) await chmod(beside, before.mode);
        if (!(await putInPlace(beside, place, async () => (await readFile(place, "utf8").catch(() => "")) === there))) {
          await rm(beside, { force: true });
          await this.#look();
          const other = this.files.get(path);
          return { old: true, path, version: other?.version ?? this.#version, ...(other && { text: other.text }) };
        }
      } catch (error) {
        await rm(beside, { force: true });
        throw error;
      }
      return { version: this.#set(path, text) };
    });
  }

  /** The nearest folder that exists has to be inside this one, also after following links. */
  async #check(folder) {
    const real = await realpath(folder).catch(() => undefined);
    if (real === undefined) return this.#check(dirname(folder));
    const inside = relative(this.root, real);
    if (inside.startsWith("..") || isAbsolute(inside)) throw new Refused("that isn't in the folder");
  }
}

/** Serves the page in `site`, and keeps it the same as the folder. */
export async function serve(path, port, site) {
  const pages = new Set(), send = (page, kind, data) => page.write(`event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`);
  const folder = await Folder.open(path, { onChange: (change) => { for (const page of pages) send(page, "change", change); } });
  const server = createServer(async (request, response) => {
    const { method, headers } = request, { port: here } = server.address();
    const answer = (status, data) => response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(data));
    // Any website that someone has open could try to talk to this, also through a name of its own that leads here.
    if (![`127.0.0.1:${here}`, `localhost:${here}`].includes(headers.host)) return answer(403, { error: "only for this computer" });
    const { pathname } = new URL(request.url, `http://${headers.host}`);
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (pathname === "/live") {
      // Only its own page, and never the closed frames in it, which have no address.
      if (headers["sec-fetch-site"] !== "same-origin" || (headers.origin ?? `http://${headers.host}`) !== `http://${headers.host}`) return answer(403, { error: "only for its own page" });
      if (method === "GET") {
        response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
        // When this program starts again, the page is back within about a second. Browsers wait longer by themselves.
        // Nothing may change between this and the next line.
        response.write(`retry: 1000\nevent: all\ndata: ${JSON.stringify({ title: basename(folder.root), files: Object.fromEntries(folder.files) })}\n\n`);
        pages.add(response);
        response.on("close", () => pages.delete(response));
        return;
      }
      if (method !== "POST" || headers["content-type"] !== "application/json") return answer(405, { error: "GET or POST" });
      try {
        let size = 0;
        const parts = [];
        for await (const part of request) {
          if ((size += part.length) > LARGEST * 2) throw new Refused("that is too large");
          parts.push(part);
        }
        let asked;
        try {
          asked = JSON.parse(Buffer.concat(parts).toString("utf8")) ?? {};
        } catch {
          throw new Refused("that isn't JSON");
        }
        return answer(200, await folder.write(asked));
      } catch (error) {
        if (!(error instanceof Refused)) console.error(error);
        return answer(error instanceof Refused ? 400 : 500, { error: error instanceof Refused ? error.message : "it couldn't be saved. The window of the program says why" });
      }
    }
    let file;
    try {
      file = resolve(site, `.${decodeURIComponent(pathname)}`);
    } catch {
      return answer(400, { error: "that address can't be read" });
    }
    if (pathname === "/") file = join(site, "index.html");
    const type = TYPES[extname(file)];
    const body = type && file.startsWith(site + sep) ? await readFile(file).catch(() => undefined) : undefined;
    if (!body) return answer(404, { error: "not found" });
    response.writeHead(200, { "Content-Type": type, "Cache-Control": pathname.startsWith("/assets/") ? "max-age=31536000, immutable" : "no-cache", "X-Frame-Options": "SAMEORIGIN" }).end(body);
  });
  await new Promise((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", done)).catch((error) => { folder.close(); throw error; });
  return {
    folder, port: server.address().port,
    async close() {
      folder.close();
      server.close();
      server.closeAllConnections();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2], site = fileURLToPath(new URL("../apps/playground/dist", import.meta.url));
  const fail = (text) => { console.error(text); process.exit(1); };
  if (!path) fail("Which folder? npm run live -- <folder of the game>");
  await stat(join(site, "index.html")).catch(() => fail("The page isn't built yet. Run npm run build first."));
  const { folder, port } = await serve(path, Number(process.env.LASSE_LIVE_PORT ?? 8172), site).catch((error) => fail(error.code === "EADDRINUSE" ? "It is already running, or something else uses its port. LASSE_LIVE_PORT chooses another one." : error.message));
  console.log(`${folder.files.size} files in ${folder.root}\nOpen http://localhost:${port}/#live\nStop it with Ctrl+C.`);
}
