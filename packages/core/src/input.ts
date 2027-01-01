import { Emitter } from "./events";

export interface Point {
  x: number;
  y: number;
}

/** Mouse and touch input on one element, reported in the game's own coordinates. */
export class PointerInput extends Emitter<{ tap: Point }> {
  private readonly onClick = (event: MouseEvent) => {
    const box = this.element.getBoundingClientRect();
    // Where the element has another form than the game, the picture is in the middle of it, as large as it fits.
    const size = Math.min(box.width / this.width, box.height / this.height);
    const x = (event.clientX - box.left - box.width / 2) / size + this.width / 2, y = (event.clientY - box.top - box.height / 2) / size + this.height / 2;
    if (x >= 0 && y >= 0 && x <= this.width && y <= this.height) this.emit("tap", { x, y });
  };

  constructor(
    private readonly element: HTMLElement,
    private readonly width: number,
    private readonly height: number,
  ) {
    super();
    // `click` covers mouse and touch, ignores scrolling, and lets the browser start audio.
    element.addEventListener("click", this.onClick);
  }

  destroy(): void {
    this.element.removeEventListener("click", this.onClick);
    this.clear();
  }
}
