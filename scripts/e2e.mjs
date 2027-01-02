// Tries the built playground in Edge. Run with `npm run e2e`, or after a build
// `node scripts/e2e.mjs debugs teaches` for only some parts. Screenshots go to the folder in E2E_SHOTS, if set.
// E2E_SLOW=4 slows the processor down, to find tests that only pass on a fast computer. E2E_FONT=Verdana imitates Linux's wider font.
// E2E_SOFTWARE=1 draws without the graphics card, like a build machine that has none.
// E2E_AT_ONCE=1 does one part at a time instead of three, to leave the computer some room.
// E2E_PORT=4183 uses another port, so that two runs don't get in each other's way.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { AsyncLocalStorage } from "node:async_hooks";
import { copyFile, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";

const source = async (path) => (await readFile(`packages/games/src/tictactoe/${path}`, "utf8")).replaceAll("\r\n", "\n");
const lineOf = (text, part) => text.split("\n").findIndex((line) => line.includes(part)) + 1;
const PLACE = 0.18, INVALID = 0.3, WIN = 1.1, DRAW = 0.9; // sound effects, by length in seconds

/** No part may take longer than this many seconds. So a run that hangs says where, before the build machine gives up. */
const LIMIT = 240;

const PORT = Number(process.env.E2E_PORT ?? 4173), SITE = `http://localhost:${PORT}`;
const server = await preview({ root: "apps/playground", preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch({ channel: "msedge", args: process.env.E2E_SOFTWARE ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] });

/** What draws the pictures. Without this line, nobody notices that a computer has a graphics card and the browser doesn't use it. */
async function namesTheCard() {
  const page = await browser.newPage();
  const name = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2"), more = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl ? String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "nothing: there is no WebGL";
  });
  await page.close();
  console.log(`${/swiftshader|llvmpipe|basic render/i.test(name) ? "drawn WITHOUT a graphics card, by" : "drawn by"} ${name}`);
}

