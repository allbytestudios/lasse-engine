import { mountNotebook, type NotebookOptions } from "@lasse-engine/notebook/src/view";
import { NotebookText } from "lucide";
import type { Bench } from "./bench";
import type { Kind } from "./kinds";
import { scenesIn } from "./scenes";

/** Notebooks as tabs. The options are those of a notebook on its own, except for what the frame does itself. With `bench`, their programs can show scenes, and their tests find the project's files. */
export function notebooks({ bench, ...options }: Omit<NotebookOptions, "at" | "onOpen" | "hasFile" | "onProgress" | "scenes" | "files"> & { bench?: Bench } = {}): Kind {
  return {
    name: "notebook", ending: ".jnote", icon: NotebookText,
    fresh: (name) => `---\njnote: 1\nid: my-${crypto.randomUUID().slice(0, 8)}\ntitle: ${name}\n---\n\n\`\`\`ts\n\n\`\`\`\n`,
    async open(place, source, { file, at, openFile, openBeside, hasFile, onProgress }) {
      let path = file.path!;
      const view = await mountNotebook(place, source, {
        ...(bench && { scenes: scenesIn(bench, () => path, openFile), files: {
          // A lesson keeps its own names for files, wherever someone has moved them.
          find: (name) => bench.files.find(name, path, { first: true }), open: (name) => bench.files.open(name), paths: () => bench.files.paths,
        } }), ...options, ...(at !== undefined && { at }), onProgress, hasFile,
        // Another notebook takes its place. What a lesson is about opens next to it.
        onOpen: (to, name) => void (to.endsWith(".jnote") ? openFile(to, name) : openBeside(to, name)),
      });
      return { goTo: (name) => view.goTo(name), moved: ({ path: to }) => void (path = to!), destroy: () => view.destroy() };
    },
  };
}
