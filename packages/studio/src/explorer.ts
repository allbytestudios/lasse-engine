import type {} from "@awesome.me/webawesome/dist/events/selection-change.js";
import "@awesome.me/webawesome/dist/components/tree/tree.js";
import "@awesome.me/webawesome/dist/components/tree-item/tree-item.js";
import type { SourceFile } from "@lasse-engine/games/sources";
import { FileCode, Folder, Lock } from "lucide";
import { element, icon } from "./ui";

/** The tree of files and folders. */
export function createExplorer(files: SourceFile[], onOpen: (path: string) => void) {
  const tree = element("wa-tree");
  tree.selection = "leaf";
  const folders = new Map<string, HTMLElement>([["", tree]]);
  const items = new Map<string, HTMLElementTagNameMap["wa-tree-item"]>();

  const folder = (path: string): HTMLElement => {
    const known = folders.get(path);
    if (known) return known;
    const cut = path.lastIndexOf("/");
    const item = element("wa-tree-item", "", icon(Folder), path.slice(cut + 1));
    item.expanded = true;
    folder(path.slice(0, Math.max(0, cut))).append(item);
    folders.set(path, item);
    return item;
  };

  for (const { path, editable } of files) {
    const cut = path.lastIndexOf("/");
    const item = element("wa-tree-item", "", icon(FileCode), path.slice(cut + 1));
    if (!editable) item.append(icon(Lock, "read-only"));
    item.addEventListener("click", (event) => {
      event.stopPropagation();
      onOpen(path);
    });
    folder(path.slice(0, Math.max(0, cut))).append(item);
    items.set(path, item);
  }
  // The keyboard selects without a click.
  tree.addEventListener("wa-selection-change", (event) => {
    const path = [...items].find(([, item]) => item === event.detail.selection[0])?.[0];
    if (path) onOpen(path);
  });

  return {
    node: tree,
    select(path: string) {
      for (const [key, item] of items) item.selected = key === path;
    },
  };
}