/** Where something is, once it has stayed there for a moment. On a slow computer, the page may still be settling. */
/** Clicks once, but only when the page notices the mouse there: on a busy computer Edge can lose a click beside a frame. */
async function clickOn(page, locator) {
  const { x, y, width, height } = await settled(locator), at = [x + width / 2, y + height / 2];
  await page.evaluate(() => { window.noticed = false; addEventListener("pointermove", () => (window.noticed = true), { once: true, capture: true }); });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.noticed)); i++) {
    await page.mouse.move(at[0] + (i % 2), at[1]);
    await page.waitForTimeout(50);
  }
  await locator.click();
}
async function settled(locator) {
  let last;
  for (let same = 0, tries = 0; same < 3; tries++) {
    assert.ok(tries < 100, "it never stops moving");
    const box = await locator.boundingBox();
    same = box && JSON.stringify(box) === JSON.stringify(last) ? same + 1 : 0;
    last = box;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return last;
}

/** The pages that each part has opened. One that fails leaves them open, and a game that nobody looks at would slow down the rest. */
const pagesOfPart = new AsyncLocalStorage();

/** Opens the playground in its own page, with helpers for using it. */
async function open({ wasm = false, relay = undefined, phone = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: phone });
  pagesOfPart.getStore()?.push(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  // Everything must come from the site itself.
  page.on("request", (request) => {
    if (![`${SITE}/`, "data:", "blob:", "about:", ...(relay ? [relay] : [])].some((start) => request.url().startsWith(start))) errors.push(`Outside request: ${request.url()}`);
  });
  // E2E_SLOW=4 makes the processor four times slower, like a small build machine.
  if (process.env.E2E_SLOW) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.E2E_SLOW) });
  // E2E_FONT=Verdana is about as wide as the usual font on Linux, where toolbars and texts wrap sooner.
  if (process.env.E2E_FONT) await page.addInitScript((font) => addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = `* { font-family: ${font} !important }`;
    document.head.append(style);
  }), process.env.E2E_FONT);
  // Records each sound played, in every frame.
  await page.addInitScript(() => {
    window.played = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.played.push({ seconds: Number(this.buffer.duration.toFixed(2)), loop: this.loop });
      window.audio = this.context;
      return start.apply(this, args);
    };
  });
  // The studio must work on a site that forbids building code from strings (no 'unsafe-eval').
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    // Games on the engine's core need one more permission, which is only for WebAssembly.
    const policy = `script-src 'self' 'unsafe-inline' blob:${wasm ? " 'wasm-unsafe-eval'" : ""}`;
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy } });
  });
  page.setDefaultTimeout(10_000);
  await page.goto(`${SITE}/#tic-tac-toe`);

  const canvas = page.frameLocator("iframe[title=Game]").locator("canvas");
  const inFrame = async (fn) => (await (await page.locator("iframe[title=Game]").elementHandle()).contentFrame()).evaluate(fn);
  const tap = async (x, y) => {
    const box = await canvas.boundingBox(), at = [box.x + (x / 480) * box.width, box.y + (y / 640) * box.height];
    // Just after a screenshot, Edge can give the mouse to the page around the frame. So the frame has to notice the mouse first. The click itself is never repeated.
    await inFrame(() => { window.noticed = false; addEventListener("pointermove", () => (window.noticed = true), { once: true, capture: true }); });
    for (let i = 0; i < 20; i++) {
      await page.mouse.move(at[0] + (i % 2), at[1]);
      if (await inFrame(() => new Promise((done) => requestAnimationFrame(() => done(window.noticed))))) break;
      await page.waitForTimeout(50);
    }
    await page.mouse.click(...at);
    await page.waitForTimeout(80);
    // The game hears about it in its next step, which takes longer than that without a graphics card.
    await inFrame(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const openFile = (name) => page.getByRole("treeitem", { name, exact: true }).click();
  await canvas.waitFor();
  return {
    page, errors, canvas, inFrame, tap,
    cell: (n) => tap(40 + ((n % 3) + 0.5) * 133.3, 110 + (Math.floor(n / 3) + 0.5) * 133.3),
    effects: async () => (await inFrame(() => window.played.splice(0))).filter((s) => !s.loop).map((s) => s.seconds),
    view: (name) => page.getByRole("radio", { name, exact: true }).click(),
    press: (name) => page.getByRole("button", { name, exact: true }).click(),
    openFile,
    code: page.locator(".cm-content"),
    problem: page.locator(".jq-log-error"),
    /** Waits for animations, then returns a picture of the game. */
    picture: async () => {
      await settled(canvas);
      const now = async () => (await canvas.screenshot({ style: ".jq-paused { visibility: hidden }" })).toString("base64");
      await page.waitForTimeout(600);
      // Without a graphics card an animation can take longer than that.
      let last = await now();
      for (let same = 0, tries = 0; same < 2; tries++) {
        assert.ok(tries < 40, "the picture never stops changing");
        await page.waitForTimeout(150);
        const next = await now();
        same = next === last ? same + 1 : 0;
        last = next;
      }
      return last;
    },
    shot: async (name) => {
      await page.waitForTimeout(600);
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
    },
    /** Replaces a file's text. */
    write: async (name, text) => {
      await openFile(name);
      await page.locator(".cm-content").click();
      await page.keyboard.press("Control+A");
      await page.keyboard.insertText(text);
    },
  };
}

async function playsTheGame() {
  const { errors, inFrame, tap, cell, effects, picture } = await open();
  const empty = await picture();
  await cell(0);
  assert.deepEqual(await inFrame(() => window.played.map((s) => s.loop).sort()), [false, true], "music starts on the first tap");
  assert.equal(await inFrame(() => window.audio.state), "running");
  assert.deepEqual(await effects(), [PLACE]);
  await cell(0);
  assert.deepEqual(await effects(), [INVALID]);

  for (const n of [3, 1, 4, 2]) await cell(n);
  assert.deepEqual(await effects(), [PLACE, PLACE, PLACE, WIN]);
  const won = await picture();
  await cell(8);
  assert.deepEqual(await effects(), [INVALID]);
  assert.equal(await picture(), won, "a finished board must not change");

  await tap(200, 575); // restart
  assert.equal(await picture(), empty, "restart must return to the first screen");
  for (const n of [0, 1, 2, 4, 3, 5, 7, 6, 8]) await cell(n);
  assert.equal((await effects()).at(-1), DRAW);
  assert.deepEqual(errors, []);
}

async function switchesViews() {
  const { page, errors, cell, view, press, picture, shot } = await open();
  const code = page.locator(".cm-editor");
  const game = page.locator("iframe[title=Game]");
  const width = async (locator) => Math.round((await locator.boundingBox())?.width ?? 0);
  const SIDE = (await page.locator(".jq-side").boundingBox()).width;
  await cell(4);
  const before = await picture();
  await shot("split");
  const half = await width(code);
  assert.equal(half, Math.round((1280 - SIDE) / 2));

  await view("Code");
  assert.equal(await width(code), 1280 - SIDE);
  assert.equal(await game.isVisible(), false);
  await press("Show or hide files");
  assert.equal(await width(code), 1280);
  await press("Show or hide files");
  await shot("code");
  await view("Game");
  assert.equal(await width(game), 1280);
  assert.equal(await code.isVisible(), false);
  await shot("game");
  await view("Split");
  assert.equal(await picture(), before, "switching views must not restart the game");

  // Drag the divider to the right, across the game.
  const box = await page.getByRole("separator").boundingBox();
  await page.mouse.move(box.x + 3, 400);
  await page.mouse.down();
  await page.mouse.move(800, 400, { steps: 5 });
  await page.mouse.move(SIDE + 0.7 * (1280 - SIDE), 400, { steps: 5 });
  await page.mouse.up();
  assert.ok(Math.abs((await width(code)) - 0.7 * (1280 - SIDE)) <= 1);
  await cell(0); // the game takes clicks again after the drag
  assert.notEqual(await picture(), before);

  await press("Show or hide files");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("phone");
  assert.equal(await width(code), 390);
  assert.equal(await width(game), 390);
  assert.deepEqual(errors, []);
}

async function opensFiles() {
  const { page, errors, code, press, openFile, write, problem, canvas } = await open();
  const has = (text) => code.filter({ hasText: text }).waitFor();
  await has("createBoard");
  await openFile("winning.ts");
  await has("getWinningLine");
  await openFile("scene.ts read-only");
  await has("TicTacToeScene");
  await code.click();
  await page.keyboard.type("zzz");
  assert.ok(!(await code.textContent()).includes("zzz"), "engine files can't be changed");
  await page.getByRole("tab", { name: "board.ts" }).click();
  await has("createBoard");
  // Ctrl+click follows a name to where it is made, in another file too, and from there to its uses.
  await openFile("turn.ts");
  await code.getByText("GameState", { exact: true }).first().click({ modifiers: ["Control"] });
  await has("export interface GameState");
  await page.getByRole("tab", { name: "types.ts", selected: true }).waitFor();
  await page.keyboard.press("Shift+F12");
  const uses = page.getByRole("dialog", { name: "Where GameState is used" });
  await uses.getByRole("button", { name: /^turn.ts, line/ }).first().click();
  await page.getByRole("tab", { name: "turn.ts", selected: true }).waitFor();
  await press("Close turn.ts");
  await press("Close types.ts");
  await page.getByRole("tab", { name: "board.ts" }).click();
  await press("Close board.ts");
  await has("getWinningLine");
  await page.waitForFunction(() => document.querySelectorAll('[role=tablist][aria-label="Open files"] [role=tab]').length === 2);

  // Changes survive leaving the game and reloading, until they are reset.
  await write("display.ts", (await source("functions/display.ts")).replace('"Draw!"', '"Nobody wins!"'));
  await press("Games");
  await page.getByRole("heading", { name: "Tic-tac-toe" }).waitFor();
  await page.locator("iframe[title=Game]").waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/games.png` });
  await press("Open");
  await openFile("display.ts");
  await has("Nobody wins!");
  await page.reload();
  await openFile("display.ts");
  await has("Nobody wins!");
  await press("Reset");
  await page.locator("wa-dialog").getByRole("button", { name: "Cancel" }).click();
  await page.locator("wa-dialog").waitFor({ state: "detached" });
  await has("Nobody wins!");
  await press("Reset");
  await page.locator("wa-dialog").getByRole("button", { name: "Finished code" }).click();
  await page.locator("wa-dialog").waitFor({ state: "detached" });
  await code.filter({ hasNotText: "Nobody wins!" }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await canvas.waitFor();
  assert.equal(await problem.count(), 0);
  assert.deepEqual(errors, []);
}

async function runsEditedCode() {
  const { page, canvas, cell, effects, view, press, write, problem } = await open();
  const display = await source("functions/display.ts");
  const turn = await source("functions/turn.ts");

  await view("Code");
  await write("display.ts", display.replace('return "place"', 'console.log("hi", [1]); return "win"'));
  await page.keyboard.press("Control+Enter");
  await canvas.waitFor(); // running from the Code view brings the game back
  await cell(0);
  assert.deepEqual(await effects(), [WIN]);
  await press("Show console");
  await page.getByText("hi [1]").waitFor();
  assert.equal(await problem.count(), 0);

  await write("display.ts", `${display}\nconst oops = ;`);
  await press("Run");
  await problem.filter({ hasText: `functions/display.ts:${display.split("\n").length + 1} ` }).waitFor();
  await cell(1);
  assert.deepEqual(await effects(), [WIN], "the last working game keeps running");

  await write("display.ts", display);
  const thrower = turn.replace('return player === "X"', 'throw new Error("Boom"); return player === "X"');
  await write("turn.ts", thrower);
  await press("Run");
  await problem.waitFor({ state: "detached" });
  await canvas.waitFor();
  await cell(0);
  await problem.filter({ hasText: `functions/turn.ts:${lineOf(thrower, "Boom")} Boom` }).waitFor();

  await write("turn.ts", turn.replace("export function nextPlayer", "function nextPlayer"));
  await press("Run");
  await page.getByText("Missing function: nextPlayer").waitFor();

  // What a program can't use is said before it runs.
  await write("turn.ts", `${turn}\ndocument.title;`);
  await press("Run");
  await problem.filter({ hasText: "`document` isn't available here" }).waitFor();

  // Learner code must not reach the page around it, also when it hides what it does.
  for (const attack of ["parent.document.title", 'self["document"].cookie', 'self["localStorage"].length']) {
    await write("turn.ts", `${turn}\nif (${attack}) {}\nthrow new Error("reached");`);
    await press("Run");
    await problem.filter({ hasText: /cross-origin|sandboxed/ }).waitFor();
  }
}

async function debugs() {
  const { page, errors, canvas, inFrame, cell, effects, press, openFile, picture, shot, write, problem } = await open();
  const turn = await source("functions/turn.ts");
  const line = lineOf(turn, "const board = placeMark");
  const variable = (name) => page.getByRole("region", { name: "Variables" }).locator(".jq-section-body > .jq-variable", { hasText: new RegExp(`^${name}: `) });
  const at = (text) => page.locator(".jq-current-line", { hasText: text }).waitFor();
  const isPaused = page.getByText("Paused", { exact: true });
  const addBreakpoint = async (number) => {
    const row = await page.locator(".cm-lineNumbers .cm-gutterElement", { hasText: new RegExp(`^${number}$`) }).boundingBox();
    const gutter = await page.locator(".jq-breakpoints").boundingBox();
    await page.mouse.click(gutter.x + 8, row.y + row.height / 2);
  };

  await openFile("turn.ts");
  await page.locator(".cm-line", { hasText: "const board = placeMark" }).waitFor();
  await addBreakpoint(line);
  await press("Debug");
  await page.getByRole("button", { name: `functions/turn.ts:${line}` }).waitFor();
  await canvas.waitFor();
  const empty = await picture();
  await cell(4);
  await isPaused.waitFor();
  await at("const board = placeMark");
  assert.equal(await variable("cell").textContent(), "cell: 4");
  assert.equal(await picture(), empty, "the game holds still while paused");
  assert.equal(await inFrame(() => window.audio.state), "suspended", "sound is held while paused");
  await variable("state").locator("summary").first().click();
  await shot("debug");

  await page.keyboard.press("F11"); // into placeMark, in another file
  await at("const next = [...board]");
  await page.getByRole("button", { name: /^playTurn/ }).click(); // its caller
  await at("const board = placeMark");
  await page.keyboard.press("Shift+F11");
  await at("return { board, player");
  assert.match(await variable("board").first().textContent(), /^board: \[null, null, null, null, "X", null/);
  await press("Step back");
  await page.keyboard.press("F10");
  await at("return { board, player");
  await page.locator(".jq-current-line").getByText("board", { exact: true }).first().hover();
  await page.locator(".jq-value-tip", { hasText: '"X"' }).waitFor();

  await page.keyboard.press("F8");
  await isPaused.waitFor({ state: "hidden" });
  assert.notEqual(await picture(), empty);
  assert.equal(await inFrame(() => window.audio.state), "running");
  assert.deepEqual(await effects(), [PLACE]);
  await cell(0); // the next turn stops again
  await isPaused.waitFor();
  await press("Continue");
  await isPaused.waitFor({ state: "hidden" });

  // Debugging stops where code fails, even without a breakpoint.
  await write("turn.ts", turn.replace('return player === "X"', 'while (true); return player === "X"'));
  await press("Debug");
  await canvas.waitFor();
  await cell(0);
  await isPaused.waitFor();
  await at("while (true)");
  await problem.filter({ hasText: "endless loop" }).waitFor();
  assert.deepEqual(errors.filter((text) => !text.includes("endless loop")), []);
}

async function teaches() {
  const { page, errors, canvas, cell, effects, press, write, shot, code } = await open();
  const guide = page.getByRole("article", { name: "Guide" });
  const checklist = page.locator(".jq-checklist");
  const pick = (id) => checklist.locator("button", { hasText: id }).click();
  const done = (count) => page.getByText(`Functions: ${count} of 12 done`).waitFor();
  const status = (id, text) => checklist.locator("button", { hasText: id }).getByRole("img", { name: text }).waitFor();
  await done(12); // the finished code passes

  // The guide: overview, map, pages for functions and files, and links between them.
  assert.equal(await guide.isVisible(), false, "the guide is closed until someone opens it");
  await press("Guide");
  await guide.getByRole("heading", { name: "How Tic-tac-toe works" }).waitFor();
  await shot("guide-overview");
  await guide.locator(".jq-map").scrollIntoViewIfNeeded();
  await shot("guide-map");
  await guide.getByRole("link", { name: "getWinner: Cleared" }).click();
  await guide.getByRole("heading", { name: "getWinner Cleared" }).waitFor();
  await guide.getByRole("button", { name: "Next function" }).click();
  await guide.getByRole("heading", { name: "isGameOver Cleared" }).waitFor();
  await guide.getByRole("button", { name: "functions/winning.ts" }).click();
  await guide.getByRole("heading", { name: "Functions in this file" }).waitFor();
  await guide.getByRole("button", { name: "How the code is organised" }).click();
  await guide.getByRole("heading", { name: "What is a rule, and what is a choice?" }).waitFor();
  await shot("structure-1");
  await guide.getByRole("heading", { name: "Map of the files" }).evaluate((node) => node.scrollIntoView());
  await shot("structure-2");
  await guide.getByRole("heading", { name: "What happens when" }).evaluate((node) => node.scrollIntoView());
  await shot("structure-3");
  await guide.getByRole("link", { name: "engine/scene.ts" }).click();
  await guide.getByRole("button", { name: "takeTurn", exact: true }).click();
  await page.locator(".cm-activeLine", { hasText: "private takeTurn" }).waitFor();
  await shot("engine-file");
  await press("Guide");
  assert.equal(await guide.isVisible(), false);

  // Start from nothing.
  await press("Reset");
  await page.locator("wa-dialog").getByRole("button", { name: "Blank functions" }).click();
  await done(0);
  await guide.getByRole("heading", { name: "How Tic-tac-toe works" }).waitFor();
  await press("Back to the game");
  await page.getByText("0 of 12 functions are written").waitFor();
  assert.equal(await canvas.count(), 0);
  await shot("locked");
  await press("Next: createBoard");
  await code.filter({ hasText: "createBoard is not built yet" }).waitFor();
  await guide.getByRole("heading", { name: "createBoard Not built yet" }).waitFor();

  const files = {};
  for (const name of ["board", "winning", "turn", "display"]) files[name] = await source(`functions/${name}.ts`);
  const checkNow = () => page.locator(".jq-bar").getByRole("button", { name: "Check all" }).click();

  // One right, one wrong, one stuck and one still blank. Each is judged by itself.
  await write("board.ts", files.board
    .replace("=== null", "!== null")
    .replace("const next = [...board];", "while (true);")
    .replace(/for \(let cell[\s\S]*?return true;/, 'throw new Error("isBoardFull is not built yet");'));
  await checkNow();
  await status("placeMark", "Needs work");
  await status("createBoard", "Cleared");
  await status("isCellEmpty", "Needs work");
  await status("isBoardFull", "Not built yet");
  await done(1);
  await pick("isCellEmpty");
  await guide.getByText("Not yet: an empty cell is free.").waitFor();
  await guide.getByText("isCellEmpty returned false").waitFor();
  await shot("guide-function");
  await pick("placeMark");
  await guide.getByText("endless loop").waitFor();

  // A syntax error is reported for the functions in that file.
  await write("board.ts", `${files.board}\nconst oops = ;`);
  await checkNow();
  await pick("placeMark");
  await guide.getByText(/functions\/board\.ts, line \d+:/).waitFor();

  // Checks can't reach the page either.
  await write("board.ts", files.board.replace("return Array", "localStorage.length; return Array"));
  await checkNow();
  await pick("createBoard");
  await guide.getByText("isn't available here").waitFor();
  await write("board.ts", files.board.replace("return Array", 'self["localStorage"].length; return Array'));
  await checkNow();
  await pick("createBoard");
  await guide.getByText("Cannot read properties of undefined (reading 'length')").waitFor();

  // Build the rest, and play.
  for (const [name, text] of Object.entries(files)) await write(`${name}.ts`, text);
  await press("Run");
  await done(12);
  await canvas.waitFor();
  await cell(0);
  assert.deepEqual(await effects(), [PLACE]);
  assert.deepEqual(errors, []);
}

async function explains() {
  const { page, errors, press, openFile, view, shot, code, cell, effects } = await open();
  const guide = page.getByRole("article", { name: "Guide" });
  const about = (name) => page.getByRole("dialog", { name: `About ${name}`, exact: true });
  const word = (line, text) => page.locator(".cm-line", { hasText: line }).getByText(text, { exact: true }).first();
  const rightClick = (line, text) => word(line, text).click({ button: "right" });
  /** Was the browser's own menu held back by the last right-click? */
  await page.evaluate(() => addEventListener("contextmenu", (event) => { window.held = event.defaultPrevented; }));
  const held = () => page.evaluate(() => window.held);

  await openFile("turn.ts");
  await rightClick("const board = placeMark", "placeMark");
  await about("placeMark").getByText("Returns a new board with one more mark on it").waitFor();
  assert.equal(await held(), true);
  await shot("explain");
  await page.keyboard.press("Escape");
  await about("placeMark").waitFor({ state: "hidden" });
  assert.equal(await code.evaluate((node) => node === document.activeElement), true, "back to the code");

  // Deeper: the guide opens at the same thing, beside the code.
  await rightClick("const board = placeMark", "placeMark");
  await about("placeMark").getByRole("button", { name: "Tell me more" }).click();
  await guide.getByRole("heading", { name: "placeMark Cleared" }).waitFor();
  assert.equal(await about("placeMark").isVisible(), false);
  assert.equal(await code.isVisible(), true);

  // The guide closes and opens again at the same page. Choosing files meanwhile doesn't change it.
  await page.keyboard.press("Shift+F1");
  assert.equal(await guide.isVisible(), false);
  await page.waitForTimeout(200); // until the browser has drawn the game again, it sends clicks to the page around it
  await cell(4);
  await page.waitForTimeout(80); // for the sound: the first click also starts the audio
  assert.deepEqual(await effects(), [PLACE], "the game is still there");
  await openFile("scene.ts read-only");
  await press("Guide");
  await guide.getByRole("heading", { name: "placeMark Cleared" }).waitFor();
  await page.reload();
  await guide.waitFor(); // it was left open
  await press("Guide");
  await page.reload();
  await page.frameLocator("iframe[title=Game]").locator("canvas").waitFor();
  assert.equal(await guide.isVisible(), false);
  await page.evaluate(() => addEventListener("contextmenu", (event) => { window.held = event.defaultPrevented; }));

  // A part of an engine file, found in the guide's list of parts.
  await openFile("scene.ts read-only");
  await rightClick("TicTacToeScene implements", "TicTacToeScene");
  await about("TicTacToeScene").getByRole("button", { name: "Tell me more" }).click();
  const part = guide.locator("[data-current]", { hasText: "TicTacToeScene" });
  await part.waitFor();
  const [box, frame] = await Promise.all([settled(part), settled(guide)]).catch(async (error) => {
    await shot("explains-failed");
    console.log("explains: the guide is", await guide.evaluateAll((nodes) => nodes.map((node) => ({ size: node.getBoundingClientRect().toJSON(), pane: node.closest("[data-pane]")?.dataset.pane, parts: [...node.querySelectorAll("[data-current]")].map((item) => item.outerHTML.slice(0, 200)) }))));
    throw error;
  });
  assert.ok(box.y >= frame.y && box.y + box.height <= frame.y + frame.height, "scrolled to the part");
  await shot("explain-part");

  // From the keyboard and the toolbar, for what the cursor is on; words without a text say what they are part of.
  await openFile("turn.ts");
  await word("return player ===", "player").click();
  await page.keyboard.press("F1");
  await about("nextPlayer").getByText("player has no explanation of its own yet").waitFor();
  await shot("explain-around");
  await page.locator(".jq-title").click();
  await about("nextPlayer").waitFor({ state: "hidden" });
  await press("Explain");
  await about("nextPlayer").getByRole("button", { name: "Show the code" }).click();
  await page.locator(".cm-activeLine", { hasText: "function nextPlayer" }).waitFor();

  // Selected text and empty space keep the browser's menu.
  await word("return player ===", "player").dblclick();
  await rightClick("return player ===", "player");
  assert.equal(await held(), false);
  const line = await page.locator(".cm-line", { hasText: "Taking turns" }).boundingBox();
  await page.mouse.click(line.x + line.width - 10, line.y + 5, { button: "right" });
  assert.equal(await held(), false);
  assert.equal(await page.locator(".jq-explain").isVisible(), false);

  // The card fits on a phone.
  await view("Split");
  await press("Show or hide files");
  await page.setViewportSize({ width: 390, height: 844 });
  await press("Explain");
  const card = await page.locator(".jq-explain").boundingBox();
  assert.ok(card.x >= 0 && card.x + card.width <= 390 && card.y >= 0 && card.y + card.height <= 844);
  await shot("explain-phone");
  assert.deepEqual(errors, []);
}

async function checksWhileTyping() {
  const { page, errors, press, write, shot, openFile } = await open();
  const guide = page.getByRole("article", { name: "Guide" });
  const corner = page.getByRole("group", { name: "Code status" });
  const row = (id) => page.locator(".jq-checklist button", { hasText: id });
  const status = (id, text) => row(id).getByRole("img", { name: text, exact: true }).waitFor();
  const says = (text) => corner.getByText(text).waitFor();
  const settled = () => page.locator(".jq-status:not([data-busy])").waitFor();
  const underline = page.locator(".cm-lintRange-error");
  const tick = (id) => page.locator(".jq-passed", { hasText: id });
  const turn = await source("functions/turn.ts");
  const wrong = turn.replace('player === "X"', 'player === "O"');
  await says("Syntax OK");
  await says("Tests: 12 of 12 pass");

  // A mistake only takes the green away.
  await write("turn.ts", wrong);
  await says("Checking syntax…");
  await shot("typing");
  await status("nextPlayer", "Not passing yet");
  await status("playTurn", "Cleared"); // tested with a finished nextPlayer
  await settled();
  await says("Tests: 11 of 12 pass");
  await tick("playTurn").waitFor();
  assert.equal(await tick("nextPlayer").count(), 0);
  assert.equal(await page.locator(".jq-checklist .jq-failing").count(), 0);
  assert.equal(await guide.isVisible(), false);
  await shot("quiet");

  // Asking about one function explains it, and leaves the others alone.
  await press("Check nextPlayer");
  await guide.getByText("Not yet: O goes after X.").waitFor();
  await status("nextPlayer", "Needs work");
  await says("Tests: 11 of 12 pass");
  await shot("asked");

  // Code that can't be read is underlined, and keeps the marks it had.
  await write("turn.ts", `${wrong}\nconst oops = ;`);
  await underline.waitFor();
  assert.match(await underline.textContent(), /const oops/);
  await corner.getByRole("button", { name: `Syntax error: turn.ts, line ${wrong.split("\n").length + 1}` }).waitFor();
  await status("playTurn", "Cleared");
  await tick("playTurn").waitFor(); // even though the whole text was replaced
  await underline.hover();
  await page.locator(".cm-tooltip-lint").getByText("JavaScript can't read the code here").waitFor();
  await shot("syntax");
  await openFile("board.ts");
  assert.equal(await underline.count(), 0);
  await corner.getByRole("button", { name: /^Syntax error/ }).click();
  await page.locator(".cm-activeLine", { hasText: "const oops" }).waitFor();

  // A half-written endless loop is shown as still testing, and then given up on.
  await write("turn.ts", turn.replace('return player === "X"', 'while (true); return player === "X"'));
  await says("Testing 2 functions…"); // the other one waits its turn
  await shot("testing");
  await page.locator(".cm-content").click(); // the page still responds
  await status("nextPlayer", "Not passing yet");
  assert.equal(await underline.count(), 0);

  // Right again: green by itself.
  await write("turn.ts", turn);
  await status("nextPlayer", "Cleared");
  await settled();
  await says("Tests: 12 of 12 pass");
  await tick("nextPlayer").waitFor();
  assert.deepEqual(errors, []);
}

async function showsTests() {
  const { page, errors, press, write, shot, code } = await open();
  const tests = page.getByRole("region", { name: "Tests", exact: true });
  const guide = page.getByRole("article", { name: "Guide" });
  const pane = (name) => page.getByRole("tablist", { name: "Guide and tests" }).getByRole("tab", { name }).click();
  const corner = page.getByRole("group", { name: "Code status" });
  const row = (text) => tests.locator(".jq-case", { hasText: text });
  const board = await source("functions/board.ts");
  const turn = await source("functions/turn.ts");
  assert.equal(await tests.isVisible(), false);
  await corner.getByText("Tests: 12 of 12 pass").waitFor();

  // Opened from the corner, it unfolds what doesn't pass.
  await write("board.ts", board.replace("cell < 9", "cell < 8"));
  await clickOn(page, corner.getByRole("button", { name: "Tests: 11 of 12 pass" }));
  const failing = row("one free cell at the end is enough");
  await failing.getByText("isBoardFull returned true").waitFor();
  await tests.getByRole("button", { name: "isBoardFull 3 of 4 pass" }).waitFor();
  assert.equal(await tests.locator(".jq-case").count(), 4);
  assert.equal(await tests.locator(".jq-case.jq-failing").count(), 1);
  assert.equal(await failing.getByRole("img", { name: /^\["X", "O"/ }).count(), 1, "the board is drawn");

  // A line unfolds to its data, and that to its code.
  await clickOn(page, failing);
  await tests.getByText("Catches a loop that stops one cell too early.").waitFor();
  assert.equal(await tests.getByText("const result =").count(), 0);
  await shot("tests-row");
  await press("Show the test code");
  await tests.getByText("const result = isBoardFull(board);").waitFor();
  await shot("tests-code");

  // Results follow along, and what was unfolded stays that way.
  await write("board.ts", board.replace("next[cell] = mark", "next[cell] = 'X'"));
  await tests.getByRole("button", { name: "isBoardFull 4 of 4 pass" }).waitFor();
  await tests.getByText("const result = isBoardFull(board);").waitFor();
  await failing.click();
  await tests.getByText("const result =").waitFor({ state: "detached" });
  await press("Check placeMark"); // stays in the tests
  const placed = row("marks that were already there stay");
  await placed.getByText("placeMark returned").waitFor();
  await placed.getByRole("button").focus();
  await page.keyboard.press("Enter");
  await tests.getByText("What happened").waitFor();
  await shot("tests-returned");

  // Code that never finishes has no results per line.
  await write("turn.ts", turn.replace('return player === "X"', 'while (true); return player === "X"'));
  await press("Check nextPlayer");
  await tests.getByText("endless loop").waitFor();
  await row("O goes after X").getByRole("img", { name: /^Not run/ }).waitFor();

  await tests.getByRole("button", { name: "How the tests are run" }).click();
  await tests.getByText("export function runChecks").waitFor();
  await pane("Guide");
  await guide.waitFor();
  assert.equal(await tests.isVisible(), false);
  await pane("Tests");
  await press("Back to the game");
  assert.equal(await tests.isVisible(), false);
  assert.equal(await code.evaluate((node) => node === document.activeElement), true);

  // From a function's page in the guide.
  await page.locator(".jq-checklist button", { hasText: "cellAtPoint" }).click();
  // The buttons of a new page still move for a moment, and a click could miss.
  await settled(guide.getByRole("button", { name: "See the tests" }));
  await press("See the tests");
  await row("the middle is cell 4").waitFor();
  await shot("tests-list");

  // A result that comes in while the mouse button is down redraws the guide, and the click still counts.
  await write("turn.ts", turn);
  await tests.getByRole("button", { name: /^nextPlayer \d of \d pass/ }).waitFor();
  await write("turn.ts", turn.replace('return player === "X"', 'while (true); return player === "X" '));
  await pane("Guide");
  await corner.getByText("Testing 2 functions…").waitFor();
  const box = await guide.getByRole("button", { name: "See the tests" }).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await corner.getByText(/^Testing/).waitFor({ state: "detached" });
  await page.mouse.up();
  await row("the middle is cell 4").waitFor();
  await press("Show or hide files");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("tests-phone");
  assert.deepEqual(errors, []);
}

/** Code that means harm, in the player and without the check before running: nothing gets out, and the page goes on. The site around it has no policy of its own here. */
async function keepsCodeInside() {
  const context = await browser.newContext(), page = await context.newPage(), reached = [], udp = createSocket("udp4").unref();
  pagesOfPart.getStore()?.push(page, context);
  page.setDefaultTimeout(20_000);
  udp.on("message", () => reached.push("webrtc")).bind(0, "127.0.0.1");
  await once(udp, "listening");
  await context.route("https://outside.example/**", (route) => {
    reached.push(new URL(route.request().url()).pathname);
    return route.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "text/html", body: "outside" });
  });
  await page.goto(`${SITE}/#play`);
  await page.waitForFunction(() => window.play?.Player);
  const out = "https://outside.example", rtc = `const p = new RTCPeerConnection({ iceServers: [{ urls: "stun:127.0.0.1:${udp.address().port}" }] }); p.createDataChannel("x"); await p.setLocalDescription(await p.createOffer());`;
  const inner = (script) => `const f = document.createElement("iframe"); f.srcdoc = ${JSON.stringify(script)}; document.body.append(f);`;
  const tries = {
    page: "return parent.document.title;", cookie: "return document.cookie;", storage: "return localStorage.length;", database: `return indexedDB.open("jacquard");`, text: `return (0, eval)("1 + 1");`,
    fetch: `await fetch("${out}/fetch"); return "sent";`, site: `await fetch(${JSON.stringify(SITE)}); return "read";`, top: `top.location.href = "${out}/top"; return "gone";`,
    webrtc: `${rtc} return "sent";`, image: `new Image().src = "${out}/image";`, beacon: `navigator.sendBeacon("${out}/beacon", "x");`, style: `document.head.append(Object.assign(document.createElement("style"), { textContent: "body { background: url(${out}/style) }" }));`,
    script: `document.head.append(Object.assign(document.createElement("script"), { src: "${out}/script" }));`, frame: `document.body.append(Object.assign(document.createElement("iframe"), { src: "${out}/frame" }));`,
    form: `const f = document.createElement("form"); f.action = "${out}/form"; document.body.append(f); f.submit();`, popup: `open("${out}/popup");`,
    worker: `new Worker(URL.createObjectURL(new Blob(['fetch("${out}/worker")'])));`, innerWebrtc: inner(`<script type="module">${rtc}</script>`),
    innerNonce: `const nonce = [...document.scripts].map((one) => one.nonce).find(Boolean) ?? ""; ${inner("NONCE").replace('"NONCE"', JSON.stringify(`<script type="module" nonce="N">${rtc}</script>`) + '.replace("N", nonce)')}`,
  };
  const code = `const wait = (ms) => new Promise((done) => setTimeout(done, ms));
setTimeout(async () => {
${Object.entries(tries).map(([name, text]) => `  try { const got = await (async () => { ${text} })(); if (got !== undefined) console.log("GOT ${name} " + got); } catch {}`).join("\n")}
  await wait(1200); console.log("done");
});`;
  const result = await page.evaluate((code) => new Promise((resolve) => {
    const place = document.body.appendChild(document.createElement("div")), logs = [];
    const player = (window.harm = new window.play.Player(place, { title: "harm", onLog: (text) => { logs.push(text); if (text === "done") resolve(logs); }, onMistake: ({ message }) => resolve([message]) }));
    void player.run({ build: { number: 1, folder: "", texts: {}, scripts: [{ path: "harm.ts", code }], game: {}, scenes: { s: { name: "s" } } }, scene: "s" });
  }), code);
  assert.deepEqual(result, ["done"]);
  assert.deepEqual(reached, []);

  // What never ends, or never stops talking, is closed, and the page can be used all the time.
  // It ends by itself after a while, because a browser lets such code go on even after its frame, and the browser itself, are closed.
  const stuck = { answers: `setTimeout(() => { for (let end = performance.now() + 15000; performance.now() < end;); }, 200);`, messages: `setTimeout(() => { for (let end = performance.now() + 4000; performance.now() < end;) parent.postMessage({ type: "log", message: "x" }, "*"); }, 200);` };
  const closed = [];
  // One after the other, because one that is stuck holds up the other. The second one shows that a new scene can start after that.
  for (const code of Object.values(stuck)) closed.push(await page.evaluate((code) => new Promise((resolve) => {
    const place = document.body.appendChild(document.createElement("div"));
    let said, slowest = 0, last = performance.now();
    const clock = setInterval(() => { const now = performance.now(); slowest = Math.max(slowest, now - last); last = now; }, 20);
    const player = new window.play.Player(place, { title: "stuck", onMistake: ({ message }) => (said = message), onClosed: () => setTimeout(() => { clearInterval(clock); resolve({ said, slowest, frames: place.querySelectorAll("iframe").length }); }, 1500) });
    void player.run({ build: { number: 1, folder: "", texts: {}, scripts: [{ path: "stuck.ts", code }], game: {}, scenes: { s: { name: "s" } } }, scene: "s" }).then((mistake) => mistake && resolve({ said: `didn't start: ${mistake.message}`, slowest, frames: -1 }));
  }), code));
  assert.match(closed[0].said, /stopped answering/);
  assert.match(closed[1].said, /far too many messages/);
  assert.deepEqual(closed.map(({ frames }) => frames), [0, 0]);
  if (process.env.E2E_SHOTS) console.log("the page waited at most", closed.map(({ slowest }) => `${Math.round(slowest)} ms`).join(" and "));
  udp.close();
  await context.close();
}

/** The packaged studio, on a plain page that only allows what the studio needs. */
async function worksInAHostPage() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(10_000);
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  const policy = [
    "default-src 'none'", "script-src 'self' 'unsafe-inline' blob:", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "connect-src 'self' data:",
  ].join("; ");
  const TYPES = { js: "text/javascript", css: "text/css" };
  await page.route("**/host/**", async (route) => {
    const name = new URL(route.request().url()).pathname.replace("/host/", "");
    if (name) {
      return route.fulfill({ contentType: TYPES[name.split(".").pop()], body: await readFile(`dist/studio/${name}`) });
    }
    await route.fulfill({
      contentType: "text/html",
      headers: { "content-security-policy": policy, "x-content-type-options": "nosniff" },
      body: `<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="studio.css">
        <body style="margin:0"><main id="lab" style="height:100vh"></main><script type="module">
        import { mountStudio } from "./studio.js";
        mountStudio(document.querySelector("#lab"), { gameId: "tic-tac-toe", onExit() { document.title = "left"; } });
        </script>`,
    });
  });
  await page.goto(`${SITE}/host/`);
  const canvas = page.frameLocator("iframe[title=Game]").locator("canvas");
  await canvas.waitFor();
  await page.getByRole("treeitem", { name: "turn.ts" }).click();
  await page.locator(".cm-content").getByText("placeMark").last().click();
  await page.keyboard.press("F9");
  await page.getByRole("button", { name: "Debug", exact: true }).click();
  await canvas.waitFor();
  await canvas.click();
  await page.locator(".jq-current-line", { hasText: "placeMark" }).waitFor();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/host-page.png` });
  await page.getByRole("button", { name: "Games", exact: true }).click();
  assert.equal(await page.title(), "left");
  assert.deepEqual(problems, []);
}

/** Goes through the explanations of First steps, doing what they ask. */
/** The first milestone: its four steps with the learner's own program, playing it, and the next book that opens. */
async function buildsAGame() {
  const { page, errors, shot } = await open();
  await page.setViewportSize({ width: 1280, height: 1600 }); // the editor only draws lines in view, and `write` reads them
  await page.goto(`${SITE}/#lesson/E1`);
  await page.getByRole("button", { name: /rock-paper-scissors/ }).click();
  assert.match(page.url(), /#lesson\/rock-paper-scissors$/);
  const step = (title) => page.locator(".jq-scroller:not([hidden]) section", { has: page.locator("h2", { hasText: title }) }).last();
  const write = async (part, edit) => {
    await part.locator(".cm-content").last().click(); // brings all of it into view, which is what gets drawn
    await page.waitForTimeout(200);
    const code = (await part.locator(".cm-line").allInnerTexts()).map((line) => line.replace(/\n$/, "")).join("\n");
    await part.locator(".cm-content").last().click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(edit(code));
    await page.keyboard.press("Control+Enter");
  };
  const put = (rules) => (code) => code.replace("\nconsole.log(result)", `\n${rules}\n\nconsole.log(result)`);

  const explain = step("Spec");
  await explain.locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await explain.locator(".jq-out pre", { hasText: "rock" }).waitFor();
  assert.equal(await explain.locator(".jq-out pre").innerText(), "rock\nscissors");
  await explain.locator(".cm-line", { hasText: "const player" }).getByText("player", { exact: true }).click({ button: "right" });
  await page.getByText("the game fills in the button you pressed").first().waitFor();
  await page.keyboard.press("Escape");

  await step("Step 2").getByText("This step continues with your program from step 1.").waitFor();
  await write(step("Step 1"), put('if (player === computer) {\n  result = "nobody";\n}'));
  await step("Step 1").getByText("Not yet.").waitFor();
  await write(step("Step 1"), (code) => code.replace("nobody", "draw"));
  await step("Step 1").getByText("Right.").waitFor();
  await write(step("Step 2"), put('// mine\nif (player === "rock" && computer === "scissors" || player === "paper" && computer === "rock" || player === "scissors" && computer === "paper") {\n  result = "you win";\n} else if (player !== computer) {\n  result = "computer wins";\n}'));
  await step("Step 2").getByText("Right.").waitFor();
  await step("Step 3").getByText("// mine").waitFor(); // it goes on with the learner's own program
  await write(step("Step 3"), put('if (result === "you win") {\n  playerPoints = playerPoints + 1;\n}\nif (result === "computer wins") {\n  computerPoints = computerPoints + 1;\n}'));
  await step("Step 3").getByText("Right.").waitFor();
  await shot("game-step");

  // Work and place survive a reload.
  await page.getByText("Saved in this browser").waitFor();
  await page.reload();
  await step("Step 4").getByText("// mine").waitFor();
  assert.equal(await page.locator(".jq-table").count(), 0);
  await write(step("Step 4"), put('for (let i = 0; i < playerPoints; i++) {\n  playerStars = playerStars + "*";\n}\nfor (let i = 0; i < computerPoints; i++) {\n  computerStars = computerStars + "*";\n}'));
  await step("Step 4").getByText("Right.").waitFor();

  const table = page.locator(".jq-table");
  await table.locator("wa-button").click();
  let rounds = 0;
  while (!(await table.getByText("The game is over.").count())) {
    assert.ok(++rounds < 500, "a game ends");
    const rock = table.getByRole("button", { name: "rock" });
    if (await rock.isEnabled()) await rock.click();
    else await page.waitForTimeout(20);
    if (rounds === 2) await shot("game-play");
  }
  assert.match(await table.locator(".jq-table-score").innerText(), /You 3 : [0-2] Computer|You [0-2] : 3 Computer/);
  assert.deepEqual((await table.locator(".jq-table-stars").allInnerTexts()).map((stars) => stars.length).sort().at(-1), 3);
  await shot("game-over");

  // An endless loop doesn't hang the page.
  await write(step("Step 4"), (code) => code.replace("console.log(result)", "while (true) {}\nconsole.log(result)"));
  await table.locator("wa-button").click();
  await table.getByRole("button", { name: "rock" }).click();
  await table.getByText("took too long").waitFor();

  // It stays completed, and Book 2 is open.
  await page.getByText("Next is Chapter 2: Strings and arrays.").waitFor();
  await page.getByRole("button", { name: "Continue to Strings" }).click();
  await page.getByRole("heading", { name: "Strings", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}

/** The second milestone: built with the learner's own program, then played to the end, won or lost. */
async function buildsGuessTheWord() {
  const { page, errors, shot } = await open();
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto(`${SITE}/#lesson/guess-the-word`);
  const step = (title) => page.locator(".jq-scroller:not([hidden]) section", { has: page.locator("h2", { hasText: title }) }).last();
  const write = async (part, edit) => {
    await part.locator(".cm-content").last().click(); // brings all of it into view, which is what gets drawn
    await page.waitForTimeout(200);
    const code = (await part.locator(".cm-line").allInnerTexts()).map((line) => line.replace(/\n$/, "")).join("\n");
    await part.locator(".cm-content").last().click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(edit(code));
    await page.keyboard.press("Control+Enter");
  };
  const put = (rules) => (code) => code.replace("\nconsole.log(shown)", `\n${rules}\n\nconsole.log(shown)`);

  const explain = step("Spec");
  await explain.locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await explain.locator(".jq-out pre", { hasText: "tree" }).waitFor();
  assert.equal(await explain.locator(".jq-out pre").innerText(), 'tree\ne\n["s", "e"]');

  // The starting program says what each part gives, and so does "What's this?".
  await step("Step 1").getByText("// The secret word. A string in lowercase letters.").waitFor();
  await step("Step 1").locator(".cm-line", { hasText: "const guess =" }).getByText("guess", { exact: true }).click({ button: "right" });
  await page.getByText("It's never one that was guessed before.").first().waitFor();
  await page.keyboard.press("Escape");

  // A check can start in the middle of a game, and says so.
  await write(step("Step 1"), put('for (const letter of word) {\n  shown = shown + (letter === guess ? letter : "_");\n}'));
  await step("Step 1").getByText("Not yet.").waitFor();
  await step("Step 1").getByText('guesses = ["t", "s", "e"]').first().waitFor();
  await shot("word-not-yet");
  await write(step("Step 1"), (code) => code.replace("letter === guess", "guesses.includes(letter)"));
  await step("Step 1").getByText("Right.").waitFor();
  await write(step("Step 2"), put("if (!word.includes(guess)) {\n  wrong = wrong + 1;\n}"));
  await step("Step 2").getByText("Right.").waitFor();
  await write(step("Step 3"), put('if (shown === word) {\n  result = "won";\n} else if (wrong === 8) {\n  result = "lost";\n}'));
  await step("Step 3").getByText("Right.").waitFor();

  // Rare letters first lose the game, common ones first mostly win it. Used letters stay off.
  const table = page.locator(".jq-table");
  const play = async (order) => {
    await table.locator("wa-button").click();
    await table.getByText("Guess a letter.").waitFor();
    for (const letter of order) {
      const key = table.getByRole("button", { name: letter, exact: true });
      const over = table.getByText("The game is over.");
      while (!(await key.isEnabled()) && !(await over.count())) await page.waitForTimeout(10);
      if (await over.count()) break;
      await key.click();
      assert.equal(await key.isEnabled(), false);
      if (letter === order[2]) await shot("word-play");
    }
    await table.getByText("The game is over.").waitFor();
    return [await table.locator(".jq-table-says").innerText(), await table.locator(".jq-table-word").innerText(), await table.innerText()];
  };
  const [lost, , all] = await play("qxzjvyfwkpbuhmdgcsnlirotae");
  assert.match(lost, /^The game is over\. You lost\. The word was "[a-z]+"\.$|You won!$/);
  if (lost.includes("lost")) assert.match(all, /Wrong guesses: 8 of 8/);
  await shot("word-over");
  const [says, word] = await play("eratinlocsdgmpuhbkwfyvjzxq");
  if (says.endsWith("You won!")) assert.match(word, /^[a-z]+$/);
  else assert.match(says, /You lost/);

  await page.getByText("Next is Chapter 3: Types and functions.").first().waitFor();
  await page.setViewportSize({ width: 375, height: 700 });
  await table.scrollIntoViewIfNeeded();
  await shot("word-phone");
  assert.ok(await table.evaluate((node) => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= innerWidth), "fits a phone");
  assert.deepEqual(errors, []);
  await page.close();
}

/** Writes test cases that miss a mistake, then builds Guess the number out of functions and plays it. */
async function buildsGuessTheNumber() {
  const { page, errors, shot } = await open();
  await page.setViewportSize({ width: 1280, height: 1600 });
  const write = async (box, code) => {
    await box.locator(".cm-content").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(code);
    await page.keyboard.press("Control+Enter");
  };

  await page.goto(`${SITE}/#lesson/F5`);
  const task = page.locator(".jq-cell-code").filter({ has: page.locator('[aria-label="Your code for The missing test case"]') });
  const isFree = "function isFree(total: number): boolean {\n  return total >= 50;\n}\nconst below = isFree(20) === false;\nconst above = isFree(80) === true;\n";
  await write(task, `${isFree}const allPass = below && above;`);
  await task.getByText("Not yet.").waitFor();
  await task.getByText("All your test cases pass, although this version has a mistake.").waitFor();
  assert.equal(await task.locator(".jq-checks .jq-wrong").count(), 1);
  await shot("test-cases-not-yet");
  await write(task, `${isFree}const border = isFree(50) === true;\nconst allPass = below && border && above;`);
  await task.getByText("Right.").waitFor();

  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/guess-the-number`);
  const step = (title) => page.locator(".jq-scroller:not([hidden]) section", { has: page.locator("h2", { hasText: title }) }).last();
  const pass = async (title, code) => {
    await write(step(title), code);
    await step(title).getByText("Right.").waitFor();
  };
  await shot("number-spec");
  let code = `const secret: number = 37;
const typed: string = "50";
const guesses: number[] = [20, 60];
function readGuess(text: string): number | null {
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : null;
}
const guess = readGuess(typed);
`;
  await pass("Step 1", code);
  code += `type Answer = "too low" | "too high" | "correct";
function compareGuess(secret: number, guess: number): Answer {
  return guess < secret ? "too low" : guess > secret ? "too high" : "correct";
}
let answer: Answer | null = null;
if (guess !== null) answer = compareGuess(secret, guess);
`;
  // A type that allows any string runs, but doesn't pass.
  await write(step("Step 2"), code.replace('"too low" | "too high" | "correct"', "string"));
  await step("Step 2").getByText("should be a type error, but your code allows it").waitFor();
  await pass("Step 2", code);
  code += 'const allPass = compareGuess(50, 49) === "too low" && compareGuess(50, 50) === "correct" && compareGuess(50, 51) === "too high";\n';
  await pass("Step 3", code);
  await pass("Step 4", `${code}function gameResult(answer: Answer | null, left: number): "won" | "lost" | null {
  if (answer === "correct") return "won";
  return left === 0 ? "lost" : null;
}
const left = 7 - guesses.length - (guess === null ? 0 : 1);
const result = gameResult(answer, left);`);

  const table = page.locator(".jq-table");
  const says = table.locator(".jq-table-says");
  const input = table.getByLabel("Your guess");
  const enter = async (text) => {
    await input.fill(text);
    await input.press("Enter");
    await page.waitForFunction(() => {
      const table = document.querySelector(".jq-table");
      return !table.querySelector("input").disabled || table.innerText.includes("The game is over.");
    });
    return says.innerText();
  };
  await table.locator("wa-button").click();
  await table.getByText("I picked a number from 1 to 100.").waitFor();
  assert.equal(await enter("hello"), "That isn't a whole number from 1 to 100. Try again.");
  assert.match(await table.innerText(), /Guesses left: 7/);
  let [low, high, said] = [1, 100, ""];
  while (!said.startsWith("The game is over")) {
    const guess = Math.floor((low + high) / 2);
    said = await enter(String(guess));
    if (said.includes("too low")) low = guess + 1;
    else high = guess - 1;
    if (low > 1 && high < 100) await shot("number-play");
  }
  assert.match(said, /You won! The number was \d+\.$/, "halving always finds it");
  await shot("number-over");

  // Always guessing 1 loses, or wins right away.
  await table.locator("wa-button").click();
  do said = await enter("1"); while (!said.startsWith("The game is over"));
  assert.match(said, /You (lost|won)/);
  if (said.includes("lost")) assert.equal(await table.locator(".jq-table-guesses li").count(), 7);

  await page.getByText("Next is Chapter 4: Interfaces and objects.").first().waitFor();
  await page.setViewportSize({ width: 375, height: 700 });
  await table.scrollIntoViewIfNeeded();
  await shot("number-phone");
  assert.ok(await table.evaluate((node) => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= innerWidth), "fits a phone");
  assert.deepEqual(errors, []);
  await page.close();
}

/** On a Mac, texts and hints name its own keys, and those work. */
async function knowsAMac() {
  const { page, errors, shot } = await open();
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }));
  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/E1`);
  const cell = (i) => page.locator(".jq-cell-code").nth(i);
  await page.getByText("Cmd+/").first().waitFor();
  const wrong = () => page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll("[title]")].map((node) => node.title)].join("\n").match(/.*Ctrl(?!\+Space).*/g));
  assert.equal(await wrong(), null);
  assert.equal(await page.locator('[title^="Save (Cmd+S)"]').count(), 1);
  assert.equal(await page.locator('[title*="(Fn+F1"]').count() > 0, true);

  // Cmd+/ on the second line, and Cmd+Enter to run.
  await cell(1).locator(".cm-line").nth(1).click();
  await page.keyboard.press("Meta+/");
  await cell(1).locator(".cm-line", { hasText: "//" }).waitFor();
  await page.keyboard.press("Meta+Enter");
  await cell(1).locator(".jq-out pre").waitFor();
  assert.ok(!(await cell(1).locator(".jq-out pre").innerText()).includes("two"));
  await shot("mac");

  // Cmd+click follows a name. Ctrl+click is a Mac's right-click, so it doesn't.
  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/D2`);
  const name = cell(0).locator(".cm-line").first().getByText("scores");
  const uses = page.getByRole("dialog", { name: "Where scores is used" });
  await name.click({ modifiers: ["Control"] });
  await page.waitForTimeout(300);
  assert.equal(await uses.isVisible(), false);
  await name.click({ modifiers: ["Meta"] });
  await uses.waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}

async function teachesFirstSteps() {
  const { page, errors, shot } = await open();
  await page.goto(`${SITE}/#lesson/E1`);
  const cell = (i) => page.locator(".jq-cell-code").nth(i);
  const says = (i, text) => cell(i).locator(".jq-out").getByText(text).first().waitFor();
  const click = (i, line) => cell(i).locator(".cm-line").nth(line).click();
  const run = () => page.keyboard.press("Control+Enter");

  // The first program can be seen, and run, without scrolling.
  await page.setViewportSize({ width: 1280, height: 850 });
  await cell(0).waitFor();
  const { y, height } = await cell(0).boundingBox();
  assert.ok(y > 0 && y + height < 850, `the first program ends at ${y + height}`);
  await shot("first-program");
  await click(0, 0);
  await page.keyboard.press("Shift+Enter");
  await says(0, "Hello!");
  assert.equal(await cell(0).getAttribute("data-selected"), null, "Shift+Enter goes on");
  await click(1, 1);
  await page.keyboard.press("Control+/");
  await cell(1).getByText('// console.log("two");').waitFor();
  await run();
  await says(1, "three");
  assert.equal(await cell(1).locator(".jq-out pre").innerText(), "one\nthree");
  await page.getByText("a note for people").waitFor();

  // Pressing on while a program runs: the runs wait their turn.
  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/E1`);
  await click(2, 0);
  for (let i = 0; i < 6; i++) await page.keyboard.press("Shift+Enter");
  for (const i of [2, 3, 4]) await cell(i).locator(".jq-out pre").first().waitFor();
  assert.equal(await page.getByText("to continue.").count(), 0); // nothing is locked

  // One book at a time: going to another one changes the list and closes the old tabs.
  await page.goto(`${SITE}/#lesson/E1`);
  await page.getByRole("button", { name: /mistakes-and-errors/ }).first().click();
  assert.equal(await page.locator(".jq-file-tab").count(), 2);
  await page.getByRole("button", { name: "Chapter 2: Strings and arrays" }).click();
  await page.getByRole("heading", { name: "Strings", exact: true }).waitFor();
  assert.equal(await page.locator(".jq-file-tab").count(), 1);
  await page.getByRole("button", { name: "Chapter 1: First steps" }).click();
  await page.getByRole("heading", { name: "The editor", exact: true }).waitFor();

  // Broken programs have their red line from the start. It says what is wrong, and goes when the program is repaired.
  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/E2`);
  const red = (i) => cell(i).locator(".cm-lintRange-error");
  await red(0).waitFor();
  await red(0).hover();
  await page.locator(".cm-tooltip-lint").getByText("the closing quote is missing").waitFor();
  await shot("red-line");
  await page.mouse.move(5, 500);
  await click(0, 0);
  await page.keyboard.press("End");
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.type('"');
  await red(0).waitFor({ state: "hidden" });
  await run();
  await says(0, "Hello");
  await page.getByText("Quotes and brackets come in pairs").waitFor();

  await red(1).waitFor();
  await click(1, 2);
  await page.keyboard.type("}");
  await red(1).waitFor({ state: "hidden" });
  await run();
  await says(1, "done");

  assert.equal(await red(2).count(), 0, "nothing to see before it runs");
  await click(2, 0);
  await run();
  await says(2, "Line 3: Total is not defined");
  await says(2, "There's no variable named");
  await red(2).waitFor();
  assert.equal(await page.getByText("Capitals matter").count(), 0);

  await click(3, 0);
  await run();
  await says(3, "8");
  await page.getByText("not what you meant").waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}

/** The type checker: only downloaded by a lesson about types, red lines, marking, and what happens without a connection. */
async function checksTypes() {
  const { page, errors, shot } = await open();
  const downloads = [];
  page.on("request", (request) => /\/types-[^/]*\.js$/.test(request.url()) && downloads.push(request.url()));
  const cell = (label) => page.locator(".jq-cell-code").filter({ has: page.locator(`[aria-label="${label}"]`) });
  const program = (i) => page.locator(".jq-cell-code").nth(i);
  const red = (box) => box.locator(".cm-lintRange-error");
  const write = async (box, text) => {
    await box.locator(".cm-content").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(text);
  };
  const run = () => page.keyboard.press("Control+Enter");

  await page.goto(`${SITE}/#lesson/D2`);
  await program(0).locator(".cm-line").first().click();
  await run();
  await program(0).locator(".jq-out pre").first().waitFor();
  assert.deepEqual(downloads, [], "other lessons don't download it");

  await page.goto("about:blank");
  await page.goto(`${SITE}/#lesson/T1`);
  await red(program(2)).waitFor();
  assert.equal(downloads.length, 1);
  await red(program(2)).hover();
  await page.locator(".cm-tooltip-lint").getByText("This needs a value of type number, but it gets one of type string.").waitFor();
  await shot("type-error");
  await page.mouse.move(5, 500);

  // A program with a type error doesn't compile, so it doesn't run.
  await program(2).locator(".cm-line").first().click();
  await run();
  await program(2).getByText("Type error on line 2: Type 'string' is not assignable to type 'number'.").waitFor();
  assert.equal(await program(2).locator(".jq-out pre").count(), 1, "only the error, nothing printed");
  assert.equal(await page.getByText("That was a").count(), 0);
  await red(program(2)).waitFor();
  await write(program(2), "let price: number = 5;\nprice = 7;\nconsole.log(price * 2);");
  await red(program(2)).waitFor({ state: "hidden" });
  await run();
  await program(2).locator(".jq-out pre", { hasText: "14" }).waitFor();
  await page.getByText("That was a").waitFor();
  assert.equal(await program(2).locator(".jq-error").count(), 0);

  // A single & is an error that names the right sign, and nothing runs.
  await write(program(0), "console.log(true & false);");
  await program(0).locator(".cm-lintRange-error").first().hover();
  await page.locator(".cm-tooltip-lint").getByText("use &&, like C, C++").waitFor();
  await page.mouse.move(5, 500);
  await run();
  await program(0).getByText("use &&, like C, C++").first().waitFor();
  assert.equal(await program(0).locator(".jq-out pre:not(.jq-error)").count(), 0);

  // A task about types: running without them, or with `any`, doesn't pass.
  const task = cell("Your code for Three variables");
  const rest = "\ntitle = \"Dune\";\npages = 412;\nfinished = false;";
  await write(task, `let title: string;\nlet pages: any;\nlet finished: boolean;${rest}`);
  await run();
  await task.getByText("Not yet.").waitFor();
  await task.getByText("should be a type error, but your code allows it").waitFor();
  assert.equal(await task.locator(".jq-checks .jq-wrong").count(), 1);
  await shot("type-task");
  await write(task, `let title: string;\nlet pages: number;\nlet finished: boolean;${rest}`);
  await run();
  await task.getByText("Right.").waitFor();
  assert.equal(downloads.length, 1, "it is only downloaded once");
  assert.deepEqual(errors, []);

  // Without a connection, it says so and doesn't pass. Later it works again.
  await page.goto("about:blank");
  await page.route(/\/types-[^/]*\.js$/, (route) => route.abort());
  await page.goto(`${SITE}/#lesson/T1`);
  const list = cell("Your code for An empty array");
  await write(list, "const temperatures: number[] = [];\ntemperatures.push(21);\ntemperatures.push(19);");
  await run();
  await list.getByText("We couldn't load the type checker").waitFor();
  assert.equal(await list.getByText("Right.").count(), 0);
  await page.unroute(/\/types-[^/]*\.js$/);
  await list.locator(".cm-content").click();
  await run();
  await list.getByText("Right.").waitFor();
  await page.close();
}

