// A folder of this computer as a project: whatever is saved there is here at once, and the other way around. Start `npm run live -- <folder>` and open `#live`.
import { browserStore } from "@lasse-engine/notebook";
import type { Settings } from "@lasse-engine/player";
import { button, element } from "@lasse-engine/studio/src/ui";
import { Bench, code, Live, mountWorkspace, notebooks, scenes, type Project } from "@lasse-engine/workspace";
import "./live.css";

/** `board/jump.scene?most=3&name=Fox` is a scene and the settings that it begins with. */
function startIn(text: string): { path: string; settings: Settings } {
  const cut = text.indexOf("?"), settings: Settings = {};
  for (const [name, value] of new URLSearchParams(cut < 0 ? "" : text.slice(cut + 1))) {
    let read: unknown = value;
    try {
      read = JSON.parse(value);
    } catch { /* A text, as it is. */ }
    Object.defineProperty(settings, name, { value: read, enumerable: true });
  }
  return { path: cut < 0 ? text : text.slice(0, cut), settings };
}

export async function mountLive(page: HTMLElement, start = ""): Promise<{ destroy(): void }> {
  const leave = () => (location.hash = "");
  let live: Live;
  try {
    live = await Live.open();
  } catch {
    const root = element("div", "live-none wa-dark", element("h1", "", "No folder is open"), element("p", "", "This page shows a game from a folder on your computer, and follows every change in it. Start it with "),
      element("pre", "", "npm run live -- <folder of the game>"), element("p", "", "and open the address that it shows."), button({ label: "Back", onClick: leave }));
    page.replaceChildren(root);
    return { destroy: () => root.remove() };
  }
  const { files, title } = live, bench = new Bench(files), { path, settings } = startIn(start);
  const news = element("p", "live-news"), choices = element("div", "live-choices"), place = element("div", "live-place");
  news.setAttribute("role", "status");
  page.replaceChildren(element("div", "live wa-dark", element("div", "live-bar", news, choices), place));
  let last = "";
  const say = () => {
    const { connected, unsent, conflicts, refused } = live;
    const now = !connected ? "Not connected. What you change is kept here until the program runs again." : [...refused].map(([one, why]) => `${one} isn't saved: ${why}.`).join(" ") || (unsent.some((one) => !conflicts.has(one)) ? "Saving…" : last || "Connected. Changes in the folder appear here by themselves.");
    // Said once, also to people who can't see it.
    if (news.textContent !== now) news.textContent = now;
    const wanted = [...conflicts].join("\n");
    if (choices.dataset.for === wanted) return;
    choices.dataset.for = wanted;
    choices.replaceChildren(...[...conflicts].map((one) => element("p", "live-choice", `${one} was changed here and in the folder at the same time.`,
      button({ label: "Keep mine", onClick: () => live.choose(one, "mine") }), button({ label: "Take the folder's", onClick: () => live.choose(one, "theirs") }))));
  };
  live.on("state", say);
  live.on("received", (paths) => {
    last = `${paths.length > 3 ? `${paths.length} files` : paths.join(", ")} came in at ${new Date().toLocaleTimeString()}.`;
    bench.emit("again", undefined);
  });
  say();

  const project: Project = { project: 1, title, names: "files", files: files.paths.map((one) => ({ id: one, title: one.slice(one.lastIndexOf("/") + 1), path: one })) };
  if (project.files.length === 0) {
    news.textContent = "There are no files of a game in this folder yet. Load this page again when there are.";
    return { destroy: () => live.destroy() };
  }
  const isThere = files.paths.includes(path);
  if (isThere) bench.starts.set(path, settings);
  const workspace = mountWorkspace(place, {
    project, files, remember: `live ${title}`, load: ({ path }) => files.open(path!), ...(isThere && { open: path }),
    kinds: [notebooks({ store: await browserStore(`live ${title}`), bench }), ...code(bench), scenes(bench)],
    home: { label: "Playground", onClick: leave },
  });
  if (isThere && path.endsWith(".scene")) bench.ask(path);
  else if (path !== "" && !isThere) {
    last = `There is no ${path} in this folder.`;
    say();
  }
  const warn = (event: BeforeUnloadEvent) => { if (live.unsent.length > 0) event.preventDefault(); };
  addEventListener("beforeunload", warn);
  return {
    destroy() {
      removeEventListener("beforeunload", warn);
      void live.send().finally(() => live.destroy());
      workspace.destroy();
    },
  };
}
