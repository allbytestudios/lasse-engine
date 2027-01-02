import { mountStart } from "./start";
import { followVersion } from "./version";

const page = document.querySelector<HTMLElement>("#studio")!;
let shown: { destroy(): void } | undefined;

// Each page's program is only loaded when someone opens it. So a phone that plays a game doesn't get the editors, and after an update only what is different.
/**
 * The address says what to show: `#tic-tac-toe` opens that game, `#lesson/D2` or `#lesson/D2/use` that lesson, and no name the first page.
 * `#live` opens a folder of this computer, and `#live/board/jump.scene?most=3` begins that scene in it with these settings (docs/engine/LIVE.md).
 * `#try/board/jump.scene` shows one of the games of `#play` alone.
 * `#room` shows a room to walk around in, and `#room/watch` lets a program play it, `#editor` the editor for sprite sheets and animations, `#sounds` the tool that places sounds in an animation, `#notebook` a notebook, `#project` a project with several files, and `#play` a small game as a project.
 */
async function show(): Promise<void> {
  shown?.destroy();
  shown = undefined;
  page.replaceChildren();
  const name = decodeURIComponent(location.hash.slice(1));
  if (name.startsWith("lesson/")) {
    const [, id = "", step] = name.split("/");
    shown = await (await import("./lesson")).mountLesson(page, id, step);
  } else if (name.startsWith("try/")) shown = await (await import("./try")).mountTry(page, name.slice(4));
  else if (name === "room") shown = await (await import("./room")).mountRoom(page);
  else if (name === "room/watch") {
    const view = await (await import("./room")).mountRoom(page), watching = (await import("./watch")).watch(view);
    shown = { destroy() { watching.destroy(); view.destroy(); } };
  }
  else if (name === "sounds") shown = await (await import("./swing")).mountSwing(page);
  else if (name === "notebook") shown = await (await import("./notebook")).mountNotebookPage(page);
  else if (name === "project") shown = await (await import("./project")).mountProject(page);
  else if (name === "live" || name.startsWith("live/")) shown = await (await import("./live")).mountLive(page, name.slice(5));
  else if (name === "play") shown = await (await import("./play")).mountPlay(page);
  else if (name === "editor") shown = await (await import("@lasse-engine/editor")).mountEditor(page, { onExit: () => (location.hash = "") });
  else if (name) shown = await (await import("@lasse-engine/studio")).mountStudio(page, { gameId: name, onExit: () => (location.hash = "") });
  else shown = mountStart(page);
}

/** One after the other. Otherwise two that open slowly would both end up on the page. */
let turn = Promise.resolve();
const next = () => void (turn = turn.then(show).catch((error: unknown) => console.error(error)));
addEventListener("hashchange", next);
next();
followVersion(() => location.hash.length < 2);