/** Goes through the lists lesson as a learner might, in the notebook. */
async function teachesLists() {
  const { page, errors, shot } = await open();
  // Open from the start, without completing anything before it.
  await page.goto(`${SITE}/#lesson/D2`);
  await page.getByRole("heading", { name: "Arrays", exact: true }).waitFor();
  assert.ok(await page.locator(".jq-file", { hasText: /1\.2\.2\s*arrays\.ts/ }).isEnabled());
  const task = (title) => page.locator("section", { has: page.locator("h3", { hasText: new RegExp(`^${title.replace("?", "\\?")}(\\s*Cleared)?$`) }) }).last();
  const says = (box, text) => box.getByText(text).first().waitFor();
  const tool = (name) => page.getByRole("toolbar").getByRole("button", { name, exact: true }).click();
  const write = async (box, text) => {
    await box.locator(".cm-content").last().click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(text);
  };
  await page.locator(".jq-page").waitFor();

  // Predict, see it written properly, then change the program.
  const queue = task("Changing an array");
  await queue.getByLabel("What does Changing an array print?").click();
  await tool("Run");
  await says(queue, "Type what you think it prints first.");
  await page.keyboard.insertText("dev, ben, cleo");
  await page.keyboard.press("Control+Enter");
  await says(queue, "Right.");
  assert.equal(await queue.locator("textarea").inputValue(), '["Dev", "Ben", "Cleo"]');
  await says(queue, "Now change the program"); // it comes once the program has run
  await write(queue, 'console.log(["Dev", "Ben", "Cleo"]);');
  await tool("Run");
  await says(queue, 'but it should print ["Dev", "Ben", "Cleo", "Eli"]');
  await write(queue, 'console.log(["Dev", "Ben", "Cleo", "Eli"]);');
  await page.keyboard.press("Control+Enter");
  await says(queue, "One way to do it");

  // Suggestions after a dot, and following a name to its uses.
  const program = page.locator(".jq-cell-code").first();
  await program.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nscores.pu");
  await page.locator(".cm-tooltip-autocomplete").getByText("push").waitFor();
  await page.waitForTimeout(150); // suggestions can't be accepted at once, so that typing on doesn't pick one
  await page.keyboard.press("Tab");
  await program.getByText("scores.push").waitFor();
  await program.locator(".cm-line").first().getByText("scores").click({ modifiers: ["Control"] });
  await page.getByRole("dialog", { name: "Where scores is used" }).getByText("Used in 3 places").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Start again" }).click();

  // The next program uses a variable from the one above, which doesn't have to run first.
  const second = page.locator(".jq-cell-code").nth(1);
  await second.locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await second.locator(".jq-out pre").getByText("7", { exact: true }).waitFor();
  await second.getByText("scores", { exact: true }).click({ modifiers: ["Control"] });
  await page.locator(".jq-cell-code[data-selected] .cm-line", { hasText: "const scores" }).waitFor();

  // A wrong guess gives nothing away. The learner guesses again, or runs the program, and only then reads why.
  const positions = task("Positions");
  const guess = positions.locator("textarea");
  await guess.fill("red green 3");
  await guess.press("Control+Enter");
  await says(positions, "Not quite.");
  assert.ok(!(await positions.innerText()).includes("Positions start at 0"));
  assert.equal(await positions.locator(".jq-out pre").count(), 0);
  await positions.getByRole("button", { name: "run the program" }).click();
  await says(positions, "Positions start at 0");
  assert.equal(await positions.locator(".jq-out pre").first().innerText(), "red\nblue\n3");

  // The explanation says what a program does after it has run, not before.
  const first = page.locator(".jq-cell-code").first();
  assert.equal(await page.getByText("which is the number of values in it").count(), 0);
  await first.locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await page.getByText("which is the number of values in it").waitFor();

  // One Run shows what it prints, and checks it.
  const total = task("Add them up");
  await write(total, "const prices = [4, 10, 6];\nlet total = 20;\nconsole.log(total);");
  await tool("Run");
  await says(total, "With prices = [7]: ");
  await tool("Hint");
  await says(total, "Hint 1 of 3");
  await write(total, "const prices = [4, 10, 6];\nlet total = 0;\nwhile (true) {}");
  await tool("Run");
  await total.getByText("[*]:").waitFor();
  await tool("Stop");
  await says(total, "Stopped.");
  await write(total, "const prices = [4, 10, 6];\nlet total = 0;\nprices[9].x;");
  await tool("Run");
  await says(total, "Line 3: Cannot read properties of undefined");
  await says(total, "exists, but it doesn't have a value at that position"); // and the same in plain words
  await total.locator(".cm-lintRange-error").waitFor();
  // The check a moment after typing finds nothing wrong, and leaves the line of the run red.
  await page.waitForTimeout(1000);
  assert.equal(await total.locator(".cm-lintRange-error").count() > 0, true, "the red line stays");

  // Words and signs explain themselves.
  await write(total, "const prices = [4, 10, 6];\nlet total = 0;\nfor (const price of prices) total = total + price;");
  const card = total.getByRole("dialog");
  await total.locator(".cm-line").nth(2).getByText("for", { exact: true }).click({ button: "right" });
  await card.getByRole("heading", { name: "for...of" }).waitFor();
  await page.keyboard.press("Escape");
  await total.locator(".cm-line").nth(1).getByText("total").click();
  await page.keyboard.press("F1");
  await card.getByText("It changes on line 3.").waitFor();
  await page.keyboard.press("Escape");
  await tool("Guide");
  await card.getByRole("button", { name: "[ ] creates an array" }).click();
  await card.getByText("which is a list of values").waitFor();
  await page.keyboard.press("Escape");
  await shot("notebook");

  // Shift+Enter goes on to the next cell. Programs are saved, and can go back to how they were.
  await total.locator(".cm-content").click();
  await page.keyboard.press("Shift+Enter");
  await says(total, "Right.");
  await page.locator(".jq-cell-text[data-selected]").getByText("a score of 50 or more is a pass").waitFor();
  await page.keyboard.press("Shift+Enter"); // from the text on to its program
  await page.locator(".jq-cell-code[data-selected]").getByText("const passed").waitFor();
  await page.keyboard.press("Control+S");
  await page.getByText("Saved in this browser").waitFor();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("// my last words");
  await page.reload(); // at once: the last edit must survive this too
  await page.getByText("// my last words").waitFor();
  await page.getByRole("button", { name: "Expand all" }).click();
  await page.getByText("which is the number of values in it").waitFor(); // seen before, so still there
  await page.getByRole("button", { name: "Expand all" }).click();
  await total.getByText("total + price").waitFor();
  await total.locator(".cm-content").click();
  await tool("Start again");
  assert.ok(!(await total.locator(".cm-content").innerText()).includes("total + price"));

  // What works is cleared. It folds when the next section is started, unless that is switched off.
  const cleared = (box) => box.locator("h3 .jq-cleared-sign");
  await cleared(total).waitFor();
  await page.getByRole("button", { name: "Expand all" }).click();
  await total.locator(".cm-content").waitFor();
  await page.reload();
  const next = task("Build a new array");
  await next.locator(".cm-content").scrollIntoViewIfNeeded();
  const before = (await next.locator(".cm-content").boundingBox()).y;
  await next.locator(".cm-content").click();
  await total.locator(".cm-content").waitFor({ state: "hidden" });
  assert.ok(Math.abs((await next.locator(".cm-content").boundingBox()).y - before) < 2, "stays in place while the rest folds");
  await cleared(total).waitFor();
  await page.getByRole("button", { name: "Collapse all" }).click();
  assert.equal(await page.locator(".jq-cell:visible").count(), 1);
  await page.getByLabel("Auto-hide cleared").uncheck();
  await page.reload();
  assert.equal(await page.getByLabel("Auto-hide cleared").isChecked(), false);
  await next.locator(".cm-content").click();
  await total.locator(".cm-content").waitFor();
  await page.getByLabel("Auto-hide cleared").check();
  await page.getByRole("button", { name: "Expand all" }).click();

  // Headings fold.
  const heading = page.getByRole("button", { name: "Development" });
  await heading.click();
  await total.waitFor({ state: "hidden" });
  await heading.click();

  // The program must not reach the page it is on.
  await write(total, "console.log(typeof document);");
  await tool("Run");
  await says(total, "isn't available here");

  // The final test, with one wrong answer. Passing it completes the lesson.
  const { lists } = await import("../packages/lessons/src/texts/d2-lists.ts");
  for (const [i, versions] of lists.test.entries()) {
    const box = task(`Problem ${i + 1}`);
    let [item] = versions;
    if (item.kind === "choice") {
      await box.locator(".jq-option").nth(item.options.findIndex(({ best }) => !best)).click();
      await says(box, "That's not the best choice.");
      await box.getByRole("button", { name: "Try another one" }).click();
      item = versions[1];
      await box.locator(".jq-option").nth(item.options.findIndex(({ best }) => best)).click();
    } else if (item.kind === "write") {
      await write(box, item.solution);
      await tool("Run");
    } else {
      await box.locator("textarea").fill(item.output.join(" "));
      await tool("Run");
    }
    await says(box, "Right.");
  }
  await page.getByText("Arrays is complete!").waitFor();
  assert.match(await page.locator(".jq-file[aria-current]").innerText(), /\d\d%/);
  assert.match(await page.locator(".jq-book").innerText(), /Chapter 2: Strings and arrays\s*\d+%/);
  assert.equal((await page.locator(".jq-crumbs").innerText()).trim(), "Games / Chapter 2");
  assert.deepEqual(await page.locator(".jq-folder span").allInnerTexts(), ["Lessons", "Guess the word"]);
  await page.getByRole("button", { name: /^Lessons/ }).click();
  await page.locator(".jq-file", { hasText: "1.2.2" }).waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /^Lessons/ }).click();
  await page.getByRole("button", { name: "arrays.ts completed" }).waitFor();

  // On a phone, the files start out hidden.
  await page.setViewportSize({ width: 375, height: 700 });
  await page.locator(".jq-notebook-side").waitFor({ state: "hidden" });
  await page.reload();
  await page.locator(".jq-page").waitFor();
  assert.equal(await page.locator(".jq-notebook-side").isVisible(), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".jq-scroller")].every((n) => n.scrollWidth <= n.clientWidth)), "fits a phone");
  await shot("notebook-phone");
  // A link to a step lands on that step, at any width.
  for (const width of [375, 768, 1280]) {
    for (const [step, name] of [["examples", "Test cases"], ["use", "Development"], ["test", "Verify"]]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("about:blank");
      await page.goto(`${SITE}/#lesson/D2/${step}`);
      await page.locator(".jq-page").waitFor();
      await page.waitForTimeout(400); // the editors measure themselves a moment later
      const off = await page.getByRole("button", { name: new RegExp(`^${name}`) }).evaluate((node) =>
        node.getBoundingClientRect().top - node.closest(".jq-scroller").getBoundingClientRect().top);
      assert.ok(Math.abs(off) < 60, `${step} at ${width} px is off by ${off}`);
    }
  }
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.getByRole("heading", { name: "Lasse Engine" }).or(page.locator(".jq-home")).first().waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}

/** A sheet is imported, cut, animated and walked with, without writing code. */
async function animatesASheet() {
  const { page, errors, shot, press } = await open({ wasm: true });
  await page.goto(`${SITE}/#editor`);
  const field = (name) => page.getByRole("spinbutton", { name, exact: true });
  const message = page.locator(".jq-message");
  const frames = page.locator(".jq-frame");
  const saved = () => page.evaluate(() => new Promise((resolve) => {
    const opening = indexedDB.open("jacquard");
    opening.onsuccess = () => {
      const reading = opening.result.transaction("records").objectStore("records").get("editor/project");
      reading.onsuccess = () => { opening.result.close(); resolve(JSON.parse(reading.result)); };
    };
  }));
  await page.getByText("Drop a picture here").waitFor();

  // Three rows of four people, 24 by 32 pixels each: down, up and right. The last place of the last row is empty.
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), draw = canvas.getContext("2d");
    for (let i = 0; i < 11; i++) {
      const x = (i % 4) * 24, y = Math.floor(i / 4) * 32, swing = [0, 2, 0, -2][i % 4];
      const box = (color, ...at) => { draw.fillStyle = color; draw.fillRect(x + at[0], y + at[1], at[2], at[3]); };
      box("#2b3a55", 8 + swing, 22, 3, 8);
      box("#35476a", 13 - swing, 22, 3, 8);
      box("#c8553d", 7, 12, 10, 11);
      box("#f0c9a0", 7, 3, 10, 9);
      if (i < 4) { box("#222222", 9, 7, 1, 1); box("#222222", 14, 7, 1, 1); }
      if (i >= 8) box("#222222", 15, 7, 1, 1);
    }
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Pictures to import").setInputFiles([
    { name: "hero.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }]);
  await message.getByText("notes.txt: It has to be a PNG, JPEG or WebP.").waitFor();
  const cut = async () => Promise.all(["Columns", "Rows", "Frame width", "Frame height", "Feet, from the left", "Feet, from the top"].map((name) => field(name).inputValue()));
  assert.deepEqual(await cut(), ["4", "3", "24", "32", "12", "30"], "the first guess");
  await shot("editor-sheet");

  // Typing another number and the old one again is one step to undo, and warns while it doesn't fit.
  await field("Columns").fill("5");
  await page.getByText("A frame is 19.20 pixels wide.").waitFor();
  await field("Columns").fill("4");
  await field("Columns").press("Tab");
  await page.locator(".jq-sheet-canvas").click({ position: { x: 5, y: 5 } });
  assert.notEqual(await field("Feet, from the top").inputValue(), "30", "a click moves the feet");
  await page.keyboard.press("Control+z");
  assert.equal(await field("Feet, from the top").inputValue(), "30");

  // An animation from the sheet has every frame that isn't empty.
  await press("New animation");
  assert.equal(await frames.count(), 11);
  await page.waitForFunction(() => document.querySelector(".jq-frame[data-now]") !== document.querySelector(".jq-frame"));
  await press("Pause");
  await press("Delete animation");

  // Eight directions from three rows.
  await page.getByRole("button", { name: "hero", exact: true }).first().click();
  await press("Eight directions");
  await page.getByText("Say which row shows which direction.").waitFor();
  await shot("editor-directions");
  await press("Make the animations");
  await message.getByText("All eight directions are there.").waitFor();
  assert.equal(await page.locator(".jq-inside").count(), 8);
  let { animations: { hero } } = await saved();
  assert.deepEqual(hero["walk-left"], { sheet: "hero", frames: [8, 9, 10], mirrored: true, framesPerSecond: 8 });
  assert.deepEqual(hero["walk-upRight"].frames, [8, 9, 10]);

  // Frame by frame: a time of its own, a frame picked from the sheet, and another order.
  await frames.nth(1).click();
  assert.equal(await page.getByRole("button", { name: "Play", exact: true }).count(), 1, "choosing a frame pauses");
  await field("Its own time (ms)").fill("400");
  await page.getByRole("button", { name: "Frame 1, picture 1, 400 ms" }).waitFor();
  await press("Move frame earlier");
  await page.locator(".jq-picker canvas").focus();
  for (const key of ["ArrowRight", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  assert.equal(await frames.count(), 5);
  assert.deepEqual((await saved()).animations.hero["walk-down"].frames, [{ cell: 1, seconds: 0.4 }, 0, 2, 3, 5]);
  await page.keyboard.press("Control+z");
  assert.equal(await frames.count(), 4);
  await press("Next frame");
  await page.getByText("Frame 1 of 0 to 3").waitFor();
  await field("Frames per second").fill("10");
  await field("Frames per second").press("Tab");
  await press("Same timing for all directions");
  ({ animations: { hero } } = await saved());
  assert.deepEqual([hero["walk-up"].framesPerSecond, hero["walk-up"].frames], [10, [{ cell: 4, seconds: 0.4 }, 5, 6, 7]]);
  assert.deepEqual([hero["walk-left"].framesPerSecond, hero["walk-left"].frames], [10, [8, 9, 10]]);

  // The floor moves along, and the timing fits the length of a round.
  await page.getByText("Moving floor", { exact: true }).click();
  await field("Distance in one round").fill("35");
  await field("Distance in one round").press("Tab");
  await page.getByText("4 frames, 0.35 seconds.").waitFor();
  await press("Play");
  await shot("editor-animation");

  // Walking around happens in the engine.
  await press("Walk around");
  const game = page.locator(".jq-walk canvas").first();
  await settled(game);
  const still = (await game.screenshot()).toString("base64");
  await holdInDialog(page, "ArrowRight", 0.5);
  await shot("editor-walk");
  assert.notEqual((await game.screenshot()).toString("base64"), still, "the character walked");
  await page.keyboard.press("Escape");
  await game.waitFor({ state: "detached" });

  // Everything is still there after opening the page again, and a copy can be opened as a project.
  const before = await saved();
  await page.reload();
  await page.locator(".jq-inside").first().waitFor();
  const download = page.waitForEvent("download");
  await press("Save a copy");
  const copy = await readFile(await (await download).path(), "utf8");
  assert.deepEqual(JSON.parse(copy), before);
  await press("New");
  await press("Continue");
  await page.getByText("Drop a picture here").waitFor();
  await page.getByLabel("Project to open").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from(copy.replace('"rows": 3', '"rows": "3"')) });
  await message.getByText('broken.json: sheet hero, rows: expected a number, not "3"').waitFor();
  await page.getByLabel("Project to open").setInputFiles({ name: "copy.json", mimeType: "application/json", buffer: Buffer.from(copy) });
  await page.locator(".jq-inside").first().waitFor();
  assert.deepEqual(await saved(), before);
  assert.deepEqual(errors, []);
}

/** A table gets its shapes in the editor, and someone walks around it. */
async function shapesATable() {
  const { page, errors, shot, press } = await open({ wasm: true });
  await page.goto(`${SITE}/#editor`);
  const field = (name) => page.getByRole("spinbutton", { name, exact: true });
  const saved = () => page.evaluate(() => new Promise((resolve) => {
    const opening = indexedDB.open("jacquard");
    opening.onsuccess = () => {
      const reading = opening.result.transaction("records").objectStore("records").get("editor/project");
      reading.onsuccess = () => { opening.result.close(); resolve(JSON.parse(reading.result)); };
    };
  }));
  // Saving takes a moment, so this reads until nothing changes any more.
  const parts = async () => {
    for (let last = JSON.stringify(await saved()); ;) {
      await page.waitForTimeout(150);
      const now = await saved(), text = JSON.stringify(now);
      if (text === last) return now.scenes.table.children;
      last = text;
    }
  };
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 48 }), draw = canvas.getContext("2d");
    draw.fillStyle = "#5e3c22";
    for (const x of [4, 54]) draw.fillRect(x, 20, 6, 26);
    draw.fillStyle = "#8a5a34";
    draw.fillRect(0, 4, 64, 24);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Pictures to import").setInputFiles({ name: "table.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await press("New object");
  // The first guess is the lowest third, measured from the feet.
  assert.deepEqual((await parts())[1], { kind: "Solid", name: "solid", children: [{ kind: "Shape", y: -7, box: [64, 14] }] });

  // Places on the canvas, from places measured from the feet.
  const canvas = page.locator(".jq-shape-canvas"), box = await settled(canvas);
  const zoom = Math.min(Math.floor(Math.min((box.width - 80) / 64, (box.height - 80) / 42)), 12);
  const at = (x, y) => [box.x + box.width / 2 + x * zoom, box.y + box.height / 2 + (y + 21) * zoom];
  const drag = async (from, to) => {
    await page.mouse.move(...at(...from));
    await page.mouse.down();
    await page.mouse.move(...at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
    await page.mouse.move(...at(...to));
    await page.mouse.up();
  };
  const solid = async () => (await parts())[1].children[0];
  await drag([32, -14], [30, -20]);
  assert.deepEqual(await solid(), { kind: "Shape", x: -1, y: -10, box: [62, 20] }, "a corner is dragged");
  await drag([0, -5], [1, -5]);
  assert.deepEqual(await solid(), { kind: "Shape", y: -10, box: [62, 20] }, "the shape is dragged");
  await page.keyboard.press("ArrowUp");
  assert.equal((await solid()).y, -11);
  for (let i = 0; i < 2; i++) await page.keyboard.press("Control+z");
  assert.deepEqual(await solid(), { kind: "Shape", x: -1, y: -10, box: [62, 20] }, "the arrow key and the drag are one step each");
  await field("Width").fill("60");
  await field("Middle, across").fill("0");
  await field("Height").fill("20");
  await field("Height").press("Tab");

  // A capsule has the same handles as a rectangle.
  const become = async (form) => {
    await page.getByRole("combobox", { name: "Form" }).click();
    await page.getByRole("option", { name: form }).click();
  };
  await become("Capsule");
  assert.deepEqual(await solid(), { kind: "Shape", y: -10, capsule: [60, 20] });
  await drag([30, -10], [34, -10]);
  assert.deepEqual(await solid(), { kind: "Shape", x: 2, y: -10, capsule: [64, 20] });
  await shot("editor-capsule");
  await page.keyboard.press("Control+z");
  await become("Rectangle");
  assert.deepEqual(await solid(), { kind: "Shape", y: -10, box: [60, 20] });

  // An outline gets a corner, and loses it again.
  await page.getByRole("combobox", { name: "Form" }).click();
  await page.getByRole("option", { name: "Outline" }).click();
  await drag([0, -20], [0, -26]);
  assert.deepEqual((await solid()).outline, [[-30, -20], [0, -26], [30, -20], [30, 0], [-30, 0]]);
  await shot("editor-outline");
  await drag([0, -26], [0, 10]);
  await page.getByText("The lines cross").waitFor();
  await page.keyboard.press("Delete");
  assert.deepEqual((await solid()).outline, [[-30, -20], [30, -20], [30, 0], [-30, 0]]);

  // One area around the table, and one inside the solid, where nobody can come.
  await press("Area");
  await page.getByLabel("Name of the area").fill("reach");
  await page.getByLabel("Name of the area").press("Enter");
  await press("Area");
  await page.getByLabel("Name of the area").fill("core");
  await page.getByLabel("Name of the area").press("Enter");
  for (const [name, value] of [["Middle, down", -10], ["Width", 16], ["Height", 6]]) await field(name).fill(String(value));
  await field("Height").press("Tab");
  assert.deepEqual((await parts()).slice(2).map(({ kind, name }) => [kind, name]), [["Area", "reach"], ["Area", "core"]]);
  await shot("editor-shapes");

  // He starts at the left. Walking along the table, he is noticed near it, and stopped by it.
  const notice = page.locator(".jq-walk-foot p");
  const walkInto = async (name) => {
    await press("Try it");
    const game = await settled(page.locator(".jq-walk canvas").first());
    assert.deepEqual(await page.locator(".jq-walk-lines").boundingBox(), game, "the shapes are drawn exactly over the game");
    const seen = new Set();
    for (let i = 0; i < 15; i++) {
      await holdInDialog(page, "ArrowRight", 0.1);
      seen.add(await notice.textContent());
    }
    await shot(name);
    await page.keyboard.press("Escape");
    await notice.waitFor({ state: "detached" });
    return [...seen].filter(Boolean);
  };
  assert.deepEqual(await walkInto("editor-try"), ["In the area reach"]);
  await page.locator(".jq-purpose-solid").click();
  await press("Delete shape");
  assert.ok((await walkInto("editor-try-open")).includes("In the area reach and core"), "without the solid, he walks through");

  // The sheet can't be deleted while the table shows it.
  await page.getByRole("button", { name: "table", exact: true }).first().click();
  await press("Delete sheet");
  await page.getByText("This sheet is used by the scene table.").waitFor();
  assert.deepEqual(errors, []);
}

