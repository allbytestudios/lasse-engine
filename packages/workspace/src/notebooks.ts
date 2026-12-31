import { mountNotebook, type NotebookOptions } from "@jacquard-engine/notebook/src/view";
import { NotebookText } from "lucide";
import type { Kind } from "./kinds";

/** Notebooks as tabs. The options are those of a notebook on its own, except for what the frame does itself. */
export function notebooks(options: Omit<NotebookOptions, "at" | "onOpen" | "hasFile" | "onProgress"> = {}): Kind {
  return {
    name: "notebook", ending: ".jnote", icon: NotebookText,
    open: (place, source, { at, openFile, hasFile, onProgress }) =>
      mountNotebook(place, source, { ...options, ...(at !== undefined && { at }), onProgress, hasFile, onOpen: (file, name) => void openFile(file, name) }),
  };
}
