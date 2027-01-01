import { mountNotebook, type NotebookOptions } from "@lasse-engine/notebook/src/view";
import { NotebookText } from "lucide";
import type { Bench } from "./bench";
import type { Kind } from "./kinds";
import { seenFrom } from "./project";
import { scenesIn } from "./scenes";

/** Notebooks as tabs. The options are those of a notebook on its own, except for what the frame does itself. With `bench`, their programs can show scenes, and their tests find the project's files. */
export function notebooks({ bench, ...options }: Omit<NotebookOptions, "at" | "onOpen" | "hasFile" | "onProgress" | "scenes"> & { bench?: Bench } = {}): Kind {
  return {
    name: "notebook", ending: ".jnote", icon: NotebookText,
    open: (place, source, { file, at, openFile, openBeside, hasFile, onProgress }) =>
      mountNotebook(place, source, {
        ...(bench && { scenes: scenesIn(bench, file.path!, openFile), file: (path) => {
          const there = seenFrom(file.path!, path, bench.files.paths);
          return there === undefined ? undefined : bench.files.open(there);
        } }), ...options, ...(at !== undefined && { at }), onProgress, hasFile, // Another notebook takes its place. What a lesson is about opens next to it.
        onOpen: (path, name) => void (path.endsWith(".jnote") ? openFile(path, name) : openBeside(path, name)) }),
  };
}