/** A room is made from three pictures, without writing code, and played. */
async function buildsARoom() {
  const { page, errors, shot, press } = await open({ wasm: true });
  await page.goto(`${SITE}/#editor`);
  const field = (name) => page.getByRole("spinbutton", { name, exact: true });
  const saved = () => page.evaluate(() => new Promise((resolve) => {
    const opening = indexedDB.open("jacquard");
    opening.onsuccess = () => {
      const reading = opening.result.transaction("records").objectStore("records").get("editor/project");
      reading.onsuccess = () => { opening.result.close(); resolve(JSON.parse(reading.result)); };
    };
  }));
  const part = async (name) => (await saved()).scenes.room.children.find((child) => child.name === name);
  const pictures = await page.evaluate(() => {
    const draw = (width, height, boxes) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height }), context = canvas.getContext("2d");
      for (const [color, ...box] of boxes) { context.fillStyle = color; context.fillRect(...box); }
      return canvas.toDataURL("image/png").split(",")[1];
    };
    return {
      floor: draw(200, 150, [["#b98d5f", 0, 0, 200, 150], ["#d8c7a3", 0, 0, 200, 30]]),
      table: draw(48, 32, [["#5e3c22", 2, 12, 5, 20], ["#5e3c22", 41, 12, 5, 20], ["#8a5a34", 0, 0, 48, 16]]),
      hero: draw(60, 96, [0, 1, 2].flatMap((row) => [0, 1, 2].flatMap((i) => [["#c8553d", i * 20 + 5, row * 32 + 12, 10, 10], ["#f0c9a0", i * 20 + 5, row * 32 + 3, 10, 9],
        ["#2b3a55", i * 20 + 5 + i, row * 32 + 22, 3, 8], ["#35476a", i * 20 + 12 - i, row * 32 + 22, 3, 8]]))),
    };
  });
  await page.getByLabel("Pictures to import").setInputFiles(Object.entries(pictures).map(([name, data]) => ({ name: `${name}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
  await page.getByText("3 pictures were added.").waitFor();
  const list = (heading, name) => page.locator(".jq-side .jq-section").filter({ has: page.getByRole("heading", { name: heading, exact: true }) }).getByRole("button", { name, exact: true });
  await list("Sheets", "table").click();
  await press("New object");
  await list("Sheets", "hero").click();
  await press("Eight directions");
  await press("Make the animations");
  await page.getByText("All eight directions are there.").waitFor();
  await list("Animations", "hero").click();
  await press("New character");

  // The room is as large as the floor, and the camera shows all of it.
  await list("Sheets", "floor").click();
  await press("Room with this floor");
  assert.deepEqual((await part("camera")).zoom, 4);
  assert.deepEqual((await part("walls")).children[0].outline, [[-100, -75], [100, -75], [100, 75], [-100, 75]]);
  // The wall at the back starts below the picture of the wall. Its corners are dragged there together, as numbers would be.
  const canvas = page.locator(".jq-shape-canvas"), box = await settled(canvas);
  const zoom = Math.floor(Math.min((box.width - 80) / 200, (box.height - 80) / 150));
  const at = (x, y) => [box.x + box.width / 2 + x * zoom, box.y + box.height / 2 + y * zoom];
  const drag = async (from, to) => {
    await page.mouse.move(...at(...from));
    await page.mouse.down();
    await page.mouse.move(...at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
    await page.mouse.move(...at(...to));
    await page.mouse.up();
  };
  await page.locator(".jq-editor-side .jq-purpose-solid").click();
  await drag([-100, -75], [-100, -45]);
  await drag([100, -75], [100, -45]);
  assert.deepEqual((await part("walls")).children[0].outline, [[-100, -45], [100, -45], [100, 75], [-100, 75]]);

  // An object from the list on the right, and one that is dragged in from the left.
  await page.getByRole("combobox", { name: "Place an object" }).click();
  await page.getByRole("option", { name: "table" }).click();
  await page.locator(".jq-editor-side .jq-link[aria-current]").getByText("table").waitFor();
  await list("Objects", "hero").dragTo(canvas, { targetPosition: { x: box.width / 2 - 70 * zoom, y: box.height / 2 + 10 * zoom } });
  assert.deepEqual((await part("things")).children, [{ scene: "table", name: "table", x: 0, y: 0 }, { scene: "hero", name: "hero", x: -70, y: 10 }]);
  // Moving one is one step to undo. Clicking the table takes it, also while the floor is chosen.
  await page.locator(".jq-editor-side .jq-list").getByRole("button", { name: "floor", exact: true }).click();
  await drag([0, -10], [20, 0]);
  assert.deepEqual((await part("things")).children[0], { scene: "table", name: "table", x: 20, y: 10 });
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Control+d");
  assert.deepEqual((await part("things")).children.map(({ name, x, y }) => [name, x, y]), [["table", 10, 10], ["table-2", 18, 18], ["hero", -70, 10]]);
  await page.keyboard.press("Delete");
  for (let i = 0; i < 2; i++) await page.keyboard.press("Control+z");
  assert.equal((await part("things")).children.length, 2);
  // The size, and a name for scripts.
  await list("Objects", "table").click();
  await list("Rooms", "room").click();
  await page.locator(".jq-editor-side .jq-list").getByRole("button", { name: "table", exact: true }).click();
  await field("Size").fill("1.5");
  await page.locator(".jq-shape-fields").getByLabel("Name", { exact: true }).fill("desk");
  await page.keyboard.press("Enter");
  assert.deepEqual((await part("things")).children[0], { scene: "table", name: "desk", x: 10, y: 10, scale: 1.5 });

  // An area to the right of the table, which he only reaches by walking around it.
  await press("Area");
  await page.getByLabel("Name of the area").fill("goal");
  await page.keyboard.press("Enter");
  for (const [name, value] of [["Middle, across", 85], ["Middle, down", 10], ["Width", 20], ["Height", 60]]) await field(name).fill(String(value));
  await page.keyboard.press("Tab");
  await shot("editor-room");

  await press("Play");
  const game = page.locator(".jq-walk canvas").first(), notice = page.locator(".jq-walk-foot p");
  assert.deepEqual(await page.locator(".jq-walk-lines").boundingBox(), await settled(game));
  await page.getByText("Show the shapes", { exact: true }).last().click();
  const hold = (key, seconds) => holdInDialog(page, key, seconds);
  await hold("ArrowRight", 2);
  assert.equal(await notice.textContent(), "", "the table is in the way");
  await shot("editor-play");
  await hold("ArrowDown", 0.2);
  await hold("ArrowRight", 2);
  await notice.getByText("In the area goal").waitFor();
  await page.keyboard.press("Escape");
  await notice.waitFor({ state: "detached" });

  // A door, and a second room behind it that is larger than the screen.
  const [gate, meadow] = await page.evaluate(() => [[24, 32, "#50351f"], [1000, 700, "#5f8f52"]].map(([width, height, color]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height }), context = canvas.getContext("2d");
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    return canvas.toDataURL("image/png").split(",")[1];
  }));
  await page.getByLabel("Pictures to import").setInputFiles([["gate", gate], ["meadow", meadow]].map(([name, data]) => ({ name: `${name}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
  await page.getByText("2 pictures were added.").waitFor();
  await list("Sheets", "gate").click();
  await press("New door");
  await page.locator(".jq-editor-side .jq-link").getByText("Area entry").click();
  await press("Delete shape");
  await page.getByText("A door needs its area").waitFor();
  await list("Sheets", "meadow").click();
  await press("Room with this floor");
  const other = async () => (await saved()).scenes["room-2"].children;
  assert.deepEqual((await other())[0], { kind: "Camera", name: "camera", zoom: 1, follow: true, smooth: 5, limits: [-500, -350, 500, 350] });
  const choose = async (label, option) => {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  await choose("Place an object", "gate");
  await page.getByText("Someone who comes out of this door").waitFor();
  // In the first room it is in the wall at the back, above the hero. Both doors are linked by choosing the room once.
  await list("Rooms", "room").click();
  await choose("Place an object", "gate");
  await field("Across").fill("-70");
  await field("Down").fill("-45");
  await choose("Leads to", "room-2");
  assert.deepEqual((await part("things")).children.at(-1), { scene: "gate", name: "gate", x: -70, y: -45, scripts: { Door: { to: "room-2", at: "things/gate" } } });
  assert.deepEqual((await other()).at(-1).children, [{ scene: "gate", name: "gate", x: 0, y: 0, scripts: { Door: { to: "room", at: "things/gate" } } }]);
  // Other names, and it still leads there.
  await page.locator(".jq-shape-fields").getByLabel("Name", { exact: true }).fill("front");
  await page.keyboard.press("Enter");
  await list("Rooms", "room-2").click();
  await page.locator(".jq-editor-side").getByLabel("Name", { exact: true }).first().fill("garden");
  await page.keyboard.press("Enter");
  await list("Rooms", "garden").waitFor();
  assert.deepEqual((await saved()).scenes.garden.children.at(-1).children[0].scripts.Door, { to: "room", at: "things/front" });
  await press("Delete room");
  await page.getByText("A door in room leads to garden.").waitFor();
  await list("Rooms", "room").click();
  await page.locator(".jq-editor-side .jq-list").getByRole("button", { name: "front", exact: true }).click();
  await shot("editor-door");
  await press("Play");
  await settled(game);
  await page.getByText("Show the shapes", { exact: true }).last().click();
  await hold("ArrowUp", 1.3);
  await hold("ArrowRight", 1.5);
  await shot("editor-garden");
  await page.locator("wa-dialog").getByRole("heading", { name: "garden" }).waitFor();
  // The garden has no goal to walk to, and he is far from where the first room would have stopped him.
  assert.equal(await notice.textContent(), "");
  await hold("ArrowLeft", 1.5);
  await hold("ArrowUp", 0.9);
  await page.keyboard.press("Escape");
  await notice.waitFor({ state: "detached" });

  // The table can't be deleted while it is in the room, and everything is there after opening the page again.
  await list("Objects", "table").click();
  await press("Delete object");
  await page.getByText("table is in room. Delete it there first.").waitFor();
  const before = await saved();
  await page.reload();
  await list("Rooms", "room").click();
  await page.locator(".jq-editor-side .jq-list").getByRole("button", { name: "desk", exact: true }).waitFor();
  assert.deepEqual(await saved(), before);
  assert.deepEqual(errors, []);
}

/**
 * Holds keys for this many seconds of the game, not of the clock on the wall: a slow computer may not draw a single frame in a short time.
 * A game that was paused before stays paused afterwards, so that nothing goes on between two keys.
 * `find` gives the game in the page. `during` is called before the keys are let go.
 */
async function holdKeys(page, find, keys, seconds, during) {
  const game = await page.evaluateHandle(find);
  const play = (time) => game.evaluate(async ({ world, loop }, steps) => {
    for (const end = world.steps + steps; world.steps < end;) {
      const before = world.steps;
      // Many steps for each drawing: without a graphics card, one drawing takes about a tenth of a second.
      loop.stepOnce(Math.min(30, end - before));
      // In the dark between two rooms it waits for the pictures.
      if (world.steps === before) await new Promise(requestAnimationFrame);
    }
  }, Math.round(time * 60));
  const wasPaused = await game.evaluate(({ loop }) => {
    const { paused } = loop;
    loop.pause();
    return paused;
  });
  for (const key of keys) await page.keyboard.down(key);
  await play(seconds);
  const seen = await during?.();
  for (const key of keys) await page.keyboard.up(key);
  await play(0.1);
  if (!wasPaused) await game.evaluate(({ loop }) => loop.resume());
  return seen;
}

/** The same in the editor, for the game in its dialog. */
async function holdInDialog(page, key, seconds) {
  await page.waitForFunction(() => document.querySelector(".jq-walk")?.game);
  await holdKeys(page, () => document.querySelector(".jq-walk").game, [key], seconds);
}

/** The clock, and a game played by hand that is played again exactly. */
async function repeatsAGame() {
  const { page, errors } = await open({ wasm: true });
  await page.goto(`${SITE}/#room`);
  await page.waitForFunction(() => window.room);
  const steps = () => page.evaluate(() => window.room.world.steps);
  for (const [keys, ms] of [[["KeyD"], 300], [["KeyS", "KeyA"], 500], [["KeyE"], 50], [["KeyW"], 250]]) {
    const from = await steps();
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForFunction((end) => window.room.world.steps >= end, from + Math.round(ms * 0.06));
    for (const key of keys) await page.keyboard.up(key);
  }
  await page.waitForTimeout(100);
  await page.evaluate(() => { window.room.loop.pause(); window.room.world.prepare({ do: "set", node: "things/player", values: { x: -110, y: -50 } }); });
  const before = await steps();
  await page.waitForTimeout(200);
  assert.equal(await steps(), before, "stands still");
  await page.evaluate(() => window.room.loop.stepOnce());
  assert.equal(await steps(), before + 1);
  await page.evaluate(() => { window.room.loop.speed = 3; window.room.loop.resume(); });
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => window.room.world.room === "yard");
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(300);
  const { now, played } = await page.evaluate(async () => {
    window.room.loop.pause();
    const { room, player: { worldPosition: player } } = window.room.world;
    return { now: { room, player }, played: await window.room.again() };
  });
  assert.deepEqual([played.differs, played.room, played.player], [undefined, now.room, now.player]);
  assert.deepEqual([played.checked.verdict, played.checked.build, played.checked.end], ["same", "same", []], "and it knows that, with what it was made from");
  assert.ok(played.recording.entries.length > 10 && played.recording.marks.length > 1, "something was recorded");
  assert.deepEqual(errors, []);
  await page.close();
}

/** A program plays the room over MCP, from the relay to the picture. */
async function choosesKeys() {
  const { page, errors, shot } = await open({ wasm: true });
  // A gamepad that the check holds. The browser only tells of a real one.
  await page.addInitScript(() => {
    const pad = (window.pad = { down: [], axes: [0, 0, 0, 0] });
    navigator.getGamepads = () => [{ buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pad.down.includes(i), value: 0 })), axes: pad.axes }, null, null, null];
  });
  await page.goto(`${SITE}/?pad#room`);
  await page.waitForFunction(() => window.room?.world.keysOf === "player");
  const see = (what) => page.evaluate((what) => { const { world } = window.room, { menu } = world; return { menu: menu?.chosen?.text, name: menu?.chosen?.name, water: world.preferences.volume("surroundings"), effects: world.preferences.volume("effects"), x: world.player.x, asks: world.asksForKey, device: world.device }[what]; }, what);
  const steps = (count = 3) => page.evaluate(async (count) => { const { world } = window.room, end = world.steps + count; while (world.steps < end) await new Promise(requestAnimationFrame); }, count);
  const pad = async (down, axes = [0, 0, 0, 0]) => { await page.evaluate((now) => Object.assign(window.pad, now), { down, axes }); await steps(); };
  const push = async (button) => { await pad([button]); await pad([]); };
  /** Where a node is on the page, and how wide. */
  const onScreen = async (path) => {
    const box = await settled(page.locator("canvas")), { x, y, width } = await page.evaluate((path) => { const { world } = window.room, { view } = world, node = world.root.find(path), at = world.interface.find((one) => one.node === node); return { x: (at.x - view.x) * view.zoom + 400, y: (at.y - view.y) * view.zoom + 300, width: node.width * at.scale * view.zoom }; }, path), size = box.width / 800;
    return { x: box.x + x * size, y: box.y + y * size, width: width * size };
  };
  // Walks with the stick, and opens the menu by keyboard.
  const x = await see("x");
  await pad([], [1, 0, 0, 0]); await steps(20);
  await pad([]);
  assert.ok(await see("x") > x + 5, "the stick walks");
  assert.equal(await see("device"), "pad");
  await push(1);
  assert.equal(await see("menu"), "Go on");
  // The mouse chooses the line it moves to, and the gamepad goes on from there.
  const box = await settled(page.locator("canvas")), lines = await page.evaluate(() => { const { world } = window.room, { view: { x, y, zoom } } = world; return Object.fromEntries(world.interface.filter(({ node }) => node.says.startsWith("button")).map((one) => [one.node.text, [400 + (one.x - x) * zoom, 300 + (one.y - y) * zoom]])); });
  const at = (text) => [box.x + lines[text][0] * box.width / 800, box.y + lines[text][1] * box.height / 600];
  await page.mouse.move(...at("What I found")); await steps();
  assert.deepEqual([await see("menu"), await see("device")], ["What I found", "keyboard"]);
  await push(13);
  assert.equal(await see("menu"), "Options");
  await push(0);
  // A volume: the gamepad moves it a step, and a click puts it in its place.
  assert.equal(await see("name"), "surroundings");
  await push(14); await push(14);
  assert.equal(await see("water"), 0.9);
  const track = await onScreen("pause/options/effects");
  await page.mouse.click(track.x - track.width * 0.25, track.y); await steps();
  assert.equal(await see("effects"), 0.25);
  await page.keyboard.press("ArrowDown"); await steps();
  assert.equal(await see("name"), "fullscreen");
  await shot("options");
  await page.keyboard.press("KeyE");
  await page.waitForFunction(() => window.room.world.fullscreen.is && document.fullscreenElement);
  const whole = await settled(page.locator("canvas")), view = await page.evaluate(() => [innerWidth, innerHeight]);
  assert.ok(Math.abs(whole.width / whole.height - 4 / 3) < 0.02 && (Math.abs(whole.width - view[0]) < 2 || Math.abs(whole.height - view[1]) < 2), `it fills the screen: ${JSON.stringify([whole, view])}`);
  await shot("fullscreen");
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !window.room.world.fullscreen.is);
  assert.equal(await page.evaluate(() => window.room.world.root.find("pause/options/fullscreen").checked), false, "also when the browser left it by itself");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("KeyE"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("KeyE"); await steps();
  // The controls: another key for walking up, and one that is taken.
  assert.equal(await see("name"), "up ArrowUp");
  await shot("controls");
  await push(0); await push(0);
  assert.equal(await see("asks"), true);
  await page.keyboard.press("KeyI"); await steps();
  assert.deepEqual([await see("asks"), await see("menu"), await see("name")], [false, "I", "up KeyI"]);
  await push(0); await push(0);
  await page.keyboard.press("KeyE"); await steps();
  assert.match(await page.evaluate(() => window.room.world.root.find("pause/controls/ask/question").text), /^E is already for “Use, talk”/);
  await shot("taken");
  await push(1); await push(1); await push(1); await push(1);
  const y = await page.evaluate(() => window.room.world.player.y);
  await holdKeys(page, () => window.room, ["KeyI"], 0.3);
  assert.ok(await page.evaluate(() => window.room.world.player.y) < y - 5, "and walks");
  const { differs } = await page.evaluate(() => window.room.again());
  assert.equal(differs, undefined, "played again, it is the same game");
  // All of it is still there when the page opens again.
  await page.reload();
  await page.waitForFunction(() => window.room?.world.keysOf === "player");
  assert.deepEqual(await page.evaluate(() => window.room.world.preferences.chosen), { volumes: { surroundings: 0.9, effects: 0.25 }, keys: { up: ["KeyI", "KeyW", "PadUp", "StickUp"] }, own: { fastWalk: true } });
  assert.deepEqual(errors, []);
  await page.close();
}

