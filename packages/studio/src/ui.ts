// The studio's building blocks: Web Awesome components, Lucide icons and one dark theme.
import "@awesome.me/webawesome/dist/styles/themes/default.css";
import "@awesome.me/webawesome/dist/components/button/button.js";
import "@awesome.me/webawesome/dist/components/dialog/dialog.js";
import type WaButton from "@awesome.me/webawesome/dist/components/button/button.js";
import { CircleCheck, createElement, type IconNode } from "lucide";
import { keys } from "./keys";
import "./studio.css";

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...content: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...content);
  return node;
}

/**
 * For news that redraws what is in `node`. While someone holds a button or a finger down in it, that waits: a click only counts when what was pressed is still there.
 */
export function onceReleased(node: HTMLElement, draw: () => void): () => void {
  let held = false, late = false, timer: ReturnType<typeof setTimeout> | undefined;
  node.addEventListener("pointerdown", ({ button }) => {
    if (button !== 0) return;
    clearTimeout(timer);
    held = true;
    const end = () => {
      removeEventListener("pointerup", end, true);
      removeEventListener("pointercancel", end, true);
      clearTimeout(timer);
      // The click comes a moment after the release.
      timer = setTimeout(() => {
        held = false;
        if (late) draw();
        late = false;
      }, 50);
    };
    addEventListener("pointerup", end, true);
    addEventListener("pointercancel", end, true);
  }, true);
  return () => {
    if (held) late = true;
    else draw();
  };
}

export function icon(node: IconNode, label?: string): SVGElement {
  const svg = createElement(node, { width: 16, height: 16 });
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  return svg;
}

/** The sign for "this works", the same everywhere: a green circle with a check, and a green edge from `.jq-cleared`. */
export const clearedSign = () => element("span", "jq-cleared-sign", icon(CircleCheck), "Cleared");

interface ButtonOptions {
  icon: IconNode;
  label: string;
  /** Shown on hover, with any keyboard shortcut. Defaults to the label. */
  hint?: string;
  iconOnly?: boolean;
  variant?: WaButton["variant"];
  onClick(): void;
}

export function button({ icon: node, label, hint, iconOnly, variant = "neutral", onClick }: ButtonOptions): WaButton {
  const item = element("wa-button");
  item.size = "s";
  item.variant = variant;
  item.appearance = iconOnly ? "plain" : "filled";
  item.title = keys(hint ?? label);
  if (iconOnly) {
    item.append(icon(node, label));
  } else {
    const start = icon(node);
    start.setAttribute("slot", "start");
    item.append(start, label);
  }
  item.addEventListener("click", onClick);
  return item;
}

/** Asks a question with a few possible answers. Cancelling or closing the dialog gives undefined. */
export function choose<T extends string>(
  parent: HTMLElement,
  title: string,
  text: string,
  answers: { value: T; label: string; variant: WaButton["variant"] }[],
): Promise<T | undefined> {
  return new Promise((resolve) => {
    const dialog = element("wa-dialog", "", text);
    dialog.label = title;
    let chosen: T | undefined;
    const add = (label: string, variant: WaButton["variant"], value?: T) => {
      const item = element("wa-button", "", label);
      item.slot = "footer";
      item.variant = variant;
      item.addEventListener("click", () => {
        chosen = value;
        dialog.open = false;
      });
      dialog.append(item);
    };
    add("Cancel", "neutral");
    for (const { label, variant, value } of answers) add(label, variant, value);
    dialog.addEventListener("wa-after-hide", (event) => {
      if (event.target !== dialog) return;
      dialog.remove();
      resolve(chosen);
    });
    parent.append(dialog);
    dialog.open = true;
  });
}
