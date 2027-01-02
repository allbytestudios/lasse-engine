// A main title folds everything up to the next one.
import { element, icon } from "@lasse-engine/studio/src/parts";
import { ChevronRight } from "lucide";
import { remembered } from "./remembered";

export interface Section {
  /** Where its parts go. */
  readonly body: HTMLElement;
  readonly folded: boolean;
  /** How far its tasks are, which shows while it is folded. Empty when it has none. */
  says(text: string): void;
  open(): void;
  /** Folds it if it was folded the last time. Call it when everything is inside and has measured itself. */
  restore(): void;
}

/** Makes `title` fold what follows it. `id` is what the choice is remembered under, on this device. */
export function createSection(page: HTMLElement, title: HTMLElement, id: string): Section {
  const body = element("div", "nb-part"), memory = remembered("lasse:folded", id, 500), state = element("small", "nb-folded");
  const fold = element("button", "nb-section");
  fold.type = "button";
  // A link can't be inside a button, so next to one there is only the arrow.
  if (title.querySelector("a, button")) {
    fold.setAttribute("aria-label", `Section: ${title.textContent}`);
    fold.append(icon(ChevronRight));
    title.prepend(fold);
  } else {
    fold.append(icon(ChevronRight), element("span", "", ...title.childNodes));
    title.append(fold);
  }
  title.append(state);
  page.append(title, body);

  let folded = false;
  const set = (is: boolean) => {
    folded = is;
    fold.setAttribute("aria-expanded", String(!is));
    // The browser's own search still finds what is inside, where it can, and opens it.
    if (is) body.setAttribute("hidden", "until-found");
    else body.removeAttribute("hidden");
    state.hidden = !is;
  };
  const choose = (is: boolean) => {
    if (is === folded) return;
    set(is);
    memory.set(is);
  };
  body.addEventListener("beforematch", () => choose(false));
  fold.addEventListener("click", () => {
    const scroller = scrollerOf(page), top = title.getBoundingClientRect().top;
    const bottom = scroller === document.scrollingElement ? innerHeight : scroller.getBoundingClientRect().bottom;
    // Near the end of a page, less text would pull the title down. Then the page stays as long as what is in view.
    page.style.minHeight = folded ? "" : `${Math.max(0, Math.floor(bottom - page.getBoundingClientRect().top))}px`;
    choose(!folded);
    scroller.scrollTop += title.getBoundingClientRect().top - top;
  });
  set(false);
  return {
    body,
    get folded() { return folded; },
    says(text) { state.textContent = text; },
    open: () => choose(false),
    restore: () => set(memory.on),
  };
}

function scrollerOf(node: HTMLElement): Element {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (parent !== document.body && parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return document.scrollingElement ?? document.documentElement;
}