/** Two thumbs on a touch screen: a stick in the room, and a pad with two halves in a project. */
async function playsWithThumbs() {
  const { page, errors, shot } = await open({ wasm: true, phone: true });
  const cdp = await page.context().newCDPSession(page), fingers = new Map();
  /** Puts fingers down, moves them, and lifts those without a place. */
  const touch = async (now) => {
    const isNew = Object.keys(now).some((id) => now[id] && !fingers.has(id)), isGone = Object.values(now).some((at) => !at);
    // For a lift, Edge wants to know which fingers were lifted, and otherwise all that are down.
    const gone = [...fingers].filter(([id]) => id in now && !now[id]);
    for (const [id, at] of Object.entries(now)) at ? fingers.set(id, at) : fingers.delete(id);
    await cdp.send("Input.dispatchTouchEvent", { type: isNew ? "touchStart" : isGone ? "touchEnd" : "touchMove", touchPoints: (isGone ? gone : [...fingers]).map(([id, [x, y]]) => ({ x, y, id: Number(id) })) });
  };
  const inside = (box, x, y) => [box.x + box.width * x, box.y + box.height * y], overlap = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${SITE}/#room`);
  await page.waitForFunction(() => window.room?.loaded);
  const picture = page.locator("canvas"), pads = page.locator(".game-touch"), stick = pads.locator("> div").first(), use = pads.locator("[data-does=use]");
  await page.evaluate(() => { window.touchDown = () => ["left", "right", "up", "down", "use"].filter((action) => window.room.world.keys.isDown(action)).join(" "); });
  const isDown = (wanted) => page.waitForFunction((wanted) => window.touchDown() === wanted, wanted).catch(async () => assert.equal(await page.evaluate(() => window.touchDown()), wanted));
  // A tap shows them, if they weren't there yet.
  const first = await settled(picture);
  await touch({ 1: inside(first, 0.9, 0.95) });
  await touch({ 1: undefined });
  await pads.waitFor();
  const [whole, left, right] = [await settled(picture), await settled(stick), await settled(use)];
  assert.ok(!overlap(whole, left) && !overlap(whole, right) && !overlap(left, right), JSON.stringify([whole, left, right]));
  assert.ok(Math.abs(whole.width / whole.height - 4 / 3) < 0.02, "the picture keeps its form");
  assert.ok(left.y + left.height <= 701 && left.width > 90, JSON.stringify(left));
  await shot("thumbs-room");
  // Walking, sliding to another direction, and using something with the other thumb meanwhile.
  await touch({ 1: inside(left, 0.9, 0.5) });
  await isDown("right");
  await touch({ 2: inside(right, 0.5, 0.5) });
  await isDown("right use");
  await touch({ 1: inside(left, 0.5, 1.4) });
  await isDown("down use");
  await touch({ 2: undefined });
  await isDown("down");
  await touch({ 1: undefined });
  await isDown("");
  // Leaving the page lets go, and the same finger doesn't begin again.
  await touch({ 1: inside(left, 0.9, 0.5) });
  await isDown("right");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await touch({ 1: inside(left, 0.95, 0.5) });
  await isDown("");
  await touch({ 1: undefined });
  // Someone who would rather touch the game itself has the whole screen for it.
  await page.evaluate(() => { window.room.world.touch.controls = false; });
  await pads.waitFor({ state: "hidden" });
  await page.evaluate(() => { window.room.world.touch.controls = true; });
  await pads.waitFor();
  // For the other hand, and sideways.
  await page.evaluate(() => { window.room.world.touch.swapped = true; });
  assert.ok((await settled(stick)).x > (await settled(use)).x);
  await page.evaluate(() => { window.room.world.touch.swapped = false; });
  await page.setViewportSize({ width: 740, height: 360 });
  const sideways = [await settled(picture), await settled(stick), await settled(use)];
  assert.ok(!overlap(sideways[0], sideways[1]) && !overlap(sideways[0], sideways[2]), `beside the picture: ${JSON.stringify(sideways)}`);
  assert.ok(Math.abs(sideways[0].height - 360) < 2 && sideways[1].x < 40 && sideways[2].x > 550 && !overlap(sideways[1], sideways[2]), `the picture has the whole height, with the thumbs in the corners: ${JSON.stringify(sideways)}`);
  // The bar of the browser goes with the turn or the next tap, and comes back upright.
  await touch({ 1: [370, 100] });
  await touch({ 1: undefined });
  await page.waitForFunction(() => document.fullscreenElement && window.room.world.fullscreen.is);
  await shot("thumbs-sideways");
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !window.room.world.fullscreen.is);
  await touch({ 1: [370, 100] });
  await touch({ 1: undefined });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.fullscreenElement), null, "whoever left it isn't brought back");
  // A key takes them away, and the picture is as large as before.
  await page.setViewportSize({ width: 390, height: 700 });
  await page.keyboard.press("KeyQ");
  await pads.waitFor({ state: "hidden" });
  assert.deepEqual(await settled(picture), first);

  // A stick comes to the thumb, and holds one of four ways at a time.
  await page.goto(`${SITE}/?stick=4#room`);
  await page.waitForFunction(() => window.room?.loaded);
  await page.evaluate(() => {
    window.touchDown = () => ["left", "right", "up", "down", "use"].filter((action) => window.room.world.keys.isDown(action)).join(" ");
    window.presses = [];
    window.room.world.keys.on("press", (action) => window.presses.push(action));
  });
  await touch({ 1: inside(first, 0.9, 0.95) });
  await touch({ 1: undefined });
  await pads.waitFor();
  const round = await settled(stick), from = inside(round, 0.7, 0.4), by = (x, y) => [from[0] + x, from[1] + y];
  await page.evaluate(() => { window.presses.length = 0; });
  await touch({ 1: from });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.touchDown()), "", "the stick is where the thumb lands, so nothing is meant yet");
  await touch({ 1: by(40, 3) });
  await isDown("right");
  await touch({ 1: by(32, 34) });
  await isDown("right");
  await shot("thumbs-stick");
  await touch({ 1: by(5, 45) });
  await isDown("down");
  await touch({ 1: by(5, -200) });
  await isDown("up");
  await touch({ 1: by(5, -110) });
  await isDown("down");
  await touch({ 1: undefined });
  await isDown("");
  assert.deepEqual(await page.evaluate(() => window.presses), ["right", "down", "up", "down"], "each way is a new press");

  // In a project, as game.json says.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${SITE}/#play`);
  await page.getByRole("tab", { name: "rules.ts", exact: true }).waitFor();
  const files = page.getByRole("navigation", { name: "Files" });
  await files.getByRole("button", { name: "run", exact: true }).click();
  await files.getByRole("button", { name: "catch.scene", exact: true }).click();
  const panel = page.getByRole("tabpanel", { name: "catch.scene", exact: true });
  await panel.getByRole("button", { name: "Run", exact: true }).click();
  await panel.getByText(/catch · build 1/).waitFor();
  const frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])"), jump = frame.locator(".game-touch [data-does=jump]");
  await page.setViewportSize({ width: 390, height: 700 });
  // The fingers of the test tool stop at the edge of a closed frame, unlike real ones. So here they are made inside it.
  const finger = (id, type, x, y) => frame.locator("body").evaluate((_, [id, type, x, y]) => {
    window.fingers ??= new Map();
    Object.assign(Element.prototype, { setPointerCapture(id) { window.fingers.set(id, this); }, hasPointerCapture(id) { return window.fingers.get(id) === this; } });
    const on = window.fingers.get(id) ?? document.elementFromPoint(x, y);
    on.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", button: type === "pointermove" ? -1 : 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    if (type === "pointerup") window.fingers.delete(id);
  }, [id, type, x, y]);
  await finger(1, "pointerdown", 100, 100);
  await finger(1, "pointerup", 100, 100);
  await jump.waitFor();
  const run = await settled(frame.locator(".game-touch > div").first()), button = await settled(jump), small = await settled(frame.locator("canvas"));
  assert.ok(!overlap(small, run) && !overlap(small, button) && !overlap(run, button), JSON.stringify([small, run, button]));
  assert.ok(Math.abs(small.width / small.height - 1.5) < 0.02, JSON.stringify(small));
  // Running gets the fox to the patch, where the button lights up. Places in the frame are counted from its own corner.
  const pane = await panel.locator("iframe:not([data-starting]):not([data-closing])").boundingBox(), at = (box, x, y) => { const [left, top] = inside(box, x, y); return [left - pane.x, top - pane.y]; };
  const now = () => jump.evaluate((node) => `${node.style.opacity} ${node.style.color}`), pale = "0.4 rgb(255, 255, 255)", lit = "1 rgb(255, 255, 255)";
  const becomes = async (wanted) => { for (let i = 0; i < 60 && (await now()) !== wanted; i++) await page.waitForTimeout(30); assert.equal(await now(), wanted); };
  await becomes(pale);
  await finger(1, "pointerdown", ...at(run, 0.8, 0.5));
  await becomes(lit);
  await finger(1, "pointerup", ...at(run, 0.8, 0.5));
  await finger(2, "pointerdown", ...at(button, 0.5, 0.5));
  await becomes("1 rgb(255, 209, 102)");
  await shot("thumbs-project");
  // The other thumb slides back beyond the patch, while this one still holds its button.
  await finger(1, "pointerdown", ...at(run, 0.8, 0.5));
  await finger(1, "pointermove", ...at(run, 0.2, 0.5));
  await page.waitForTimeout(900);
  await finger(2, "pointerup", ...at(button, 0.5, 0.5));
  await becomes(pale);
  await finger(1, "pointerup", ...at(run, 0.2, 0.5));
  assert.equal(await panel.getByText("stands still").count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

/** A folder of this computer and the page stay the same: an agent saves a file there, and the scene begins again with it. */
async function followsAFolder() {
  const home = await mkdtemp(join(tmpdir(), "lasse-live-")), folder = join(home, "game"), port = PORT + 4100, relay = `http://localhost:${port}`;
  await cp("apps/playground/play", folder, { recursive: true });
  const script = join(folder, "board/jump.ts"), read = async () => (await readFile(script, "utf8")).replaceAll("\r\n", "\n");
  const begin = async () => {
    const program = spawn(process.execPath, ["scripts/live.mjs", folder], { env: { ...process.env, LASSE_LIVE_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((resolve, reject) => { program.stdout.once("data", resolve); program.once("exit", () => reject(new Error("the program has stopped"))); });
    return program;
  };
  let program = await begin();
  const until = async (is, what) => { for (const end = Date.now() + 5000; !(await is());) { assert.ok(Date.now() < end, what); await new Promise((done) => setTimeout(done, 20)); } };
  try {
    const { page, errors, shot } = await open({ wasm: true, relay });
    // The address says where to begin.
    await page.goto(`${relay}/#live/board/jump.scene?most=3`);
    const frames = page.locator(".player iframe:not([data-starting]):not([data-closing])"), about = (build) => page.getByText(`build ${build}`, { exact: false }).waitFor();
    await settled(frames.contentFrame().locator("canvas"));
    await about(1);
    await shot("live");

    // An agent saves a file.
    const times = [];
    for (let build = 2; build <= 6; build++) {
      const begun = performance.now();
      await writeFile(script, (await read()).replace(/most = \d+;/, `most = ${build + 10};`));
      await about(build);
      times.push(Math.round(performance.now() - begun));
    }
    console.log(`  from saving a file to the new scene: ${times.join(", ")} ms`);
    assert.ok(Math.min(...times) < 3000, `${times}`);
    await page.getByText("board/jump.ts came in at").waitFor();
    // A mistake leaves the scene that is there, and the next version puts it right.
    const good = await read();
    await writeFile(script, good.replace("most = 16;", "most = ;"));
    await page.getByText("The scene before it is still there.", { exact: false }).waitFor();
    await writeFile(script, good.replace("most = 16;", "most = 7;"));
    await about(7);
    // A script may keep nodes in an array, which can't be sent to the page.
    const seven = await read();
    await writeFile(script, seven.replace("private left = 0;", "private left = 0;\n  private kept: unknown[] = [];").replace("this.begin();", "this.kept.push(this.node);\n    this.begin();"));
    await about(8);
    await writeFile(script, seven);
    await about(9);

    // Someone types, and it is in the folder without a Save.
    await page.getByRole("button", { name: "jump.ts", exact: true }).first().click();
    const code = page.locator(".cm-content").filter({ hasText: "most = 7" });
    await code.waitFor();
    await code.getByText("most = 7").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" // mine");
    await until(async () => (await read()).includes("most = 7; // mine"), "what was typed isn't in the folder");
    // A change from outside leaves the cursor where it was, and the keys with the code.
    await writeFile(script, (await read()).replace("import {", "// theirs\nimport {"));
    await code.getByText("// theirs").waitFor();
    await page.keyboard.type("!");
    await until(async () => (await read()).includes("most = 7; // mine!"), "the cursor moved");

    // Without the program nothing is lost.
    program.kill();
    await once(program, "exit");
    await page.getByText("Not connected.").waitFor();
    await page.keyboard.type("?");
    await writeFile(join(folder, "rules.ts"), `${await readFile(join(folder, "rules.ts"), "utf8")}// more\n`);
    program = await begin();
    await until(async () => (await read()).includes("// mine!?"), "it wasn't sent later");
    await page.getByText("rules.ts came in at").waitFor();

    // Both change it at the same time.
    await page.keyboard.type(" a");
    await writeFile(script, good);
    await page.getByRole("button", { name: "Take the folder's" }).click();
    await until(async () => !(await code.or(page.locator(".cm-content")).first().textContent()).includes("// mine"), "the folder's version isn't there");
    assert.equal(await read(), good);
    assert.deepEqual(errors.filter((error) => !/ERR_CONNECTION_REFUSED|ERR_INCOMPLETE_CHUNKED|ERR_CONNECTION_RESET/.test(error)), []);
    // Other pages of this computer stay out.
    await page.goto(`${SITE}/#live`);
    await page.getByRole("heading", { name: "No folder is open" }).waitFor();
    await page.close();
  } finally {
    program.kill();
    await rm(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** The first page, and each of its games alone on a phone. */
async function showsTheStart() {
  const { page, errors, shot } = await open({ wasm: true, phone: true });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${SITE}/#`);
  const start = page.getByRole("heading", { name: "Lasse Engine: try it out" });
  await start.waitFor();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".start, .try")].every((box) => box.scrollWidth <= box.clientWidth));
  assert.equal(await fits(), true);
  await shot("start-phone");
  for (const name of ["Catch", "Jump", "March", "Duel"]) {
    await page.getByRole("button", { name: `Play ${name}`, exact: true }).click();
    const box = await settled(page.frameLocator(".player iframe:not([data-starting]):not([data-closing])").locator("canvas"));
    assert.ok(box.width > 200 && box.x >= 0 && box.x + box.width <= 391 && box.y + box.height <= 701, `${name}: ${JSON.stringify(box)}`);
    assert.equal(await page.getByRole("status").textContent(), "", name);
    assert.equal(await fits(), true);
    if (name === "Catch") await shot("start-catch");
    await page.getByRole("button", { name: "All games" }).click();
    await start.waitFor();
  }
  // Going on before a page is there leaves nothing of it behind.
  await page.evaluate(() => { for (const name of ["try/duel.scene", "room", "", "room"]) location.hash = name; });
  await page.locator("#studio canvas").first().waitFor();
  await page.waitForTimeout(1500);
  assert.deepEqual([await page.locator("#studio canvas").count(), await page.locator(".try-bar").count()], [1, 0]);
  // Held sideways there is only the game, and the bar comes back when asked for.
  await page.goto(`${SITE}/#try/duel.scene`);
  await page.locator(".player iframe:not([data-starting])").waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  const back = page.getByRole("button", { name: "Back to the tools" });
  await back.waitFor();
  assert.equal((await settled(page.locator(".try-game"))).height, 390);
  await page.touchscreen.tap(60, 200);
  await page.waitForFunction(() => document.fullscreenElement);
  await shot("start-duel-turned");
  await back.click();
  await page.waitForFunction(() => !document.fullscreenElement);
  await clickOn(page, page.getByRole("button", { name: "All games" }));
  await start.waitFor();
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${SITE}/#try/nothing.scene`);
  await page.getByText("There is no game at nothing.scene.").waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${SITE}/#`);
  await start.waitFor();
  await shot("start");
  // The published page follows new versions: the first page loads one by itself, and a game offers it.
  if (await page.getByText(/· build \w+/).count() > 0) {
    await page.route("**/version.json", (route) => route.fulfill({ json: { build: "newer" } }));
    await page.evaluate(() => (window.old = true));
    await page.waitForFunction(() => !window.old, null, { timeout: 15_000 });
    await start.waitFor();
    await page.goto(`${SITE}/#try/board/jump.scene`);
    await page.getByRole("button", { name: "Load the new version" }).waitFor({ timeout: 15_000 });
  }
  assert.deepEqual(errors, []);
  await page.close();
}

/** A program that doesn't know the room plays it on the page, and says what it found. */
async function watchesAProgram() {
  const { page, errors, shot } = await open({ wasm: true, phone: true });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${SITE}/#`);
  await page.getByRole("button", { name: "Watch it play" }).click();
  const panel = page.locator(".watch"), press = (name) => panel.getByRole("button", { name }).click(), holder = () => page.evaluate(() => window.room.hands.holder);
  await panel.getByText(/^Goes to/).waitFor();
  assert.equal(await holder(), "program");
  const [bar, picture] = [await panel.boundingBox(), await settled(page.locator("#studio canvas"))];
  assert.ok(picture.y >= bar.y + bar.height - 1 && picture.y + picture.height <= 701, JSON.stringify([bar, picture]));
  await panel.getByRole("button", { name: "Speed 1×" }).click();
  assert.equal(await page.evaluate(() => window.room.loop.speed), 2);
  await shot("watch");
  await press("Stop");
  await panel.getByRole("status").getByText("Stopped.").waitFor();
  assert.equal(await holder(), "person");
  // The whole tour, quicker than anyone could watch it.
  await page.reload();
  await panel.getByText(/^Goes to/).waitFor();
  await page.evaluate(() => (window.room.loop.speed = 10));
  await panel.getByRole("status").getByText(/^Done/).waitFor({ timeout: 60_000 });
  const report = await panel.locator("pre").textContent();
  console.log(report.split("\n").map((line) => `  ${line}`).join("\n"));
  assert.match(report, /2 rooms/);
  assert.equal(await page.evaluate(() => window.room.reports.includes("chest opened")), true);
  assert.deepEqual([await holder(), await page.evaluate(() => window.room.loop.speed)], ["person", 1]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot("watch-done");
  await press("Close");
  assert.deepEqual([await panel.count(), errors], [0, []]);
  await page.close();
}

/** The sounds of an animation are placed with sliders, heard at their time, and saved in a file. */
async function placesSounds() {
  const folder = await mkdtemp(join(tmpdir(), "lasse-sounds-")), file = join(folder, "animations.json"), port = PORT + 4000, relay = `http://127.0.0.1:${port}`;
  await copyFile("apps/playground/swing/animations.json", file);
  const before = (await readFile(file, "utf8")).replaceAll("\r\n", "\n"), now = async () => (await readFile(file, "utf8")).replaceAll("\r\n", "\n");
  const saver = spawn(process.execPath, ["scripts/save.mjs", folder], { env: { ...process.env, LASSE_SAVE_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    await new Promise((resolve, reject) => { saver.stdout.once("data", resolve); saver.once("exit", () => reject(new Error("the program that saves has stopped"))); });
    const { page, errors, shot } = await open({ wasm: true, relay });
    await page.goto(`${SITE}/?save=${port}#sounds`);
    const row = (n) => page.getByRole("group", { name: `Sound ${n}` }), button = (name) => page.getByRole("button", { name, exact: true });
    const pick = async (within, label, option) => { await clickOn(page, within.getByRole("combobox", { name: label })); await clickOn(page, within.getByRole("option", { name: option, exact: true })); };
    await row(1).waitFor();
    // The length of the pictures on the line is their time.
    const widths = await page.locator(".jq-cue-frames > div").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width));
    assert.equal(widths.length, 6);
    assert.ok(Math.abs(widths[4] / widths[3] - 0.25 / 0.06) < 0.1, `the widths are ${widths}`);
    assert.equal(await row(1).getByRole("slider").inputValue(), "435");
    // And they end where the slider ends, so a place on it is the picture above it.
    const ends = await page.evaluate(() => [document.querySelector(".jq-cue-frames > :last-child"), document.querySelector(".jq-cue-slider")].map((one) => one.getBoundingClientRect().right));
    assert.ok(Math.abs(ends[0] - (ends[1] - 8)) < 1, `the pictures end at ${ends[0]}, the slider at ${ends[1]}`);

    // It goes to a place with the mouse, and then a millisecond at a time with the keys.
    const slider = row(1).getByRole("slider"), box = await slider.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.ok(Math.abs(Number(await slider.inputValue()) - 405) <= 2, await slider.inputValue());
    await slider.press("ArrowRight");
    const placed = Number(await slider.inputValue());

    await clickOn(page, button("Add a sound"));
    await pick(row(2), "Sound", "swish");
    await row(2).getByRole("spinbutton", { name: "Time (ms)" }).fill("123");
    await row(2).getByRole("spinbutton", { name: "Volume (%)" }).fill("50");
    await row(2).getByRole("spinbutton", { name: "Head start (ms)" }).fill("20");
    assert.equal(await row(2).getByRole("slider").inputValue(), "123");

    // Both are heard in each round. The time between them is what the sliders say.
    await page.evaluate(() => {
      window.begun = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (at = 0) {
        window.begun.push({ seconds: Number(this.buffer.duration.toFixed(1)), at: Math.max(at, this.context.currentTime) });
        return start.call(this, at);
      };
    });
    await page.waitForFunction(() => window.begun.filter(({ seconds }) => seconds === 0.5).length >= 4);
    const begun = await page.evaluate(() => window.begun), apart = begun.flatMap(({ seconds, at }, i) => (seconds === 0.2 && begun[i + 1]?.seconds === 0.5 ? [begun[i + 1].at - at] : [])).sort((a, b) => a - b);
    assert.ok(apart.length >= 3, JSON.stringify(begun));
    assert.ok(Math.abs(apart[Math.floor(apart.length / 2)] - (placed - 103) / 1000) < 0.02, `apart: ${apart}, placed at ${placed}`);
    await shot("sounds");

    // Saving changes only these cues.
    await clickOn(page, button("Save"));
    await page.getByText("Saved in animations.json.").waitFor();
    assert.equal(await now(), before.replace('{ "frame": 4, "name": "hit", "sound": "clang" }', `{ "at": ${placed / 1000}, "name": "hit", "sound": "clang" },\n        { "at": 0.123, "sound": "swish", "volume": 0.5, "shift": -0.02 }`));
    assert.equal(await button("Save").isDisabled(), true);
    await clickOn(page, row(2).getByRole("button", { name: "Remove" }));
    await clickOn(page, button("As it was saved"));
    assert.equal(await row(2).getByRole("slider").inputValue(), "123");

    // Without the program, nothing is lost and the page says what to do.
    await row(2).getByRole("slider").press("ArrowLeft");
    saver.kill();
    await once(saver, "exit");
    await clickOn(page, button("Save"));
    await page.getByText("The program that saves isn't running").waitFor();
    assert.equal(await row(2).getByRole("slider").inputValue(), "122");
    assert.deepEqual(errors.filter((error) => !error.includes("ERR_CONNECTION_REFUSED")), []);

    // On a phone, everything fits beside each other or below.
    await page.setViewportSize({ width: 375, height: 700 });
    assert.equal(await page.locator(".jq-cues").evaluate((box) => box.scrollWidth <= box.clientWidth), true);
    await shot("sounds-narrow");
    await page.close();
  } finally {
    saver.kill();
    await rm(folder, { recursive: true, force: true });
  }
}

async function playsByProgram() {
  const port = 8171, relay = `http://127.0.0.1:${port}`, passing = spawn(process.execPath, ["scripts/mcp.mjs"], { env: { ...process.env, LASSE_MCP_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    await new Promise((resolve, reject) => { passing.stdout.once("data", resolve); passing.once("exit", () => reject(new Error("the relay has stopped"))); });
    let count = 0;
    const post = (body, headers = {}) => fetch(`${relay}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    const rpc = async (method, params) => (await (await post({ jsonrpc: "2.0", id: ++count, method, params })).json()).result;
    const call = async (name, given = {}) => { const { content } = await rpc("tools/call", { name, arguments: given }); return { ...JSON.parse(content[0].text), image: content[1] }; };
    assert.equal((await post({}, { Origin: "https://example.com" })).status, 403, "other websites stay out");
    assert.match((await call("look")).setup, /no game is connected/);

    const { page, errors, shot } = await open({ wasm: true, relay });
    await page.goto(`${SITE}/?mcp=${port}#room`);
    await page.waitForFunction(() => window.room);
    while (!(await rpc("tools/list")).tools.some(({ name }) => name === "look")) await page.waitForTimeout(50);
    const { can } = await call("look", { ways: true });
    assert.deepEqual(can.filter(({ way }) => way === true).map(({ does }) => does).sort(), ["go to yard", "open", "talk"]);
    assert.equal((await call("use", { thing: can.find(({ does }) => does === "open").thing })).ok, true);
    assert.equal(await page.evaluate(() => window.room.reports.includes("chest opened")), true);
    assert.equal((await call("use", { thing: can.find(({ does }) => does === "talk").thing })).state.keys, "talk");
    // First the rest of the line, which is still appearing.
    const { happened } = await call("next");
    assert.ok(happened.some(({ happened, text }) => happened === "says" && text.length > 0), JSON.stringify(happened));
    assert.equal((await call("picture")).image.mimeType, "image/png");
    assert.equal((await call("walk", { to: [0, 0] })).why, "not now");
    for (let i = 0; i < 20 && (await call("state")).keys === "talk"; i++) {
      const { says } = await call("look");
      await call(says?.choices ? "answer" : "next", says?.choices ? { choice: 1 } : {});
    }
    // The menu, with the chest that was opened.
    await call("press", { keys: ["cancel"] });
    assert.deepEqual((await call("look")).menu.items.map(({ button, on }) => [button, on]), [["Go on", true], ["What I found", true], ["Options", true], ["Map", false]]);
    assert.equal((await call("choose", { item: "What I found" })).ok, true);
    const { menu, buttons } = await call("look");
    assert.deepEqual([menu.items.map(({ button }) => button), buttons.length], [["A shell", "Back"], 2]);
    await shot("menu");
    await call("choose", { item: "Back" });
    // A program can choose a key as well.
    await call("choose", { item: "Options" });
    await call("choose", { item: "Water 100%" });
    await call("press", { keys: ["left"] });
    assert.equal((await call("look")).menu.items[0].button, "Water 95%");
    await call("choose", { item: "Controls" });
    await call("choose", { item: "Use, talk: + (Keyboard)" });
    assert.equal((await call("look")).asksForKey, true);
    assert.equal((await call("press", { keys: ["KeyK"] })).ok, true);
    assert.deepEqual(await page.evaluate(() => window.room.world.keyMap.usedBy("KeyK")), ["use"]);
    await call("choose", { item: "Back" });
    await call("choose", { item: "Back" });
    await call("choose", { item: "Go on" });
    assert.equal((await call("state")).keys, "player");
    await shot("program");
    // All of that again, also after the page was loaded anew. Then a changed game is told from the one that was kept.
    const recording = async (what, name = "walk") => call("recording", { do: what, ...(what !== "list" && { name }) });
    assert.ok((await recording("keep")).steps > 100);
    await page.reload();
    await page.waitForFunction(() => window.room);
    while (!(await call("state")).ok) await page.waitForTimeout(50);
    const repeated = await recording("check");
    assert.deepEqual([repeated.ok, repeated.same, repeated.sameBuild, repeated.end], [true, true, "same", []], repeated.text);
    assert.equal(await page.evaluate(() => window.room.world.steps < 1000), true, "the open game isn't touched");
    await page.evaluate(() => { window.room.world.project.scenes.room.children.find(({ name }) => name === "things").children.pop(); });
    const other = await recording("check");
    assert.deepEqual([other.ok, other.same], [true, false], other.text);
    await recording("remove");
    assert.deepEqual([(await recording("list")).names, (await recording("check")).why], [[], "unknown"]);
    await call("release");
    assert.equal((await call("state")).holder, "person");
    // A second game doesn't take the place of the first one, and each gets only its own commands.
    const second = await open({ wasm: true, relay });
    await second.page.goto(`${SITE}/?mcp=${port}&game=other#room`);
    while ((await call("games")).games.filter(({ build }) => build).length < 2) await page.waitForTimeout(50);
    assert.match((await call("state")).setup, /several games are open.*"room", "other"/);
    const at = async (one) => one.evaluate(() => window.room.world.player.worldPosition), before = await at(page);
    await second.page.bringToFront();
    const walked = await call("press", { keys: ["left"], seconds: 0.3, game: "other" });
    assert.deepEqual([walked.ok, walked.game.name], [true, "other"]);
    assert.deepEqual(await at(page), before);
    await second.page.close();
    while ((await call("games")).games.length > 1) await page.waitForTimeout(50);
    assert.deepEqual(errors, []);
    await page.close();
    while (!(await call("state")).setup) await new Promise((resolve) => setTimeout(resolve, 50));
  } finally {
    passing.kill();
  }
}

/** Some browsers have no WebGL. The game goes on there, without painted effects. */
async function playsWithoutWebgl() {
  const { page, errors } = await open({ wasm: true });
  await page.addInitScript(() => {
    for (const kind of [HTMLCanvasElement, OffscreenCanvas]) {
      const { getContext } = kind.prototype;
      kind.prototype.getContext = function (name, ...rest) { return /webgl|webgpu/.test(name) ? null : getContext.call(this, name, ...rest); };
    }
    Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined });
  });
  // The page is open already, and only a new one gets this.
  await page.goto("about:blank");
  await page.goto(`${SITE}/#room`);
  await page.waitForFunction(() => window.room?.world.ready);
  assert.deepEqual(await page.evaluate(() => {
    const { world, loop, picture, canvas } = window.room, { children: [player] } = world.root.find("things/player");
    loop.advance(1);
    const before = picture(), hasCard = canvas.getContext("2d") === null;
    player.effects = ["sheen", "gone"];
    player.effect("gone").amount = 1;
    loop.advance(0.1);
    return [hasCard, before.length > 20000, picture() !== before];
  }), [false, true, true]);
  assert.deepEqual(errors, []);
  await page.context().close();
}

async function walksInARoom() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#room`);
  await page.waitForFunction(() => window.room);
  const walker = () => page.evaluate(() => {
    const { x, y, scripts, children: [body] } = window.room.world.root.find("things/player");
    return { x, y, facing: scripts[0].facing, moving: body.animation.startsWith("walk") };
  });
  /** Holds keys, and says how he was just before they were let go. */
  const hold = (keys, seconds) => holdKeys(page, () => window.room, keys, seconds, walker);
  const start = await walker();
  // Not for a fixed time: on a busy computer he would reach the table.
  await page.keyboard.down("ArrowRight");
  const right = await (await page.waitForFunction((from) => {
    const { x, y, scripts, children: [body] } = window.room.world.root.find("things/player");
    return x > from + 20 && { x, y, facing: scripts[0].facing, moving: body.animation.startsWith("walk") };
  }, start.x)).jsonValue();
  await page.keyboard.up("ArrowRight");
  await page.waitForFunction(() => !window.room.world.root.find("things/player").children[0].animation.startsWith("walk"), undefined, { timeout: 3000 }).catch(() => {}); // judged below
  assert.ok(right.x > start.x + 20 && right.y === start.y, "walks right");
  assert.deepEqual([right.facing, right.moving], ["right", true]);
  assert.equal((await walker()).moving, false, "stops when the key is let go");
  // While nothing changes, nothing is drawn. Without a graphics card, drawing takes most of the computer's time.
  const draws = (still) => page.evaluate(async (still) => {
    const { prototype } = WebGL2RenderingContext, before = prototype.drawElements, { loop, world } = window.room;
    let count = 0;
    prototype.drawElements = function (...given) { count++; return before.apply(this, given); };
    loop.pause();
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    count = 0;
    for (let i = 0; i < 10; i++) {
      if (!still) world.player.x += i % 2 ? 1 : -1;
      if (!still) loop.stepOnce();
      await new Promise(requestAnimationFrame);
    }
    prototype.drawElements = before;
    loop.resume();
    return count;
  }, still);
  assert.equal(await draws(true), 0, "a picture that stays the same isn't drawn again");
  assert.ok((await draws(false)) > 0, "a change is drawn");
  const box = await page.locator("canvas").boundingBox();
  assert.deepEqual([box.width, box.height], [800, 600]);
  await shot("room");
  // The table is in the way, and he stands still in front of it.
  const table = await hold(["KeyD"], 1.2);
  assert.ok(Math.abs(table.x - -19) < 0.1, `stops at the table, not at ${table.x}`);
  assert.equal(table.moving, false);
  // Diagonally into the wall: he slides along it.
  const slide = await hold(["KeyS", "KeyA"], 1.5);
  assert.ok(Math.abs(slide.y - 121) < 0.1 && slide.x < -100, `slides along the wall: ${slide.x}, ${slide.y}`);
  assert.equal(slide.facing, "downLeft");
  // The chest opens once, and only when he faces it.
  await page.evaluate(() => {
    const player = window.room.world.root.find("things/player");
    Object.assign(player, { x: 120, y: -40 });
    player.scripts[0].facing = "down";
  });
  await hold(["KeyE"], 0.05);
  assert.deepEqual(await page.evaluate(() => window.room.reports), []);
  await hold(["KeyW"], 0.1);
  await page.keyboard.press("KeyE");
  await hold(["KeyE"], 0.05);
  assert.deepEqual(await page.evaluate(() => window.room.reports.splice(0)), ["chest opened"]);
  await shot("room-chest");

  // The neighbour turns round and asks something. The box is over the picture, and the arrows belong to it.
  // Meanwhile only the held keys move the game on. Otherwise a slow computer would find the sentences finished already.
  await page.evaluate(() => { window.room.loop.pause(); Object.assign(window.room.world.root.find("things/player"), { x: 105, y: 80 }); });
  await hold(["KeyD"], 0.1);
  await hold(["KeyE"], 0.2);
  const talk = page.locator(".talk"), said = () => page.evaluate(() => window.room.world.talk.now);
  assert.ok((await said()).text.length > 5 && !(await said()).whole, "the letters appear one by one");
  assert.match(await talk.getByRole("status").textContent(), /^Robin: Good morning!/);
  assert.deepEqual(await talk.boundingBox(), box, "exactly over the picture");
  await shot("room-talk");
  const heights = async () => (await talk.locator("> div").first().boundingBox()).height;
  const early = await heights();
  await hold(["KeyE"], 0.1);
  assert.equal(await heights(), early, "it has its size from the start");
  await hold(["KeyE"], 1);
  const answers = talk.getByRole("option"), chosen = talk.locator("[aria-selected=true]");
  assert.deepEqual([await answers.allTextContents(), await chosen.textContent()], [["Yes, please", "No, thank you"], "Yes, please"]);
  await shot("room-answers");
  const stood = await walker();
  await hold(["ArrowDown"], 0.3);
  assert.equal(await chosen.textContent(), "No, thank you");
  assert.deepEqual(await walker(), stood, "nobody walks away");
  await hold(["ArrowUp"], 0.1);
  await hold(["Enter"], 1);
  assert.match(await talk.getByRole("status").textContent(), /kettle/);
  // On a narrow page the box gets smaller with the picture.
  await page.setViewportSize({ width: 500, height: 800 });
  const small = await page.locator("canvas").boundingBox();
  assert.ok(small.width < 520, `the picture fits: ${small.width}`);
  await page.waitForFunction((width) => Math.abs(document.querySelector(".talk").getBoundingClientRect().width - width) < 1, small.width);
  await shot("room-talk-narrow");
  await page.setViewportSize({ width: 1280, height: 800 });
  await hold(["KeyE"], 0.1);
  await talk.waitFor({ state: "hidden" });
  await page.evaluate(() => window.room.loop.resume());

  // Through the door into the yard, where the camera follows him. He still holds the key, and doesn't walk back at once.
  await page.evaluate(() => Object.assign(window.room.world.root.find("things/player"), { x: -110, y: -50 }));
  const place = () => page.evaluate(() => {
    const { room, fade, camera, player } = window.room.world;
    return { room, fade, camera: camera.center, player: player.worldPosition };
  });
  await hold(["KeyW"], 1.5);
  const outside = await place();
  assert.deepEqual([outside.room, outside.fade], ["yard", 0]);
  assert.ok(Math.abs(outside.player.x) < 1 && outside.player.y < -135, `stands at the house: ${outside.player.x}, ${outside.player.y}`);
  await shot("yard");
  // The trees move in the wind and gusts go over the grass, and only through their effects: without them, half a second later everything is the same.
  const later = (trees, grass) => page.evaluate(({ trees, grass }) => {
    const { world, loop, picture } = window.room;
    for (let i = 1; i <= 6; i++) world.root.find(`things/tree-${i}`).effects = trees;
    world.root.find("grass").effects = grass;
    for (let i = 0; i < 40; i++) loop.advance(0.1);
    const first = picture();
    loop.advance(0.5);
    return picture() !== first;
  }, { trees, grass });
  assert.deepEqual([await later([], []), await later(["breeze"], []), await later([], ["gusts"])], [false, true, true]);
  // A tree that dissolves looks different halfway, as if it weren't there at the end, and as before when it comes back.
  assert.deepEqual(await page.evaluate(() => {
    const { world, loop, picture } = window.room, tree = world.root.find("things/tree-3"), look = () => (loop.advance(0.02), picture());
    world.root.find("grass").effects = [];
    tree.effects = ["gone"];
    const before = look(), gone = tree.effect("gone");
    gone.amount = 0.5;
    const half = look();
    gone.amount = 1;
    const away = look();
    tree.visible = false;
    const hidden = look();
    tree.visible = true;
    gone.amount = 0;
    return [half !== before, half !== away, away === hidden, look() === before];
  }), [true, true, true, true]);
  // What is added like light can't be seen when it is black: a picture, one that is painted, and dots of particles.
  assert.deepEqual(await page.evaluate(() => {
    const { world, loop, picture } = window.room, tree = world.root.find("things/tree-3"), look = () => (loop.advance(0.02), picture()), results = [];
    tree.visible = false;
    const hidden = look();
    tree.visible = true;
    for (const more of [[], ["autumn"]]) {
      const seen = [];
      for (const effects of [more, [...more, "shine"]]) for (const tint of ["#ffffff", "#000000"]) {
        Object.assign(tree, { effects, tint });
        seen.push(look());
      }
      results.push([new Set(seen).size, seen.indexOf(hidden)]);
    }
    Object.assign(tree, { effects: [], tint: "#ffffff" });
    const dots = world.add("chest", world.root.find("things")), sparks = dots.find("sparks");
    dots.find("picture").visible = false;
    Object.assign(dots, { x: -60, y: -60 });
    const plain = look();
    for (const color of ["#000000", "#ffffff"]) {
      sparks.colors = [color];
      sparks.burst(5);
      results.push(look() === plain);
      loop.advance(0.1); loop.advance(2);
    }
    dots.remove();
    return results;
  }), [[4, 3], [4, 3], true, false]);
  // An effect that the game has written itself goes on, on one picture and on many, of which one is painted for all.
  assert.deepEqual(await page.evaluate(() => {
    const { world, loop, picture } = window.room, trees = [1, 2, 3, 4, 5, 6].map((i) => world.root.find(`things/tree-${i}`)), results = [];
    for (const tree of trees) tree.effects = [];
    const look = (seconds) => (loop.advance(seconds), picture());
    for (const count of [1, 10]) {
      const all = count === 1 ? [trees[2]] : Array.from({ length: count }, (_, i) => { const made = world.add("yard-tree", world.root.find("things")); made.x = -90 + i * 20; made.y = -60; return made; });
      for (const one of all) one.effects = ["sheen"];
      const plain = look(0.02), still = look(0.3) === plain;
      for (const one of all) one.effect("sheen").amount = 1;
      const seen = Array.from({ length: 8 }, () => look(0.25)); // one whole round of the stripe
      for (const one of all) one.effect("sheen").amount = 0;
      results.push([still, seen.some((one) => one !== plain), new Set(seen).size > 2, look(0.02) === plain]);
      if (count > 1) for (const one of all) one.remove();
      else trees[2].effects = [];
    }
    return results;
  }), Array(2).fill([true, true, true, true]));
  // The pictures of the room aren't kept, those of the yard are there, and the water can be heard.
  assert.deepEqual(await page.evaluate(() => {
    const { world, audio } = window.room;
    return { needed: ["floor", "grass", "cloud", "chest-open"].map((name) => world.sheetsNeeded.has(name)), context: audio.context.state,
      playing: [...audio.loops.values()].map(({ name, playing }) => [name, playing !== undefined]) };
  }), { needed: [false, true, true, true], context: "running", playing: [["water", true]] });
  const loudness = () => page.evaluate(async () => {
    const { audio } = window.room, meter = audio.context.createAnalyser(), data = new Float32Array(meter.fftSize);
    audio.master.connect(meter);
    let most = 0;
    for (let i = 0; i < 10; i++) {
      await new Promise((done) => setTimeout(done, 30));
      meter.getFloatTimeDomainData(data);
      most = Math.max(most, ...data.map(Math.abs));
    }
    return most;
  });
  /** Sound has its own clock, which a busy computer lets wait. So this listens until it is so. */
  const hears = async (isSo, what) => {
    let heard;
    for (let tries = 0; tries < 20; tries++) if (isSo((heard = await loudness()))) return;
    assert.fail(`${what}, but the loudness is ${heard}`);
  };
  await hears((loud) => loud > 0.001, "the water makes a sound");
  await page.evaluate(() => window.room.audio.setVolume("surroundings", 0));
  await hears((loud) => loud < 0.0005, "its volume can be turned down");
  await hold(["KeyS", "KeyD"], 1.5);
  await hold([], 1.5);
  const further = await place();
  assert.ok(further.player.x > 80, `walked away from the house: ${further.player.x}`);
  assert.ok(Math.hypot(further.camera.x - further.player.x, further.camera.y - further.player.y) < 1, "the camera caught up with him");
  await page.evaluate(() => Object.assign(window.room.world.player, { x: 590, y: 440 }));
  await hold([], 2);
  const corner = await place();
  assert.ok(Math.hypot(corner.camera.x - 400, corner.camera.y - 300) < 1, `stops at the corner: ${corner.camera.x}, ${corner.camera.y}`);
  await shot("yard-corner");
  // Back home. The chest there is still open, and the one in the yard was never opened.
  await page.evaluate(() => Object.assign(window.room.world.player, { x: 0, y: -100 }));
  await hold(["KeyW"], 1.2);
  assert.equal((await place()).room, "room");
  assert.deepEqual(await page.evaluate(() => ({ reports: window.room.reports, open: window.room.world.root.find("things/chest").scripts[0].open, memory: [...window.room.world.memory.keys()] })),
    { reports: ["in the yard", "in the room"], open: true, memory: ["room/things/chest", "said/robin"] });
  assert.deepEqual(errors, []);
  await page.close();
}

/** A game as a project: its code and a running scene side by side, and what happens when something is wrong. */
async function changesAGame() {
  const { page, errors, shot } = await open({ wasm: true });
  // In a page that the browser isn't drawing, decoding a picture never ends. A scene has to start there all the same.
  await page.addInitScript(() => { HTMLImageElement.prototype.decode = () => new Promise(() => {}); });
  await page.goto(`${SITE}/#play`);
  const tab = (name) => page.getByRole("tab", { name, exact: true }), panel = (name) => page.getByRole("tabpanel", { name, exact: true });
  const code = (name) => panel(name).locator(".cm-content"), scene = panel("field.scene");
  const output = scene.getByRole("log"), wrong = scene.getByRole("alert"), picture = scene.frameLocator("iframe:not([data-starting]):not([data-closing])").locator("canvas");
  const write = async (name, text) => {
    await code(name).click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(text);
  };
  const active = () => scene.locator(".player").evaluate((node) => node.hasAttribute("data-active"));
  /** The scene tells the page by a message that it lost the keys, and on a slow computer that takes a moment. */
  const quiet = async (what = "the scene let the keys go") => {
    for (let i = 0; i < 60 && (await active()); i++) await page.waitForTimeout(50);
    assert.equal(await active(), false, what);
  };
  /** Taps the bear, which is at 120, 0 from the middle of 640 by 400. */
  const tap = async () => {
    const box = await settled(picture);
    await picture.click({ position: { x: ((320 + 120) / 640) * box.width, y: box.height / 2 } });
  };
  const rules = (body) => `export function damageOf(strength: number, armor: number): number {\n  ${body}\n}\n`;

  // Run opens the scene beside the code, and gives it the keys.
  await code("rules.ts").click();
  await page.keyboard.press("Control+Enter");
  await scene.getByText("field · build 1").waitFor();
  assert.equal(await panel("rules.ts").isVisible(), true);
  await page.waitForFunction(() => document.querySelector(".player").hasAttribute("data-active"));
  await tap();
  await output.getByText("The bear has 15 health left.").waitFor();
  await shot("play");

  // Nothing changes while someone types, but the scene says that it is older than the code.
  const size = await settled(picture);
  await write("rules.ts", rules("return strength * 2;"));
  await quiet("the code has the keys");
  await scene.getByText("rules.ts has changed since this run").waitFor();
  assert.deepEqual(await settled(picture), size, "the scene stays where it is");
  await tap();
  await output.getByText("The bear has 10 health left.").waitFor();
  await code("rules.ts").click();
  await page.keyboard.press("Control+Enter");
  await scene.getByText("field · build 2").waitFor();
  assert.equal(await scene.getByText("has changed since").count(), 0);
  await tap();
  await output.getByText("The bear has 6 health left.").waitFor();
  assert.equal(await output.getByText("10 health").count(), 0, "the output of the run before is gone");
  await tap();
  await output.getByText("finished: the fox has won").waitFor();

  // Escape gives the keys back to where they were.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.classList.contains("cm-content"));
  await quiet();

  // Code that can't be read: the scene before it goes on, and both sides name the line.
  await write("rules.ts", rules("return strength - ;"));
  await page.keyboard.press("Control+Enter");
  await wrong.getByText("rules.ts, line 2").waitFor();
  await panel("rules.ts").getByRole("alert").getByText(/^Line 2:/).waitFor();
  await wrong.getByText("The scene before it is still there.").waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".player iframe").length === 1);
  await scene.getByText("field · build 2").waitFor();

  // A mistake while it plays: it stands still, and a click leads to the line.
  await write("rules.ts", rules("return (armor as any).a.b;"));
  await page.keyboard.press("Control+Enter");
  await scene.getByText("field · build 3").waitFor();
  await tap();
  await wrong.getByText(/Cannot read properties.*The scene stands still/).waitFor();
  await shot("play-mistake");
  await wrong.getByRole("button", { name: "rules.ts, line 2" }).click();
  await page.waitForFunction(() => document.activeElement.classList.contains("cm-content"));

  // An endless loop is stopped, and the page can still be used.
  await write("rules.ts", rules("while (true) armor++;"));
  await page.keyboard.press("Control+Enter");
  await scene.getByText("field · build 4").waitFor();
  await tap();
  await wrong.getByText("rules.ts, line 2").waitFor();
  await wrong.getByText("This loop didn't end").waitFor();
  // The same while the files are loaded: the scene before it stays.
  await write("rules.ts", `while (true) {}\n${rules("return 1;")}`);
  await page.keyboard.press("Control+Enter");
  await wrong.getByText("rules.ts, line 1").waitFor();
  await scene.getByText("field · build 4").waitFor();

  // The file as it was at first.
  await panel("rules.ts").getByRole("button", { name: "Start again" }).click();
  await code("rules.ts").getByText("return strength - armor;").waitFor();

  // Any scene runs alone from its own file, with the same code. It opens beside the code, where the keys were last.
  // The list shows the real names, in folders that open.
  const files = page.getByRole("navigation", { name: "Files" });
  assert.deepEqual((await files.getByRole("listitem").filter({ visible: true }).allInnerTexts()).map((text) => text.trim()), ["animals", "board", "run", "duel.scene", "duel.ts", "field.scene", "fight.ts", "game.json", "notes.jnote", "rules.ts"]);
  await files.getByRole("button", { name: "animals" }).click();
  await files.getByRole("button", { name: "bear.scene" }).click();
  const bear = panel("bear.scene");
  await bear.getByRole("button", { name: "Run", exact: true }).click();
  await bear.getByText(/animals\/bear · build \d/).waitFor();
  assert.deepEqual([await scene.isVisible(), await bear.isVisible(), await panel("rules.ts").isVisible()], [true, true, false]);
  const box = await settled(bear.frameLocator("iframe").locator("canvas"));
  await bear.frameLocator("iframe").locator("canvas").click({ position: { x: box.width / 2, y: box.height / 2 } });
  await bear.getByRole("log").getByText("The bear has 15 health left.").waitFor();
  await quiet("only one scene has the keys");
  // Its file can be changed here.
  await bear.getByRole("button", { name: "File" }).click();
  await write("bear.scene", '{ "children": [], "scripts": { "Enemi": {} } }');
  await page.keyboard.press("Control+Enter");
  await bear.getByRole("alert").getByText(/there is no script "Enemi"/).waitFor();
  await bear.getByRole("alert").getByRole("button", { name: "animals/bear.scene" }).waitFor();

  // Standing still, and one step at a time.
  await bear.getByRole("button", { name: "Pause" }).click();
  await bear.getByRole("button", { name: "Go on" }).waitFor();
  await bear.getByRole("button", { name: "One step" }).click();

  // After a reload, the places of the files and the changes are there.
  await page.reload();
  await panel("bear.scene").waitFor();
  await scene.waitFor();
  await scene.getByRole("button", { name: "Run", exact: true }).click();
  await wrong.getByText(/there is no script "Enemi"/).waitFor();
  await tab("bear.scene").click();
  await bear.getByRole("button", { name: "File" }).click();
  await page.evaluate(() => window.play.files.reset("animals/bear.scene"));
  await bear.locator(".cm-content").getByText('"Enemy"').waitFor();

  // On a narrow screen one thing is shown at a time, and Run brings the scene to the front.
  await page.setViewportSize({ width: 375, height: 700 });
  const list = page.getByRole("combobox", { name: "Open files" });
  await list.selectOption({ label: "rules.ts" });
  await panel("rules.ts").getByRole("button", { name: "Run", exact: true }).click();
  await scene.getByText(/field · build/).waitFor();
  assert.equal(await panel("rules.ts").isVisible(), false);
  await shot("play-narrow");
  await page.evaluate(() => window.play.forget());
  assert.deepEqual(errors, []);
  await page.close();
}

/** Scenes below the programs of a notebook, and controls that change them and the code. */
async function triesScenesInANotebook() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  await page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: "notes.jnote" }).click();
  const notes = page.getByRole("tabpanel", { name: "notes.jnote", exact: true }), cell = (n) => notes.locator(".nb-cell").nth(n), code = (n) => cell(n).locator(".cm-content");
  const scene = (n, i = 0) => cell(n).locator(".nb-scene").nth(i), picture = (n, i = 0) => scene(n, i).frameLocator("iframe:not([data-starting]):not([data-closing])").locator("canvas");
  /** Taps the bear in the middle. */
  const tap = async (n, i = 0) => {
    const box = await settled(picture(n, i));
    await picture(n, i).click({ position: { x: box.width / 2, y: box.height / 2 } });
  };
  const slide = async (n, name, value) => cell(n).getByRole("slider", { name, exact: true }).first().fill(String(value));

  await code(0).waitFor();
  assert.equal(await notes.getByText("This file has mistakes").count(), 0);
  await code(0).click();
  await page.keyboard.press("Control+Enter");
  await scene(0).getByText(/animals\/bear · build 1/).waitFor();
  await page.waitForFunction(() => document.querySelector(".nb-scene .player").hasAttribute("data-active"));
  // The picture and its controls are seen together.
  await page.setViewportSize({ width: 1400, height: 800 });
  const [seen, last] = [await settled(picture(0)), await settled(cell(0).getByRole("slider", { name: "armor", exact: true }))];
  assert.ok(last.y + last.height - seen.y < 560, `from the picture to the last slider: ${last.y + last.height - seen.y}`);
  // A slider changes the running scene and the code, and the scene isn't started again.
  await tap(0);
  await scene(0).getByText("The bear has 15 health left.").waitFor();
  await slide(0, "armor", 5);
  await code(0).getByText("armor: slider(5, 0, 6)").waitFor();
  assert.equal(await cell(0).getByText("Something has changed since this ran").isVisible(), false);
  await tap(0);
  await scene(0).getByText("The bear has 13 health left.").waitFor();
  await shot("notebook-scene");
  // The number field does the same, and Ctrl+Z in the code takes it back.
  await cell(0).getByRole("spinbutton", { name: "health, as a number" }).fill("30");
  await page.keyboard.press("Enter");
  await code(0).getByText("health: slider(30, 1, 40)").waitFor();

  // A wrong name has its line, and the scene from before stays.
  await code(0).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText('// Armor\nscene("animals/bear", { armour: 3 });');
  await page.keyboard.press("Control+Enter");
  await cell(0).locator(".nb-problem").getByText(/Line 2:.*there is no "armour"/).waitFor();
  assert.equal(await cell(0).getByText("armour").count(), 2, "once in the code, and once below it");
  await page.waitForFunction(() => document.querySelectorAll(".nb-scene iframe").length === 1);
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText('scene("animals/wolf");');
  await page.keyboard.press("Control+Enter");
  await cell(0).locator(".nb-problem").getByText(/Line 1:.*There's no scene "animals\/wolf"\. There is "field", "animals\/bear"/).waitFor();

  // Several next to each other, each with its own control. One line makes them all, so the code stays.
  const before = await code(1).innerText();
  await cell(1).getByRole("button", { name: "Run", exact: true }).click();
  for (const i of [0, 1, 2]) await scene(1, i).getByText(/build 1/).waitFor();
  const boxes = await Promise.all([0, 1, 2].map((i) => scene(1, i).boundingBox()));
  assert.ok(boxes[0].x < boxes[1].x && boxes[1].x < boxes[2].x && boxes[0].y === boxes[2].y, "side by side");
  await slide(1, "health", 7);
  await tap(1, 0);
  await scene(1, 0).getByText("The bear has 0 health left.").waitFor();
  await tap(1, 2);
  await scene(1, 2).getByText("The bear has 19 health left.").waitFor();
  assert.equal(await cell(1).locator(".player[data-active]").count(), 1, "one scene has the keys");
  assert.equal(await code(1).innerText(), before);
  await shot("notebook-scenes");

  // In a small scene, nothing is cut off.
  const fits = () => cell(1).locator(".nb-scene").evaluateAll((all) => all.every((one) => [...one.querySelectorAll(".nb-control *")].every((part) => part.getBoundingClientRect().right <= one.getBoundingClientRect().right)));
  assert.equal(await fits(), true, "controls fit");

  // The test is for the same file that the scenes use, as it is now.
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("It does everything it should:").waitFor();
  await page.evaluate(() => window.play.files.write("rules.ts", "export function damageOf(strength: number, armor: number): number {\n  return strength;\n}\n"));
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("This isn't true: damageOf(7, 2) === 5.").waitFor();
  await scene(1, 0).getByText("rules.ts has changed since this run").waitFor();

  // A tested file can import others. A mistake in one of them has its file and line.
  const write = (path, text) => page.evaluate(([path, text]) => window.play.files.write(path, text), [path, text]);
  await page.evaluate(() => window.play.files.open("fight.ts"));
  // One of them is only there for its types, so it doesn't run.
  const duel = await page.evaluate(() => (window.play.files.unlock("duel.ts"), window.play.files.open("duel.ts")));
  await write("duel.ts", 'export type Armor = number;\nthrow new Error("this must not run");\n');
  await write("rules.ts", 'import { least } from "./fight";\nimport type { Armor } from "./duel";\nexport function damageOf(strength: number, armor: Armor): number {\n  return Math.max(least, strength - armor);\n}\n');
  const fight = await page.evaluate(() => window.play.files.textOf("fight.ts"));
  await write("fight.ts", "export const least = 0;\n");
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("It does everything it should:").waitFor();
  await write("fight.ts", "export const least = 0;\nconst = 1;\n");
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("fight.ts, line 2:").waitFor();
  await write("fight.ts", fight);
  await write("duel.ts", duel);

  // A link to a file opens it next to the notebook, at the function.
  await notes.getByRole("link", { name: "rules.ts" }).or(notes.getByRole("button", { name: "rules.ts" })).first().click();
  const rules = page.getByRole("tabpanel", { name: "rules.ts", exact: true });
  await rules.waitFor();
  assert.deepEqual([await rules.isVisible(), await notes.isVisible()], [true, true]);
  assert.match(await rules.locator(".cm-activeLine").first().innerText(), /damageOf/);

  await page.evaluate(() => window.play.workspace.show("scripts", "Enemy.hit"));
  const shown = page.getByRole("tabpanel", { name: "fight.ts", exact: true });
  await shown.locator(".cm-activeLine").getByText("private hit").waitFor();
  await page.evaluate(() => window.play.workspace.show("notes"));

  // The whole project starts again, after a question.
  const again = page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: "Start the project again" });
  await again.click();
  const question = page.locator("wa-dialog");
  await question.getByRole("button", { name: "Start again" }).waitFor();
  assert.match(await question.textContent(), /the first version of rules\.ts\. Your changes to it are lost/);
  assert.ok(await question.evaluate((node) => node.closest(".wa-dark") !== null && /^#[0-3]/.test(getComputedStyle(node).getPropertyValue("--wa-color-surface-raised").trim())), "a dark question");
  await shot("start-again");
  await question.getByRole("button", { name: "Cancel" }).click();
  await question.waitFor({ state: "detached" });
  assert.match(await rules.locator(".cm-content").innerText(), /least/);
  await again.click();
  await question.getByRole("button", { name: "Start again" }).click();
  await rules.locator(".cm-content").getByText("return strength - armor").waitFor();

  // The other controls, with two settings that the bear doesn't have yet. A tap prints them.
  await page.evaluate(async () => window.play.files.write("fight.ts", (await window.play.files.open("fight.ts")).replace("  armor = 0;", '  armor = 0;\n  loud = true;\n  tint = "#000000";').replace("console.log(`", "console.log(`${this.loud} ${this.tint} `); console.log(`")));
  await code(0).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText('scene("animals/bear", { health: choice(20, 9), loud: toggle(true), tint: color("#ff0000") });');
  await page.keyboard.press("Control+Enter");
  await scene(0).getByText(/build 2/).waitFor();
  await cell(0).getByRole("combobox", { name: "health" }).selectOption("9");
  await cell(0).getByRole("checkbox", { name: "loud" }).uncheck();
  await cell(0).getByLabel("tint").fill("#00ff00");
  await code(0).getByText('choice(9, 20), loud: toggle(false), tint: color("#00ff00")').waitFor();
  await tap(0);
  await scene(0).getByText("false #00ff00").waitFor();

  await page.setViewportSize({ width: 375, height: 700 });
  assert.equal(await notes.evaluate((node) => node.scrollWidth <= node.clientWidth), true, "nothing scrolls sideways");
  // The page needs a moment to arrange itself anew.
  for (let i = 0; i < 20 && !(await fits()); i++) await page.waitForTimeout(50);
  assert.equal(await fits(), true, "controls fit on a phone");
  await shot("notebook-scene-narrow");
  assert.deepEqual(errors, []);
  await page.close();
}

/** Splits: each has its own tabs, which can be moved by dragging or with a menu, and a scene goes on meanwhile. */
async function movesTabs() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.setViewportSize({ width: 1500, height: 800 });
  await page.goto(`${SITE}/#play`);
  const rows = page.getByRole("tablist"), tab = (name) => page.getByRole("tab", { name, exact: true }), panel = (name) => page.getByRole("tabpanel", { name, exact: true });
  /** The tabs of each split, with * for the one in front. */
  const splits = () => rows.evaluateAll((all) => all.map((row) => [...row.querySelectorAll("[role=tab]")].map((one) => one.textContent + (one.ariaSelected === "true" ? "*" : "")).join(" ")));
  const choose = async (name, entry) => {
    await tab(name).click({ button: "right" });
    await page.getByRole("menuitem", { name: entry }).click();
  };
  await tab("field.scene").waitFor();
  assert.deepEqual(await splits(), ["rules.ts* field.scene"]);
  await panel("rules.ts").getByRole("button", { name: "Run", exact: true }).click();
  const field = panel("field.scene");
  await field.getByText("field · build 1").waitFor();
  assert.deepEqual(await splits(), ["rules.ts*", "field.scene*"]);
  // Each tab is above what it shows.
  const above = async (name) => {
    const [a, b] = [await settled(tab(name)), await settled(panel(name))];
    assert.ok(a.x >= b.x - 1 && a.x + a.width <= b.x + b.width + 1, `${name} is above what it shows`);
  };
  await above("rules.ts");
  await above("field.scene");

  // The scene is hit once. It still knows that wherever it goes, so it was never started again.
  const picture = field.frameLocator("iframe").locator("canvas");
  const tap = async () => {
    const box = await settled(picture);
    await picture.click({ position: { x: (440 / 640) * box.width, y: box.height / 2 } });
  };
  await tap();
  await field.getByText("The bear has 15 health left.").waitFor();

  // Dragged to the row of the code, and then to the left edge.
  const onto = async (name, to, x, y) => {
    const [from, box] = [await settled(tab(name)), await settled(to)];
    await page.mouse.move(from.x + 15, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 14, { steps: 4 });
    await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 8 });
    // A scene lets the mouse through from the next picture on. A real mouse takes longer than that, and repeats its place all the time.
    await page.waitForTimeout(200);
    for (const more of [2, 4]) await page.mouse.move(box.x + x * box.width + more, box.y + y * box.height);
    await page.waitForTimeout(100);
    await shot(`split-drag-${name}`);
    await page.mouse.up();
  };
  await onto("field.scene", rows.first(), 0.9, 0.5);
  assert.deepEqual(await splits(), ["rules.ts field.scene*"]);
  await onto("field.scene", field, 0.05, 0.5);
  assert.deepEqual(await splits(), ["field.scene*", "rules.ts*"]);
  await above("field.scene");
  await onto("field.scene", tab("rules.ts"), 0.1, 0.5);
  assert.deepEqual(await splits(), ["field.scene* rules.ts"]);

  // The same with the keyboard, and a third split.
  await tab("field.scene").focus();
  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu", { name: "field.scene" });
  await menu.waitFor();
  assert.equal(await menu.getByRole("menuitem", { name: "Move left" }).isEnabled(), true);
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
  assert.equal(await tab("field.scene").evaluate((node) => node === document.activeElement), true);
  // With the arrow keys in the menu, and the keyboard stays with the tab.
  await page.keyboard.press("Shift+F10");
  await menu.waitFor();
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Move right");
  await page.keyboard.press("Enter");
  assert.equal(await tab("field.scene").evaluate((node) => node === document.activeElement), true);
  assert.deepEqual(await splits(), ["rules.ts*", "field.scene*"]);
  await tab("rules.ts").click();
  await page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: "notes.jnote" }).click();
  assert.deepEqual(await splits(), ["rules.ts notes.jnote*", "field.scene*"]);
  await choose("notes.jnote", "New split");
  assert.deepEqual(await splits(), ["rules.ts*", "notes.jnote*", "field.scene*"]);
  for (const name of ["rules.ts", "notes.jnote", "field.scene"]) await above(name);
  await tap();
  await field.getByText("The bear has 10 health left.").waitFor();
  await shot("splits");

  // The bar between two of them, with the arrow keys.
  const width = (await settled(panel("field.scene"))).width;
  await page.getByRole("separator", { name: "Resize the splits" }).last().press("ArrowLeft");
  assert.ok((await settled(panel("field.scene"))).width > width + 20);

  // With less room, the last ones share a place. With more, they are back.
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.waitForFunction(() => document.querySelectorAll("[role=tablist]").length === 2);
  assert.deepEqual((await splits())[0], "rules.ts*");
  await page.setViewportSize({ width: 1500, height: 800 });
  await page.waitForFunction(() => document.querySelectorAll("[role=tablist]").length === 3);
  await page.reload();
  await panel("field.scene").waitFor();
  assert.deepEqual(await splits(), ["rules.ts*", "notes.jnote*", "field.scene*"]);
  await page.getByRole("button", { name: "Close notes.jnote" }).click();
  assert.deepEqual(await splits(), ["rules.ts*", "field.scene*"]);
  assert.deepEqual(errors, []);
  await page.close();
}

