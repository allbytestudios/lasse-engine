// A page for trying a notebook: the dummy one, or a file from this computer. It only shows files, and never sends them anywhere.
import { browserStore, wordsFrom } from "@lasse-engine/notebook";
import { mountNotebook, type NotebookView } from "@lasse-engine/notebook/src/view";
import dummy from "./dummy.jnote?raw";

/** Dummy explanations, for the words in the dummy notebook. */
const words = wordsFrom({ const: { title: "const", what: "A dummy text about `const`.", topic: "other.jnote#two" } });

export async function mountNotebookPage(page: HTMLElement): Promise<{ destroy(): void }> {
  const store = await browserStore("playground");
  const picker = Object.assign(document.createElement("input"), { type: "file", accept: ".jnote" });
  const label = document.createElement("label");
  label.append("Open a notebook: ", picker);
  label.style.cssText = "display: block; padding: 8px 20px; color: #d7dae0; font: 14px system-ui, sans-serif;";
  const place = document.createElement("div");
  const node = document.createElement("div");
  node.style.cssText = "height: 100%; overflow: auto; background: #1e222a;";
  node.append(label, place);
  page.replaceChildren(node);

  let view: NotebookView | undefined;
  const events: string[] = [];
  const show = async (source: string) => {
    view?.destroy();
    view = await mountNotebook(place, source, {
      store, words, books: { 205: "Dummies, Part Two" },
      files: { find: (name) => (name === "rules/score.ts" ? name : undefined), open: () => "export let score = 0;", paths: () => ["rules/score.ts"] },
      onProgress: ({ passed, total }) => events.push(`${passed}/${total}`),
      onOpen: (file, name) => events.push(`open ${file} ${name}`),
    });
    Object.assign(window, { notebook: { view, events } }); // for the browser checks
  };
  picker.addEventListener("change", () => void picker.files?.[0]?.text().then(show));
  await show(dummy);
  return { destroy: () => (view?.destroy(), node.remove()) };
}
