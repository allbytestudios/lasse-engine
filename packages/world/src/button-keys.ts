import { pathOf } from "./look";
import { Button } from "./interface";
import type { World } from "./world";

/**
 * Lets people use the buttons of a game without a mouse: each has a real one of the browser in the same place, which can't be seen until the keyboard is on it. A screen reader reads
 * them too. They send a tap to the same place as a finger would, so a recording has it too.
 */
export class ButtonKeys {
  private readonly over = document.createElement("div");
  private readonly made = new Map<Button, HTMLButtonElement>();
  private shown = "";

  constructor(private readonly canvas: HTMLCanvasElement, private readonly world: World, private readonly tap: (at: { x: number; y: number }) => void) {
    this.over.className = "game-buttons";
    Object.assign(this.over.style, { position: "absolute", overflow: "hidden", pointerEvents: "none" });
    canvas.after(this.over);
  }

  /** Call it for every frame. It does nothing while nothing changes. */
  draw(): void {
    const { canvas: { offsetLeft, offsetTop, clientLeft, clientTop, clientWidth, clientHeight }, world } = this, { screen, view: { x, y, zoom } } = world;
    const size = Math.min(clientWidth / screen.width, clientHeight / screen.height), width = screen.width * size, height = screen.height * size;
    const buttons = ["loading", "talk", "story"].includes(world.keysOf) ? [] : world.interface.flatMap(({ node, ...place }) => (node instanceof Button ? [{ node, ...place }] : []));
    const now = JSON.stringify([offsetLeft, offsetTop, width, height, x, y, zoom, buttons.map(({ node, ...place }) => [node.id, node.text, node.enabled, node.width, node.height, place])]);
    if (now === this.shown) return;
    this.shown = now;
    Object.assign(this.over.style, { left: `${offsetLeft + clientLeft + (clientWidth - width) / 2}px`, top: `${offsetTop + clientTop + (clientHeight - height) / 2}px`, width: `${width}px`, height: `${height}px` });
    for (const [node, button] of this.made) {
      if (buttons.some((one) => one.node === node)) continue;
      button.remove();
      this.made.delete(node);
    }
    for (const { node, ...place } of buttons) {
      let button = this.made.get(node);
      if (!button) this.made.set(node, (button = this.create(node)));
      const wide = node.width * place.scale * zoom * size, high = node.height * place.scale * zoom * size;
      const left = ((place.x - x) * zoom + screen.width / 2) * size - wide / 2, top = ((place.y - y) * zoom + screen.height / 2) * size - high / 2;
      // A disabled one would lose the keyboard, which then is nowhere.
      button.setAttribute("aria-disabled", String(!node.enabled));
      button.setAttribute("aria-label", node.text || pathOf(node));
      Object.assign(button.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${high}px`, transform: place.turn === 0 ? "" : `rotate(${place.turn}deg)` });
    }
  }

  destroy(): void { this.over.remove(); }

  private create(node: Button): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    Object.assign(button.style, { position: "absolute", boxSizing: "border-box", margin: "0", padding: "0", border: "0", background: "none", borderRadius: "8px", outline: "none" });
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) button.style.outline = "3px solid #ffd166"; });
    button.addEventListener("blur", () => (button.style.outline = "none"));
    // Enter and Space are for this button now, and not also for whatever the game does with them.
    for (const what of ["keydown", "keyup"] as const) button.addEventListener(what, (event) => { if ((event.key === "Enter" || event.key === " ") && !event.ctrlKey && !event.metaKey) event.stopPropagation(); });
    button.addEventListener("click", () => {
      const { screen, view: { x, y, zoom } } = this.world, place = this.world.interface.find((one) => one.node.id === node.id);
      if (place) this.tap({ x: (place.x - x) * zoom + screen.width / 2, y: (place.y - y) * zoom + screen.height / 2 });
    });
    this.over.append(button);
    return button;
  }
}