/** Text, bars and buttons in a scene, with a mouse and with only the keyboard. */
async function usesButtonsInAGame() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  await page.getByRole("tab", { name: "rules.ts", exact: true }).waitFor();
  await page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: "duel.scene" }).click();
  const panel = page.getByRole("tabpanel", { name: "duel.scene", exact: true });
  await panel.getByRole("button", { name: "Run", exact: true }).click();
  await panel.getByText(/duel · build 1/).waitFor();
  const frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])"), picture = frame.locator("canvas"), box = await settled(picture);
  const attack = frame.getByRole("button", { name: "Attack" }), again = frame.getByRole("button", { name: "Again" });
  /** A place in the scene, on the picture. */
  const at = (x, y) => ({ x: box.width / 2 + (x / 640) * box.width, y: box.height / 2 + (y / 640) * box.width });
  await shot("duel-start");
  await picture.hover({ position: at(-80, 130) });
  assert.equal(await picture.evaluate((node) => node.style.cursor), "pointer");
  await picture.hover({ position: at(0, 0) });
  assert.equal(await picture.evaluate((node) => node.style.cursor), "");
  const before = await picture.screenshot();
  await picture.click({ position: at(-80, 130) });
  await page.waitForTimeout(600);
  assert.ok(!before.equals(await picture.screenshot()), "the picture shows the hit");
  await shot("duel-hit");
  // The real button is exactly over the drawn one.
  const [real, wanted] = [await settled(attack), at(-80, 130)];
  assert.ok(Math.abs(real.x + real.width / 2 - box.x - wanted.x) < 2 && Math.abs(real.y + real.height / 2 - box.y - wanted.y) < 2);
  const size = await settled(picture);
  // Three more hits with the keyboard end the fight.
  await attack.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press(i === 1 ? "Space" : "Enter");
  await panel.getByText("finished: fox").waitFor();
  assert.deepEqual(await settled(picture), size, "the picture keeps its size when something is printed");
  assert.equal(await attack.getAttribute("aria-disabled"), "true");
  await page.keyboard.press("Tab");
  assert.equal(await again.evaluate((node) => node === document.activeElement), true);
  await shot("duel-over");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.deepEqual([await attack.getAttribute("aria-disabled"), await again.getAttribute("aria-disabled")], ["false", "true"]);
  assert.deepEqual(errors, []);
  await page.close();
}

