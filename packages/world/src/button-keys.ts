import { Grid, type Square } from "./board";
import { pathOf } from "./look";
import { Button, outOf, type Placed } from "./interface";
import type { AnyNode } from "./nodes";
import type { World } from "./world";

/**
 * Lets people use the buttons of a game, and the squares of a board that can be chosen, without a mouse: each has a real one of the browser in the same place, which can't be seen until the keyboard is on it. A screen reader reads
 * them too. They send a tap to the same place as a finger would, so a recording has it too.
 */
interface Target { key: string; label: string; on: boolean; x: number; y: number; width: number; height: number; scale: number; turn: number }

/** What a square is called: where it is, and what is on it. */
const nameOf = (grid: Grid, square: Square) => [`Column ${square[0] + 1}, row ${square[1] + 1}`, ...grid.nodesOn(square).filter(({ visible }) => visible).map(({ name }) => name), ...grid.marks.flatMap(({ squares, text }) => (text !== undefined && squares.some((one) => one.join() === square.join()) ? [text] : []))].join(", ");

export class ButtonKeys {
  private readonly over = document.createElement("div");
  private readonly made = new Map<string, HTMLButtonElement>();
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
    const targets = this.targets();
    const now = JSON.stringify([offsetLeft, offsetTop, width, height, x, y, zoom, targets]);
    if (now === this.shown) return;
    this.shown = now;
    Object.assign(this.over.style, { left: `${offsetLeft + clientLeft + (clientWidth - width) / 2}px`, top: `${offsetTop + clientTop + (clientHeight - height) / 2}px`, width: `${width}px`, height: `${height}px` });
    for (const [key, button] of this.made) {
      if (targets.some((one) => one.key === key)) continue;
      button.remove();
      this.made.delete(key);
    }
    for (const { key, label, on, ...place } of targets) {
      let button = this.made.get(key);
      if (!button) this.made.set(key, (button = this.create(key)));
      const wide = place.width * place.scale * zoom * size, high = place.height * place.scale * zoom * size;
      const left = ((place.x - x) * zoom + screen.width / 2) * size - wide / 2, top = ((place.y - y) * zoom + screen.height / 2) * size - high / 2;
      // A disabled one would lose the keyboard, which then is nowhere.
      button.setAttribute("aria-disabled", String(!on));
      button.setAttribute("aria-label", label);
      Object.assign(button.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${high}px`, transform: place.turn === 0 ? "" : `rotate(${place.turn}deg)` });
    }
  }

  destroy(): void { this.over.remove(); }

  /** Everything that can be tapped now. */
  private targets(): Target[] {
    const { world } = this;
    return world.interface.flatMap((placed): Target[] => {
      const { node, ...place }: Omit<Placed, "node"> & { node: AnyNode } = placed;
      if (node instanceof Button && world.hears(node)) return [{ key: String(node.id), label: node.label || pathOf(node), on: node.enabled, width: node.width, height: node.height, ...place }];
      if (!(node instanceof Grid)) return [];
      return node.choices.flatMap((square) => (world.spotOn(node, square) ? [{ key: `${node.id} ${square.join()}`, label: nameOf(node, square), on: true, width: node.cell[0], height: node.cell[1], ...place, ...outOf(place, node.placeOf(square)) }] : []));
    });
  }

  private create(key: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    Object.assign(button.style, { position: "absolute", boxSizing: "border-box", margin: "0", padding: "0", border: "0", background: "none", borderRadius: "8px", outline: "none" });
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) button.style.outline = "3px solid #ffd166"; });
    button.addEventListener("blur", () => (button.style.outline = "none"));
    // Enter and Space are for this button now, and not also for whatever the game does with them.
    for (const what of ["keydown", "keyup"] as const) button.addEventListener(what, (event) => { if ((event.key === "Enter" || event.key === " ") && !event.ctrlKey && !event.metaKey) event.stopPropagation(); });
    button.addEventListener("click", () => {
      const { screen, view: { x, y, zoom } } = this.world, place = this.targets().find((one) => one.key === key);
      if (place) this.tap({ x: (place.x - x) * zoom + screen.width / 2, y: (place.y - y) * zoom + screen.height / 2 });
    });
    this.over.append(button);
    return button;
  }
}
