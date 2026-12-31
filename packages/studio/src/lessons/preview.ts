import { showDrafts } from "@lasse-engine/lessons";

const KEY = "jacquard:preview";
let previewing = false;

/** Whether this page shows lessons that aren't released yet. Then every book is open too, without touching anyone's progress. */
export const isPreviewing = () => previewing;

/**
 * Reads the preview switch. `?preview=on` in the address turns it on and `?preview=off` turns it off, and this browser remembers
 * it. Call it before anything else looks at the lessons. It hides unfinished work but doesn't protect it: anyone who knows the
 * address can turn it on.
 */
export function openPreview(): boolean {
  const asked = new URLSearchParams(location.search).get("preview");
  previewing = asked === "on";
  try {
    if (asked === "on") localStorage.setItem(KEY, "on");
    else if (asked === "off") localStorage.removeItem(KEY);
    else previewing = localStorage.getItem(KEY) === "on";
  } catch { /* Storage is blocked: then it only works on a page with ?preview=on. */ }
  if (previewing) showDrafts();
  return previewing;
}