/** With "Keep my place", a run with new code goes on from the same moment, also from a mistake. */
async function keepsAPlace() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const code = page.getByRole("tabpanel", { name: "rules.ts", exact: true }).locator(".cm-content"), scene = page.getByRole("tabpanel", { name: "field.scene", exact: true });
  const output = scene.getByRole("log"), picture = scene.frameLocator("iframe:not([data-starting]):not([data-closing])").locator("canvas"), stay = scene.getByRole("button", { name: "Keep my place" });
  const isOn = () => stay.evaluate((one) => (one.getRootNode().host ?? one).getAttribute("aria-pressed"));
  const run = async (build, body) => {
    await code.click();
    if (body) {
      await page.keyboard.press("Control+A");
      await page.keyboard.insertText(`export function damageOf(strength: number, armor: number): number {\n  ${body}\n}\n`);
    }
    await page.keyboard.press("Control+Enter");
    await scene.getByText(`field · build ${build}`).waitFor();
  };
  const tap = async () => {
    const box = await settled(picture);
    await picture.click({ position: { x: ((320 + 120) / 640) * box.width, y: box.height / 2 } });
  };
  await run(1);
  assert.equal(await isOn(), "false", "off at first");
  await tap();
  await output.getByText("The bear has 15 health left.").waitFor();
  await stay.click();
  assert.equal(await isOn(), "true");
  // The same tap counts with the new rule too: 20 - 8, and then 8 less.
  await run(2, "return 8;");
  await tap();
  await output.getByText("The bear has 4 health left.").waitFor();
  assert.equal(await output.getByText("15 health").count(), 1, "what was said before is still there, and only once");
  await shot("place-kept");
  // After a mistake, the corrected code goes on right there.
  await run(3, "throw new Error('oh no');");
  await output.getByText("begins anew").waitFor(); // it can't come as far with this rule
  await tap();
  await scene.getByRole("alert").getByText("oh no").waitFor();
  await run(4, "return 6;");
  await tap();
  await output.getByText("The bear has 8 health left.").waitFor();
  assert.equal(await scene.getByRole("alert").count(), 0, "the mistake is gone");
  // Without it, everything begins from the start.
  await stay.click();
  await run(5, "return 6 + 0;");
  await tap();
  await output.getByText("The bear has 14 health left.").waitFor();
  assert.deepEqual(errors.filter((error) => !error.includes("oh no")), []);
  await page.close();
}

/** The depth of a room is placed by hand, over the running scene. */
async function placesDepth() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  await page.getByRole("tab", { name: "rules.ts", exact: true }).waitFor();
  const files = page.getByRole("navigation", { name: "Files" });
  await files.getByRole("button", { name: "board" }).click();
  await files.getByRole("button", { name: "hall.scene" }).click();
  const panel = page.getByRole("tabpanel", { name: "hall.scene", exact: true }), frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])");
  await panel.getByRole("button", { name: "Run", exact: true }).click();
  await panel.getByText(/hall · build 1/).waitFor();
  await panel.getByRole("button", { name: "Nodes", exact: true }).click();
  await panel.getByRole("treeitem", { name: "ground Ground" }).click();
  const corner = (n) => frame.getByRole("button", { name: new RegExp(`^Corner ${n},`) }), size = frame.getByRole("spinbutton", { name: "Size here" }), undo = frame.getByRole("button", { name: "Undo" });
  await corner(4).waitFor();
  assert.deepEqual([await undo.isDisabled(), await corner(4).getAttribute("aria-label")], [true, "Corner 4, size 1.082"]);
  await shot("depth");
  // On a low or narrow screen too, nothing lies over a corner.
  for (const [width, height] of [[1280, 800], [1100, 420], [400, 800]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    for (const n of [1, 2, 3, 4]) await corner(n).click({ trial: true });
  }
  await shot("depth-narrow");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(300);
  const at = async (one) => { const { x, y, width, height } = await one.boundingBox(); return [x + width / 2, y + height / 2]; };
  // A corner goes with the mouse, and the game hears nothing of it.
  const [x, y] = await at(corner(1));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 4 });
  await page.mouse.up();
  const [nowX, nowY] = await at(corner(1));
  assert.ok(Math.abs(nowX - x - 40) < 8 && Math.abs(nowY - y - 20) < 3, `it went from ${x}, ${y} to ${nowX}, ${nowY}`);
  await size.fill("0.5");
  assert.equal(await corner(1).getAttribute("aria-label"), "Corner 1, size 0.5");
  await size.fill("0");
  assert.equal(await corner(1).getAttribute("aria-label"), "Corner 1, size 0.5", "nothing impossible");
  await corner(1).focus();
  await page.keyboard.press("+");
  assert.equal(await corner(1).getAttribute("aria-label"), "Corner 1, size 0.51");
  await page.keyboard.press("Shift+ArrowDown");
  await shot("depth-changed");
  // The text is what a file needs.
  await frame.getByRole("button", { name: "Copy for the file" }).click();
  await frame.getByRole("button", { name: "Copied" }).waitFor();
  for (let i = 0; i < 4; i++) await undo.click();
  assert.deepEqual([await undo.isDisabled(), await corner(1).getAttribute("aria-label")], [true, "Corner 1, size 0.286"]);
  // Choosing something else takes them away.
  await panel.getByRole("treeitem", { name: "board Grid" }).click();
  await corner(1).waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  await page.close();
}

/** The nodes of a running scene: in its own view, in a tab and in a notebook. */
async function looksAtNodes() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const files = page.getByRole("navigation", { name: "Files" }), file = (name) => files.getByRole("button", { name, exact: true });
  await page.getByRole("tab", { name: "rules.ts", exact: true }).waitFor();
  await page.locator('li[data-path="duel.scene"] > .ws-row').click();
  const panel = page.getByRole("tabpanel", { name: "duel.scene", exact: true }), nodes = panel.getByRole("button", { name: "Nodes", exact: true }), run = panel.getByRole("button", { name: "Run", exact: true });
  const tree = panel.getByRole("tree"), item = (name) => tree.getByRole("treeitem", { name }), value = (name) => panel.getByRole("group", { name: /^Values of/ }).getByLabel(name, { exact: true });
  await run.click();
  await panel.getByText(/duel · build 1/).waitFor();
  const frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])"), picture = frame.locator("canvas");
  assert.deepEqual([await tree.isVisible(), await frame.locator("svg").count()], [false, 0], "folded at first, and nothing is added to the scene");
  await nodes.click();
  await item("fox Sprite").waitFor();
  assert.equal(await tree.getByRole("treeitem").count(), 9);
  // Choosing one marks it in the picture, and its values can be changed.
  await item("bear Sprite").click();
  await value("x").waitFor();
  assert.equal(await value("x").inputValue(), "130");
  const mark = () => frame.locator("svg path").last().getAttribute("d");
  for (let i = 0; i < 20 && !(await mark()); i++) await page.waitForTimeout(100); // it is drawn with the next picture
  const marked = await mark();
  assert.ok(marked.length > 40);
  await shot("nodes-tab");
  await value("x").fill("60");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  assert.notEqual(await mark(), marked, "the mark moves along");
  await value("alpha").fill("3");
  await page.keyboard.press("Tab");
  await panel.getByText(/from 0 to 1/).waitFor();
  assert.equal(await value("alpha").inputValue(), "1", "what was refused isn't kept");
  // The keyboard.
  await item("bear Sprite").focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await item("fox Sprite").getAttribute("aria-selected"), "true");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await tree.getByRole("treeitem").count(), 1);
  await page.keyboard.press("ArrowRight");
  // Values of the game, as they are now.
  assert.equal(await value("left").inputValue(), "20");
  await frame.getByRole("button", { name: "Attack" }).click({ force: true });
  await page.waitForFunction(() => [...document.querySelectorAll(".ws-values label")].some((label) => label.textContent === "left" && label.querySelector("input").value !== "20"));
  // Choosing in the picture isn't playing. What is clicked lies exactly over the picture.
  const left = await value("left").inputValue(), box = await settled(picture);
  await panel.getByRole("button", { name: "Choose in the picture" }).click();
  await frame.locator("svg").click({ position: { x: box.width * (1 / 2 - 80 / 640), y: box.height / 2 + (130 / 640) * box.width } });
  await panel.getByRole("group", { name: "Values of attack" }).waitFor();
  assert.equal(await item("attack Button").getAttribute("aria-selected"), "true");
  await item(/^duel/).click();
  await value("left").waitFor();
  assert.equal(await value("left").inputValue(), left);
  await panel.getByRole("button", { name: "Choose in the picture" }).click();
  // The next run begins anew, with the same node chosen.
  await item("bear Sprite").click();
  await value("x").waitFor();
  await run.click();
  await page.waitForFunction(() => document.querySelector(".ws-values label input")?.value === "130");
  // The script of a node is one click away.
  await item(/^duel/).click();
  await panel.getByRole("button", { name: "Duel", exact: true }).click();
  await page.getByRole("tabpanel", { name: "duel.ts", exact: true }).locator(".cm-content").waitFor();

  // In a notebook, two scenes have a tree each. A scene that is placed in another one is a line that can be opened.
  await file("notes.jnote").click();
  const notes = page.getByRole("tabpanel", { name: "notes.jnote", exact: true }), cell = notes.locator(".nb-cell").first(), scene = cell.locator(".nb-scene").first();
  await cell.locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await scene.getByText(/animals\/bear · build/).waitFor();
  const before = await settled(scene.locator(".ws-stage"));
  await scene.getByRole("button", { name: "Nodes", exact: true }).click();
  await scene.getByRole("treeitem", { name: "picture Sprite" }).click();
  await scene.getByRole("group", { name: "Values of picture" }).waitFor();
  await shot("nodes-notebook");
  const list = await settled(scene.locator(".ws-nodes")), after = await settled(scene.locator(".ws-stage"));
  assert.ok(after.width > 200 && after.height > 100, `the scene stays visible beside its nodes: ${JSON.stringify({ before, after, list })}`);
  await page.setViewportSize({ width: 480, height: 900 });
  await page.waitForTimeout(300);
  await scene.locator(".ws-nodes").scrollIntoViewIfNeeded();
  await shot("nodes-narrow");
  assert.deepEqual(errors, []);
  await page.close();
}

/** On a phone held sideways, a game in the workspace takes the whole page, with a way back. */
async function fillsATurnedPhone() {
  const { page, errors, shot } = await open({ wasm: true, phone: true });
  const upright = { width: 390, height: 844 }, sideways = { width: 844, height: 390 };
  await page.goto(`${SITE}/#play`);
  await page.getByRole("tab", { name: "rules.ts", exact: true }).waitFor();
  await page.locator('li[data-path="duel.scene"] > .ws-row').click();
  const panel = page.getByRole("tabpanel", { name: "duel.scene", exact: true }), stage = panel.locator(".ws-stage"), back = panel.getByRole("button", { name: "Back to the tools" }), fill = panel.getByRole("button", { name: "Fill the page" }), run = panel.getByRole("button", { name: "Run", exact: true });
  const size = async () => { const { x, y, width, height } = await settled(stage); return [x, y, width, height]; };
  await run.click();
  await panel.getByText(/duel · build 1/).waitFor();
  await page.setViewportSize(upright);
  const frame = await (await page.waitForSelector(".ws-stage iframe:not([data-starting])")).evaluateHandle((node) => node);
  const before = await size();
  assert.ok(before[3] < 800 && !(await fill.isVisible()), "upright the tools are there");
  await page.setViewportSize(sideways);
  await back.waitFor();
  assert.deepEqual(await size(), [0, 0, 844, 390]);
  await shot("turned");
  // A tap in the game also hides the bar of the browser. The game is still on top, and taps reach it.
  const isFull = (is) => page.waitForFunction((is) => (document.fullscreenElement !== null) === is, is);
  await page.touchscreen.tap(60, 200);
  await isFull(true);
  const top = () => page.evaluate(() => document.elementFromPoint(422, 195)?.tagName);
  assert.equal(await top(), "IFRAME");
  await back.click();
  await isFull(false);
  await run.waitFor();
  assert.ok((await size())[3] < 390, "the tools are back");
  await shot("turned-tools");
  await fill.click();
  assert.deepEqual(await size(), [0, 0, 844, 390]);
  await page.setViewportSize(upright);
  await run.waitFor();
  assert.deepEqual(await size(), before);
  // It is the same game all the time.
  assert.ok(await frame.evaluate((node) => node.isConnected && node === document.querySelector(".ws-stage iframe")));
  // A game that is started sideways fills it at once, and a large screen never does.
  await page.setViewportSize(sideways);
  await back.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await run.click();
  await page.waitForFunction(() => document.querySelector(".ws-stage iframe:not([data-starting])"));
  assert.equal(await back.isVisible(), false);
  assert.deepEqual(errors, []);
  await page.close();
}

/** Making, renaming, moving and deleting files of a project, with everything that names them. */
async function arrangesFiles() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const list = page.getByRole("navigation", { name: "Files" }), row = (path) => list.locator(`li[data-path="${path}"] > .ws-row`), tab = (name) => page.getByRole("tab", { name, exact: true }), panel = (name) => page.getByRole("tabpanel", { name, exact: true });
  const textOf = (path) => page.evaluate((path) => window.play.files.open(path), path), news = page.locator(".ws-news"), tree = () => page.evaluate(() => [...window.play.files.paths].sort());
  const menu = async (path, entry) => {
    await row(path).click({ button: "right" });
    await page.getByRole("menuitem", { name: entry, exact: true }).click();
  };
  const name = async (label, value) => {
    const input = list.getByRole("textbox", { name: label });
    await input.fill(value);
    await input.press("Enter");
  };
  await tab("field.scene").waitFor();
  const first = await tree();

  // The scene is hit once. It goes on while its file moves, and so does its code, which still can be undone.
  await panel("rules.ts").getByRole("button", { name: "Run", exact: true }).click();
  const field = panel("field.scene"), picture = field.frameLocator("iframe").locator("canvas");
  await field.getByText("field · build 1").waitFor();
  const box = await settled(picture);
  const tap = () => picture.click({ position: { x: (440 / 640) * box.width, y: box.height / 2 } });
  await tap();
  await field.getByText("The bear has 15 health left.").waitFor();

  // A name that isn't possible says why, and Escape forgets it.
  await row("rules.ts").focus();
  await page.keyboard.press("F2");
  const naming = list.getByRole("textbox", { name: "New name for rules.ts" });
  assert.equal(await naming.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "rules");
  await naming.fill("fight.ts");
  await naming.press("Enter");
  await list.getByRole("alert").getByText("There is already a file called fight.ts here.").waitFor();
  await shot("files-naming");
  await naming.press("Escape");
  assert.equal(await row("rules.ts").evaluate((node) => node === document.activeElement), true);

  // Renamed, and into a folder that is new.
  await page.keyboard.press("F2");
  await name("New name for rules.ts", "battle/math.ts");
  await tab("math.ts").waitFor();
  await news.getByText("fight.ts and duel.ts name it, and were changed too.").waitFor();
  await shot("files-moved");
  assert.match(await textOf("fight.ts"), /from "\.\/battle\/math"/);
  assert.equal(await row("battle/math.ts").isVisible(), true);
  await tap();
  await field.getByText("The bear has 10 health left.").waitFor();
  await field.getByText(/have changed since this run/).waitFor();
  const code = panel("math.ts").locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("// mine");
  assert.match(await textOf("battle/math.ts"), /mine$/);
  await panel("math.ts").getByRole("button", { name: "Run", exact: true }).click();
  await field.getByText("field · build 2").waitFor();

  // A scene is dragged into a folder, and the one that uses it still runs.
  await menu("animals/", "Rename");
  await name("New name for animals", "creatures");
  await row("creatures/").click();
  await row("creatures/bear.scene").waitFor();
  await row("creatures/bear.scene").dragTo(row("battle/"));
  await row("battle/bear.scene").waitFor();
  assert.match(await textOf("field.scene"), /"scene": "battle\/bear"/);
  await field.getByRole("button", { name: "Run", exact: true }).click();
  await field.getByText("field · build 3").waitFor();
  assert.equal(await row("creatures/").isVisible(), true, "an empty folder stays");

  // The notebook keeps its own names for the files, for scenes, tests and links.
  await row("notes.jnote").click();
  const notes = panel("notes.jnote"), cell = (n) => notes.locator(".nb-cell").nth(n);
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("It does everything it should:").waitFor();
  await cell(0).getByRole("button", { name: "Run", exact: true }).click();
  await cell(0).getByText(/battle\/bear · build/).waitFor();
  await menu("notes.jnote", "Move to…");
  await page.getByRole("menuitem", { name: "creatures" }).click();
  await row("creatures/notes.jnote").waitFor();
  await cell(2).getByRole("button", { name: "Check" }).click();
  await cell(2).getByText("It does everything it should:").waitFor();
  await notes.getByRole("link", { name: "rules.ts" }).or(notes.getByRole("button", { name: "rules.ts" })).first().click();
  await panel("math.ts").locator(".cm-content").waitFor();

  // New ones: a file, and a folder with a scene in it.
  await list.getByRole("button", { name: "New file" }).click();
  await name("Name of the new file", "extra");
  await list.getByRole("alert").getByText(/needs one of these endings/).waitFor();
  await name("Name of the new file", "extra.ts");
  await panel("extra.ts").locator(".cm-content.cm-focused, .cm-focused .cm-content").first().waitFor();
  await page.keyboard.type("export const more = 1;");
  await list.getByRole("button", { name: "New folder" }).click();
  await name("Name of the new folder", "rooms");
  await menu("rooms/", "New file");
  await name("Name of the new file", "cave.scene");
  await panel("cave.scene").getByRole("button", { name: "Run", exact: true }).click();
  await panel("cave.scene").getByText(/rooms\/cave · build/).waitFor();
  await shot("files-new");

  // All of it is there at the next visit, and the tabs too.
  const now = await tree(), tabs = await page.getByRole("tab").allTextContents();
  await page.reload();
  await tab("cave.scene").waitFor();
  assert.deepEqual([await tree(), await page.getByRole("tab").allTextContents()], [now, tabs]);
  assert.equal(await textOf("extra.ts"), "export const more = 1;");

  // Deleting says who uses it.
  const question = page.locator("wa-dialog");
  await row("battle/").waitFor();
  if (!(await row("battle/bear.scene").isVisible())) await row("battle/").click();
  await row("battle/bear.scene").focus();
  await page.keyboard.press("Delete");
  await page.waitForFunction(() => /still used in field\.scene, line \d+/.test(document.querySelector("wa-dialog")?.textContent ?? ""));
  await page.waitForTimeout(400);
  await shot("files-delete");
  await question.getByRole("button", { name: "Delete" }).click();
  await row("battle/bear.scene").waitFor({ state: "detached" });
  await menu("extra.ts", "Delete");
  await question.getByRole("button", { name: "Delete" }).click();
  await tab("extra.ts").waitFor({ state: "detached" });

  // And back to the start.
  await list.getByRole("button", { name: "Start the project again" }).click();
  await page.waitForFunction(() => /rooms\/cave\.scene is deleted, because you made it\. animals\/bear\.scene comes back\./.test(document.querySelector("wa-dialog")?.textContent ?? ""));
  await question.getByRole("button", { name: "Start again" }).click();
  await tab("rules.ts").waitFor();
  assert.deepEqual(await tree(), first);
  assert.match(await textOf("fight.ts"), /from "\.\/rules"/);

  // On a phone, the same menu is behind a button that is always there.
  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("button", { name: "Show or hide the files" }).or(page.locator(".ws-top > .ws-icon")).first().click();
  await list.locator('li[data-path="duel.ts"] > .ws-row-more').click({ force: true });
  await page.getByRole("menuitem", { name: "Delete" }).waitFor();
  await shot("files-phone");
  assert.deepEqual(errors, []);
  await page.close();
}

/** Names lead from one file of a game into another, also from ready-made ones. */
async function followsNames() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const files = page.getByRole("navigation", { name: "Files" }), panel = (name) => page.getByRole("tabpanel", { name, exact: true }), chosen = (name) => page.getByRole("tab", { name, exact: true, selected: true });
  const line = (name) => panel(name).locator(".cm-activeLine").first().textContent();
  await files.locator('li[data-path="duel.ts"] > .ws-row').click();
  const use = panel("duel.ts").locator(".cm-line", { hasText: "const damage = damageOf" }).getByText("damageOf", { exact: true });
  await use.click({ modifiers: ["Control"] });
  await chosen("rules.ts").waitFor();
  await page.waitForFunction(() => document.activeElement?.closest(".ws-panel") !== null);
  assert.match(await line("rules.ts"), /^export function damageOf/);
  // There it lists where the name is used, in all files, and leads back.
  await page.keyboard.press("F12");
  const list = panel("rules.ts").getByRole("dialog").or(panel("rules.ts").locator("[aria-label='Where damageOf is used']")).first();
  await list.getByText("duel.ts, line").first().waitFor();
  await list.getByText("fight.ts, line").first().waitFor();
  await shot("names-used");
  await list.getByRole("button", { name: /duel\.ts, line/ }).first().click();
  await chosen("duel.ts").waitFor();
  assert.match(await line("duel.ts"), /damageOf/);
  // A file that has moved is still found.
  await page.evaluate(() => window.play.files.move("rules.ts", "battle/math.ts"));
  await use.click({ modifiers: ["Control"] });
  await chosen("math.ts").waitFor();
  assert.match(await line("math.ts"), /^export function damageOf/);
  assert.deepEqual(errors, []);
  await page.close();
}

/** A slanted board with holes, something large on it, and turns. */
async function marchesOnABoard() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const files = page.getByRole("navigation", { name: "Files" });
  await files.getByRole("button", { name: "board" }).click();
  await files.getByRole("button", { name: "march.scene" }).click();
  const panel = page.getByRole("tabpanel", { name: "march.scene", exact: true });
  await panel.getByRole("button", { name: "Run", exact: true }).click();
  const frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])"), picture = frame.locator("canvas");
  const choice = (name) => frame.getByRole("button", { name }), box = await settled(picture), size = box.width / 640;
  // The fox is first. Columns go down to the right, and rows down to the left.
  const place = (column, row) => ({ x: box.width / 2 + (-80 + ((column - 3.5) - (row - 2.5)) * 38) * size, y: box.height / 2 + (-10 + ((column - 3.5) + (row - 2.5)) * 22) * size });
  await choice("Column 2, row 4").waitFor();
  await shot("march");
  const [real, wanted] = [await settled(choice("Column 2, row 4")), place(1, 3)];
  assert.ok(Math.abs(real.x + real.width / 2 - box.x - wanted.x) < 2 && Math.abs(real.y + real.height / 2 - box.y - wanted.y) < 2);
  await picture.click({ position: wanted });
  // Then the cub, which is quicker than the bear. It can't choose the rock.
  await choice("Column 4, row 5").waitFor();
  assert.equal(await choice("Column 2, row 5").count(), 0);
  await frame.getByRole("button", { name: "Stay here" }).focus();
  await page.keyboard.press("Enter");
  // The bear covers four squares, so there is no room for it in the last column.
  await choice("Column 6, row 3").waitFor();
  assert.equal(await choice("Column 8, row 2").count(), 0);
  await shot("march-bear");
  assert.deepEqual(errors, []);
  await page.close();
}

/** A board of squares: with the mouse, a tap, the keyboard alone, and what is drawn on it. */
async function playsOnABoard() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const files = page.getByRole("navigation", { name: "Files" });
  await files.getByRole("button", { name: "board" }).click();
  await files.getByRole("button", { name: "jump.scene" }).click();
  const panel = page.getByRole("tabpanel", { name: "jump.scene", exact: true });
  await panel.getByRole("button", { name: "Run", exact: true }).click();
  await panel.getByText(/board\/jump · build 1/).waitFor();
  const frame = panel.frameLocator("iframe:not([data-starting]):not([data-closing])"), picture = frame.locator("canvas"), box = await settled(picture), size = box.width / 640;
  const square = (column, row) => ({ x: box.width / 2 + (-110 + (column - 2.5) * 56) * size, y: box.height / 2 + (row - 2.5) * 56 * size });
  const choice = (name) => frame.getByRole("button", { name }), cursor = () => picture.evaluate((node) => node.style.cursor);
  await choice("Column 2, row 4").waitFor();
  assert.equal(await frame.getByRole("button", { name: /^Column/ }).count(), 2);
  await shot("board");
  // Pointing at a square that can be chosen shows the way there.
  const before = await picture.screenshot();
  await picture.hover({ position: square(2, 4) });
  await page.waitForTimeout(150);
  assert.equal(await cursor(), "pointer");
  assert.ok(!before.equals(await picture.screenshot()), "an arrow to the square");
  await shot("board-pointed");
  await picture.hover({ position: square(3, 3) });
  await page.waitForTimeout(150);
  assert.deepEqual([await cursor(), before.equals(await picture.screenshot())], ["", true]);

  // One jump with the mouse. Then the fox is somewhere else, and so are the squares it can go to. One that isn't a choice does nothing.
  await picture.click({ position: square(2, 4) });
  await choice("Column 2, row 3").waitFor();
  await picture.click({ position: square(0, 0) });
  await page.waitForTimeout(400);
  await shot("board-jumped");
  // The rest with the keyboard. The browser's own buttons are where the squares are.
  const [real, wanted] = [await settled(choice("Column 2, row 3")), square(1, 2)];
  assert.ok(Math.abs(real.x + real.width / 2 - box.x - wanted.x) < 2 && Math.abs(real.y + real.height / 2 - box.y - wanted.y) < 2);
  for (const name of ["Column 2, row 3", "Column 4, row 2", "Column 6, row 1, den"]) {
    await choice(name).focus();
    await page.keyboard.press("Enter");
  }
  await panel.getByText("finished: 4").waitFor();
  await page.waitForTimeout(400);
  await shot("board-over");
  assert.equal(await frame.getByRole("button", { name: /^Column/ }).count(), 0);
  await frame.getByRole("button", { name: "Again" }).focus();
  await page.keyboard.press("Enter");
  await choice("Column 2, row 4").waitFor();

  // The same board in a notebook, with a finger. There is no pointing then, and a tap chooses.
  await files.getByRole("button", { name: "notes.jnote" }).click();
  const cell = page.getByRole("tabpanel", { name: "notes.jnote", exact: true }).locator(".nb-cell").last();
  await cell.getByRole("button", { name: "Run", exact: true }).click();
  const inside = cell.frameLocator("iframe:not([data-starting]):not([data-closing])"), small = inside.locator("canvas");
  await inside.getByRole("button", { name: "Column 3, row 5" }).waitFor();
  await small.scrollIntoViewIfNeeded();
  const place = await settled(small), part = place.width / 640, finger = await page.context().newCDPSession(page);
  const touch = async (column, row) => {
    const point = { x: place.x + place.width / 2 + (-110 + (column - 2.5) * 56) * part, y: place.y + place.height / 2 + (row - 2.5) * 56 * part };
    await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await touch(2, 4);
  await inside.getByRole("button", { name: "Column 2, row 3" }).waitFor();
  await touch(1, 2);
  await inside.getByRole("button", { name: "Column 4, row 2" }).focus();
  await page.keyboard.press("Enter");
  await inside.getByRole("button", { name: "Column 6, row 1, den" }).waitFor();
  await shot("board-notebook");
  assert.deepEqual(errors, []);
  await page.close();
}

/** Files that come with a project: they can be read and run, and are only changed by someone who means it. */
async function keepsReadyMade() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#play`);
  const list = page.getByRole("navigation", { name: "Files" }), row = (path) => list.locator(`li[data-path="${path}"] > .ws-row`), panel = (name) => page.getByRole("tabpanel", { name, exact: true });
  const textOf = (path) => page.evaluate((path) => window.play.files.open(path), path), locked = (path) => page.evaluate((path) => window.play.files.isLocked(path), path);
  await row("duel.ts").getByRole("img", { name: "Ready-made", exact: true }).waitFor();
  assert.equal(await row("rules.ts").getByRole("img").count(), 0);
  await row("duel.ts").click();
  const duel = panel("duel.ts"), code = duel.locator(".cm-content"), before = await textOf("duel.ts"), edit = duel.getByRole("button", { name: "Edit anyway" }), undo = duel.getByRole("button", { name: "Start again" });
  await code.waitFor();
  assert.deepEqual([await edit.isVisible(), await undo.isVisible()], [true, false]);

  // Typing, deleting and pasting change nothing, and it says why.
  await code.click();
  await shot("given");
  for (const key of ["x", "Enter", "Backspace", "Delete", "Control+x"]) await page.keyboard.press(key);
  await page.keyboard.insertText("pasted");
  await duel.getByRole("status").getByText("This file is ready-made. To change it, choose Edit anyway.").waitFor();
  await shot("given-typed");
  assert.equal(await textOf("duel.ts"), before);
  assert.equal(await code.locator(".cm-line").first().textContent(), before.split("\n")[0]);

  // It can't be renamed or deleted either, and the menu offers a way.
  await row("duel.ts").focus();
  await page.keyboard.press("Delete");
  await page.locator(".ws-news").getByText("duel.ts is ready-made, so it stays where it is.").waitFor();
  await row("duel.scene").click({ button: "right" });
  assert.equal(await page.getByRole("menuitem", { name: "Delete" }).isDisabled(), true);
  await shot("given-menu");
  await page.keyboard.press("Escape");

  // Edit anyway: now it is a file like the others, also at the next visit.
  await edit.click();
  await code.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("// mine ");
  assert.equal(await textOf("duel.ts"), `// mine ${before}`);
  await row("duel.ts").getByRole("img", { name: "Ready-made, unlocked" }).waitFor();
  await shot("given-unlocked");
  await page.reload();
  await undo.waitFor();
  assert.match(await code.textContent(), /^\/\/ mine /);

  // Start again brings back the ready-made one, and locks it.
  await undo.click();
  await edit.waitFor();
  assert.deepEqual([await textOf("duel.ts"), await locked("duel.ts")], [before, true]);
  await code.click();
  await page.keyboard.press("x");
  assert.equal(await textOf("duel.ts"), before);

  // A scene runs as always. Only its file is locked.
  await row("duel.scene").click();
  const scene = panel("duel.scene");
  await scene.getByRole("button", { name: "Run", exact: true }).click();
  await scene.getByText(/duel · build/).waitFor();
  assert.equal(await scene.getByRole("button", { name: "Edit anyway" }).isVisible(), false);
  await scene.getByRole("button", { name: "File", exact: true }).click();
  await scene.getByRole("button", { name: "Edit anyway" }).waitFor();
  await shot("given-scene");
  assert.deepEqual(errors, []);
  await page.close();
}

/** The frame around a project: files, tabs, breadcrumbs, links, coming back, a narrow screen, and the keyboard alone. */
async function opensAProject() {
  const { page, errors, shot } = await open();
  const events = () => page.evaluate(() => window.workspace.events.splice(0));
  await page.goto(`${SITE}/#project`);
  const front = page.getByRole("tabpanel"), files = page.getByRole("navigation", { name: "Files" }), crumbs = page.getByRole("navigation", { name: "Breadcrumbs" });
  const tabs = page.getByRole("tab"), chosen = page.getByRole("tab", { selected: true });
  await front.getByRole("heading", { name: "A dummy notebook", level: 1 }).waitFor();
  // Only what is shown is loaded. With one file there is nothing to close.
  assert.deepEqual(await events(), ["show dummy", "load dummy.jnote"]);
  assert.equal(await page.getByRole("button", { name: /^Close/ }).count(), 0);
  assert.deepEqual(await crumbs.getByRole("listitem").allTextContents(), ["Playground", "A dummy project", "1 A dummy notebook"]);

  // Something is written and run here, and the page is scrolled down.
  const cell = front.locator(".nb-cell").first(), code = cell.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("console.log(6 * 7);");
  await page.keyboard.press("Control+Enter");
  await cell.locator(".nb-output pre").getByText("42", { exact: true }).waitFor();
  await front.evaluate((node) => (node.scrollTop = 300));

  // Folders open and close, and a file that isn't there yet can't be chosen.
  await files.getByRole("button", { name: "A folder", exact: false }).first().click();
  await files.getByText("Coming soon").waitFor();
  assert.equal(await files.getByRole("button", { name: /One for later/ }).count(), 0);
  // One that the page opens itself is listed with its progress, and doesn't become a tab.
  await files.getByRole("button", { name: /A page elsewhere.*2\/3/ }).click();
  assert.deepEqual([await events(), await tabs.count()], [["link /elsewhere"], 1]);
  await files.getByRole("button", { name: /A folder inside/ }).click();
  await files.getByRole("button", { name: /Another dummy notebook/ }).click();
  await front.getByRole("heading", { name: "Another dummy notebook", level: 1 }).waitFor();
  assert.deepEqual(await events(), ["show other", "load other.jnote"]);
  assert.deepEqual(await crumbs.getByRole("listitem").allTextContents(), ["Playground", "A dummy project", "2 A folder", "2.1 A folder inside", "2.1.1 Another dummy notebook"]);
  assert.equal(await files.locator("[aria-current=page]").textContent(), "2.1.1 Another dummy notebook");
  await shot("project");

  // The list shows what is done as soon as it is.
  const test = front.locator(".nb-cell").nth(1);
  await test.locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("const answer = 42;");
  await page.keyboard.press("Control+Enter");
  await files.getByRole("button", { name: /Another dummy notebook/ }).getByRole("img", { name: "Done" }).waitFor();

  // A link leads to a place in the other file, where everything is as it was. One that leads nowhere says so.
  await front.getByRole("button", { name: "one that isn't there" }).click();
  await page.getByText("nowhere.jnote isn't in this project.").waitFor();
  await front.getByRole("button", { name: "the first one" }).click();
  await chosen.getByText("A dummy notebook").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent.startsWith("Double it")), true);
  assert.equal(await cell.locator(".nb-output pre").textContent(), "42");
  assert.deepEqual(await events(), ["show dummy#double"], "nothing is loaded again");
  const place = await front.evaluate((node) => (node.scrollTop = 500, node.scrollTop));
  await tabs.nth(1).click();
  await tabs.nth(0).click();
  assert.equal(await front.evaluate((node) => node.scrollTop), place, "the same place");

  // With the keyboard: from tab to tab, and closing one.
  await tabs.nth(0).focus();
  await page.keyboard.press("ArrowRight");
  assert.match(await chosen.textContent(), /Another dummy notebook/);
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Another dummy notebook/);
  await page.keyboard.press("Home");
  assert.match(await chosen.textContent(), /1 A dummy notebook/);

  // After loading the page again, the tabs are there, and what was written. Only the one in front is loaded.
  await page.reload();
  await front.getByRole("heading", { name: "A dummy notebook", level: 1 }).waitFor();
  assert.deepEqual([await tabs.allTextContents(), await events()], [["1 A dummy notebook", "2.1.1 Another dummy notebook"], ["show dummy", "load dummy.jnote"]]);
  assert.equal(await code.textContent(), "console.log(6 * 7);");
  // The folder that was open is open again. The one without an id isn't remembered.
  await files.getByText("Coming soon").waitFor();
  assert.equal(await files.getByRole("button", { name: /A folder inside/ }).getAttribute("aria-expanded"), "false");
  // A page can ask for a file and a place in it.
  assert.equal(await page.evaluate(() => window.workspace.view.show("other", "two")), true);
  await page.waitForFunction(() => document.activeElement.textContent.startsWith("Two"));
  assert.equal(await page.evaluate(() => window.workspace.view.show("later")), false);

  // On a phone, one thing at a time, and nothing scrolls sideways.
  await page.setViewportSize({ width: 375, height: 700 });
  const list = page.getByRole("combobox", { name: "Open files" });
  await list.waitFor();
  await files.waitFor({ state: "hidden" });
  assert.equal(await tabs.first().isVisible(), false);
  await shot("project-narrow");
  await list.selectOption({ label: "A dummy notebook" });
  await front.getByRole("heading", { name: "A dummy notebook", level: 1 }).waitFor();
  const button = page.getByRole("button", { name: "Files" });
  await button.click();
  await shot("project-narrow-files");
  await page.keyboard.press("Escape");
  assert.equal(await files.isVisible(), false);
  await button.click();
  await files.getByRole("button", { name: /Another dummy notebook/ }).click();
  assert.equal(await files.isVisible(), false);
  assert.equal(await page.evaluate(() => Math.max(...[...document.querySelectorAll(".ws, .ws-panel, .ws-top")].map((node) => node.scrollWidth - node.clientWidth))), 0, "nothing scrolls sideways");
  await page.setViewportSize({ width: 1280, height: 800 });
  await files.waitFor();

  await page.getByRole("button", { name: "Close Another dummy notebook" }).click();
  assert.equal(await tabs.count(), 1);
  // A file that can't be loaded says so, and can be tried again.
  await page.evaluate(() => { window.workspace.state.failing = true; window.workspace.view.show("other"); });
  await front.getByRole("alert").getByText("This file couldn't be opened.").waitFor();
  await page.evaluate(() => { window.workspace.state.failing = false; });
  await front.getByRole("button", { name: "Try again" }).click();
  await front.getByRole("heading", { name: "Another dummy notebook", level: 1 }).waitFor();
  assert.equal(await front.getByRole("alert").count(), 0);
  await crumbs.getByRole("button", { name: "Playground" }).click();
  await page.waitForFunction(() => location.hash === "" && !document.querySelector(".ws"));
  // Once it is forgotten, it opens as it did for the first time.
  await page.evaluate(() => { window.workspace.forget(); location.hash = "project"; });
  await front.getByRole("heading", { name: "A dummy notebook", level: 1 }).waitFor();
  assert.deepEqual([await tabs.allTextContents(), await files.getByText("Coming soon").isVisible()], [["1 A dummy notebook"], false]);
  assert.deepEqual(errors, []);
  await page.close();
}

/** The main titles of a notebook fold what is under them, which is remembered, and whatever leads inside opens it. */
async function foldsSections() {
  const { page, errors, shot } = await open({ wasm: true });
  await page.goto(`${SITE}/#notebook`);
  const title = (name) => page.getByRole("button", { name, exact: true }), isOpen = async (name) => (await title(name).getAttribute("aria-expanded")) === "true";
  const heading = (name) => page.getByRole("heading", { level: 2 }).filter({ has: title(name) }), top = (name) => title(name).evaluate((node) => Math.round(node.getBoundingClientRect().top));
  const cell = (i) => page.locator(".nb-cell").nth(i), height = (i) => cell(i).locator(".cm-editor").evaluate((node) => Math.round(node.getBoundingClientRect().height));
  await title("Text").waitFor();
  assert.deepEqual(await page.locator(".nb-section").evaluateAll((all) => all.map((one) => `${one.textContent} ${one.ariaExpanded}`)), ["Text true", "Programs true", "Tests true", "Extra true"]);
  const heights = [await height(0), await height(3)];

  // The title stays where it was clicked, at the end of the page too. Its tasks are counted, also those below smaller titles.
  for (const name of ["Programs", "Tests", "Extra"]) {
    await title(name).scrollIntoViewIfNeeded();
    const before = await top(name);
    await title(name).click();
    assert.deepEqual([await isOpen(name), Math.abs((await top(name)) - before) <= 1], [false, true], name);
  }
  assert.equal(await cell(0).locator(".cm-content").isVisible(), false);
  assert.match(await heading("Tests").innerText(), /0 of 2 done/);
  assert.match(await heading("Extra").innerText(), /0 of 2 done/);
  assert.doesNotMatch(await heading("Programs").innerText(), /done/i);
  await shot("notebook-folded");

  // It is remembered, and the editors are right when they appear.
  await page.reload();
  await title("Text").waitFor();
  assert.deepEqual([await isOpen("Text"), await isOpen("Programs"), await isOpen("Tests"), await isOpen("Extra")], [true, false, false, false]);
  await title("Programs").focus();
  await page.keyboard.press("Tab");
  assert.match(await page.evaluate(() => document.activeElement.textContent), /^Tests/, "nothing inside gets the keys");
  await title("Programs").focus();
  await page.keyboard.press("Enter");
  await cell(0).locator(".cm-content").waitFor();
  assert.equal(await height(0), heights[0]);

  // Shift+Enter goes on into a folded section, and a link opens one.
  await title("Tests").click();
  assert.equal(await height(3), heights[1]);
  await title("Tests").click();
  await page.locator(".nb-fold summary").filter({ hasText: "More, with" }).click();
  await cell(2).locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("const last = 1;");
  await page.keyboard.press("Shift+Enter");
  await page.waitForFunction(() => document.activeElement.closest(".nb-cell") === document.querySelectorAll(".nb-cell")[3]);
  assert.equal(await isOpen("Tests"), true);
  // One task is done, and the folded title says so.
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("const start = 4;\nlet result = start * 2;");
  await page.keyboard.press("Control+Enter");
  await cell(3).getByText("It does everything it should:").waitFor();
  await title("Tests").click();
  assert.match(await heading("Tests").innerText(), /1 of 2 done/);
  await page.getByRole("button", { name: "a title here" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.textContent.startsWith("Double it")), true);
  assert.equal(await isOpen("Tests"), true);
  // The browser's search opens it. A page can't search as a person does, but the browser tells it in this way.
  await title("Extra").evaluate((node) => node.closest("h2").nextElementSibling.dispatchEvent(new Event("beforematch")));
  assert.deepEqual([await isOpen("Extra"), await page.locator(".nb-part").last().getAttribute("hidden")], [true, null]);
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await title("Programs").scrollIntoViewIfNeeded();
  await shot("notebook-folded-phone");
  await page.setViewportSize({ width: 1280, height: 800 });

  // "Done" and not twice, where the task is right below the title.
  await page.goto(`${SITE}/#project`);
  await page.waitForFunction(() => window.workspace?.view);
  await page.evaluate(() => window.workspace.view.show("other"));
  const two = page.locator("h2").filter({ has: title("Two") }), answer = page.locator(".nb-part .nb-cell").last();
  await title("Two").waitFor();
  await answer.locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("const answer = 42;");
  await page.keyboard.press("Control+Enter");
  await two.getByText("Done", { exact: true }).waitFor();
  await title("Two").click();
  assert.match(await two.innerText(), /^Two\s*Done$/);

  // A scene stands still while it is folded away, and goes on after that.
  await page.goto(`${SITE}/#play`);
  await page.getByRole("navigation", { name: "Files" }).getByRole("button", { name: "notes.jnote" }).click();
  const scene = page.locator(".nb-part .nb-scene");
  const last = page.locator(".nb-part .nb-cell").last();
  await last.getByRole("button", { name: "Run", exact: true }).click();
  await scene.frameLocator("iframe:not([data-starting]):not([data-closing])").locator("canvas").waitFor();
  const steps = () => page.frames().at(-1).evaluate(() => new Promise((done) => { let n = 0; const count = () => { n++; requestAnimationFrame(count); }; requestAnimationFrame(count); setTimeout(() => done(n), 500); }));
  assert.ok((await steps()) > 5);
  await title("On a board").click();
  await page.waitForTimeout(300);
  assert.ok((await steps()) <= 1, "nothing is drawn while it is folded");
  await title("On a board").click();
  await page.waitForTimeout(300);
  assert.ok((await steps()) > 5);
  assert.deepEqual(errors, []);
  await page.close();
}

/** A notebook with dummy content: every part, running, tests, what is kept, and that nothing in a file can do harm. */
async function showsANotebook() {
  const { page, errors, shot } = await open();
  const events = () => page.evaluate(() => window.notebook.events.splice(0));
  await page.goto(`${SITE}/#notebook`);
  await page.getByRole("heading", { name: "A dummy notebook" }).waitFor();
  const cell = (i) => page.locator(".nb-cell").nth(i);
  const run = (i) => cell(i).getByRole("button", { name: "Run" }).click();
  const write = async (i, text) => {
    await cell(i).locator(".cm-content").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(text);
  };
  assert.deepEqual(await events(), ["0/2"]);

  // Text. HTML stays text, and only safe addresses are links.
  const text = page.locator(".nb-part > p").nth(0);
  assert.match(await text.innerText(), /Map<string, number> as code, and <b>HTML<\/b> that stays text/);
  assert.equal(await page.locator(".nb-page a").count(), 1);
  assert.equal(await page.locator(".nb-page b").count(), 0);
  assert.match(await text.innerText(), /\[none\]\(javascript:alert\(1\)\)/);
  assert.deepEqual(await page.locator(".nb-table td").allInnerTexts(), ["Value", "12", "a|b"]);
  await page.getByRole("button", { name: "another notebook" }).click();
  assert.deepEqual(await events(), ["open other.jnote two"]);
  await page.getByRole("button", { name: "a title here" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.textContent.startsWith("Double it")), true);

  // Words and boxes for what a later book explains. Neither counts as something to do.
  const strange = page.getByRole("button", { name: "strange word: explained in a later book" });
  await strange.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog", { name: "About strange word" }).getByText("You'll learn about this in book 205, Dummies, Part Two. For now, it's enough to recognize the word.").waitFor();
  await shot("notebook-later-card");
  await page.keyboard.press("Escape");
  assert.equal(await strange.evaluate((node) => document.activeElement === node), true);
  await page.getByRole("button", { name: "another one: explained in a later book" }).click();
  await page.getByText("You'll learn about this in a later book.").waitFor();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const box = page.getByRole("region", { name: "Later: A dummy topic" });
  assert.match(await box.innerText(), /^Later: A dummy topic · Book 205, Dummies, Part Two\s/);
  assert.equal(await box.locator("li").count(), 2);
  assert.match(await page.getByRole("region", { name: "Later: A topic without a book" }).innerText(), /^Later: A topic without a book\s/);
  assert.deepEqual(await events(), []);

  // A program brings along the one above, whatever was run before. A change above says that the result is old.
  await run(1);
  await cell(1).locator(".nb-output pre").getByText("3", { exact: true }).waitFor();
  await write(0, "const numbers = [1];\nconsole.log(numbers);");
  await cell(1).getByText("Something has changed since this ran").waitFor();
  await page.keyboard.press("Shift+Enter");
  await cell(0).locator(".nb-output pre").getByText("[1]").waitFor();
  await page.keyboard.press("Control+Enter"); // Shift+Enter went on to the next program
  await cell(1).locator(".nb-output pre").getByText("1", { exact: true }).waitFor();
  assert.equal(await cell(1).getByText("Something has changed").isVisible(), false);

  // The debugger: closed at first, a breakpoint beside a line number, steps with the keys and the buttons, and what was printed by then.
  const debug = cell(0).getByRole("group", { name: "Debugger" }), variables = cell(0).getByRole("region", { name: "Variables" });
  assert.equal(await debug.isVisible(), false);
  await write(0, "const numbers = [1, 2];\nfor (const one of numbers) {\n  console.log(one);\n}");
  await cell(0).getByRole("button", { name: "Debug", exact: true }).click();
  await debug.getByText("Line 1 runs next.").waitFor();
  const margin = await cell(0).locator(".jq-breakpoints").boundingBox(), third = await cell(0).locator(".cm-line").nth(2).boundingBox();
  await page.mouse.click(margin.x + margin.width / 2, third.y + third.height / 2);
  await debug.getByRole("button", { name: "Continue" }).click();
  await debug.getByText("Line 3 runs next.").waitFor();
  assert.match(await variables.innerText(), /numbers: \[1, 2\]\s+one: 1/);
  assert.equal(await cell(0).locator(".nb-output pre").count(), 0);
  await cell(0).locator(".cm-content").focus();
  await page.keyboard.press("F8");
  await cell(0).locator(".nb-output pre").getByText("1", { exact: true }).waitFor();
  assert.match(await variables.innerText(), /one: 2/);
  assert.equal(await cell(0).locator(".jq-current-line").innerText(), "  console.log(one);");
  await shot("notebook-debugger");
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot("notebook-debugger-phone");
  assert.equal(await debug.getByText("Continue", { exact: true }).isVisible(), true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("F10");
  await debug.getByText("The program has ended.").waitFor();
  await debug.getByRole("button", { name: "Step back" }).click();
  await debug.getByText("Line 3 runs next.").waitFor();
  await debug.getByRole("button", { name: "Close the debugger" }).click();
  assert.deepEqual([await debug.isVisible(), await cell(0).locator(".jq-current-line").count(), await cell(0).locator(".jq-breakpoints").count()], [false, 0, 0]);
  await cell(0).getByRole("button", { name: "Reset" }).click();
  await cell(0).getByText("[1, 2, 3]").waitFor();

  // "What's this?" uses the texts that the page brought, and leads to where there is more.
  await cell(0).locator(".cm-content").getByText("const", { exact: true }).click();
  await page.keyboard.press("F1");
  await page.getByText("A dummy text about").waitFor();
  await page.getByRole("button", { name: "Read more" }).click();
  assert.deepEqual(await events(), ["open other.jnote two"]);

  // An endless loop in a fold stops by hand, and by itself.
  await page.getByText("More, with code in the title").click();
  await run(2);
  await cell(2).getByRole("button", { name: "Stop" }).click();
  await cell(2).getByText("Stopped.").waitFor();
  await run(2);
  await cell(2).getByText("took too long").waitFor();

  // A test: first it says what to do, then what is wrong, then that it is done.
  await cell(3).getByText("What it should do:").waitFor();
  await run(3);
  await cell(3).getByText("result is 0, but it should be 8.").waitFor();
  await shot("notebook-failing");
  await write(3, "const start = 4;\nlet result = 8;");
  await page.keyboard.press("Control+Enter");
  await cell(3).getByText("1 of 2 work:").waitFor();
  assert.deepEqual(await events(), []);
  await write(3, "const start = 4;\nlet result = start * 2;");
  await page.keyboard.press("Control+Enter");
  await cell(3).getByText("It does everything it should:").waitFor();
  assert.deepEqual(await events(), ["1/2"]);
  await write(3, "let a = b.c;");
  await page.keyboard.press("Control+Enter");
  await cell(3).getByText("There's no variable named b here").waitFor();
  await cell(3).getByText("JavaScript says: b is not defined").waitFor();

  // A test for a file of the project, and one that doesn't count.
  await cell(4).getByRole("button", { name: "Check" }).click();
  await cell(4).getByText("It does everything it should:").waitFor();
  await run(5, "return 6 + 0;");
  await cell(5).getByText("It does everything it should:").waitFor();
  await page.getByText("All 2 done").waitFor();
  assert.deepEqual(await events(), ["2/2", "2/2"]);

  // Closed functions: how to use them is shown, and how they work isn't. A call can be commented out.
  const closed = page.getByRole("region", { name: "Closed functions" });
  assert.match(await closed.locator(".cm-content").innerText(), /\/\/ Adds ten\.\s+function addTen\(value: number\): number \| null \{ \/\* … \*\/ \}/);
  assert.equal(await page.getByText("the mistake").count(), 0);
  await run(6);
  await cell(6).locator(".nb-output pre").getByText("null").waitFor();
  await cell(6).getByText("The program still has a call that shouldn't be there.").waitFor();
  await shot("notebook-closed");
  await write(6, "let value: number | null = 1;\nvalue = addTen(value!);\n// value = double(value!);\nconsole.log(value);");
  await page.keyboard.press("Control+Enter");
  await cell(6).getByText("It does everything it should:").waitFor();
  assert.deepEqual(await events(), ["2/2"]);

  // What was written and done is still there after a reload.
  await page.reload();
  await page.getByText("All 2 done").waitFor();
  assert.equal(await cell(3).locator(".cm-content").innerText(), "let a = b.c;");
  await shot("notebook");
  await page.setViewportSize({ width: 375, height: 700 });
  assert.equal(await page.evaluate(() => { const box = document.querySelector(".nb").parentElement.parentElement; return box.scrollWidth <= box.clientWidth; }), true);
  await shot("notebook-narrow");

  // Opened again and again without anything left behind.
  await page.setInputFiles("input[type=file]", { name: "a.jnote", mimeType: "text/plain", buffer: Buffer.from("---\njnote: 1\nid: b\ntitle: Other\n---\n```js\n1\n```\n") });
  await page.getByText("This file has mistakes").waitFor();
  await page.getByText("Line 6: Blocks are marked").waitFor();
  assert.deepEqual(await page.evaluate(() => [document.querySelectorAll(".nb").length, document.querySelectorAll("iframe").length]), [1, 0]);
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  const wanted = process.argv.slice(2);
  const parts = [followsAFolder, showsTheStart, playsByProgram, watchesAProgram, placesSounds, playsWithThumbs, choosesKeys, looksAtNodes, fillsATurnedPhone, arrangesFiles, keepsReadyMade, followsNames, playsOnABoard, marchesOnABoard, changesAGame, keepsAPlace, placesDepth, usesButtonsInAGame, movesTabs, triesScenesInANotebook, opensAProject, playsTheGame, switchesViews, opensFiles, runsEditedCode, debugs, teaches, explains, checksWhileTyping, showsTests, teachesFirstSteps, checksTypes, buildsAGame, buildsGuessTheWord, buildsGuessTheNumber, knowsAMac, teachesLists, worksInAHostPage, walksInARoom, playsWithoutWebgl, animatesASheet, shapesATable, buildsARoom, showsANotebook, foldsSections, repeatsAGame, keepsCodeInside]
    .filter(({ name }) => wanted.length === 0 || wanted.includes(name));
  assert.ok(parts.length > 0 && parts.length >= wanted.length, "no part with that name");
  await namesTheCard();
  // A few at a time, to go easy on memory.
  const next = async () => {
    for (let part = parts.shift(); part; part = parts.shift()) {
      const start = Date.now(), time = () => `${Math.round((Date.now() - start) / 1000)} s`;
      const pages = [];
      let limit;
      try {
        await Promise.race([pagesOfPart.run(pages, part), new Promise((_, stop) => { limit = setTimeout(() => stop(new Error(`not finished after ${LIMIT} seconds`)), LIMIT * 1000); })]);
        console.log(`passed  ${part.name}  ${time()}`);
      } catch (error) {
        console.log(`FAILED  ${part.name}  ${time()}\n`, error);
        process.exitCode = 1;
      } finally {
        clearTimeout(limit);
        await Promise.all(pages.map((page) => page.close().catch(() => {})));
      }
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.E2E_AT_ONCE ?? 3) }, next));
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
