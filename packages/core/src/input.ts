import { Emitter } from "./events";

export interface Point {
  x: number;
  y: number;
}

/** Mouse and touch input on one element, reported in the game's own coordinates. */
export class PointerInput extends Emitter<{ tap: Point; /** Where the mouse is, or nothing when it has left. A finger points at nothing. */ point: Point | undefined }> {
  private readonly onClick = (event: MouseEvent) => {
    const at = this.placeOf(event);
    if (at) this.emit("tap", at);
  };
  private readonly onMove = (event: PointerEvent) => { if (event.pointerType !== "touch") this.emit("point", this.placeOf(event)); };
  private readonly onLeave = () => this.emit("point", undefined);

  /** Where that is in the game, or nothing beside its picture. */
  placeOf(event: MouseEvent): Point | undefined {
    const box = this.element.getBoundingClientRect();
    // Where the element has another form than the game, the picture is in the middle of it, as large as it fits.
    const size = Math.min(box.width / this.width, box.height / this.height);
    const x = (event.clientX - box.left - box.width / 2) / size + this.width / 2, y = (event.clientY - box.top - box.height / 2) / size + this.height / 2;
    return x >= 0 && y >= 0 && x <= this.width && y <= this.height ? { x, y } : undefined;
  }

  constructor(
    private readonly element: HTMLElement,
    private readonly width: number,
    private readonly height: number,
  ) {
    super();
    // `click` covers mouse and touch, ignores scrolling, and lets the browser start audio.
    element.addEventListener("click", this.onClick);
    element.addEventListener("pointermove", this.onMove);
    element.addEventListener("pointerleave", this.onLeave);
  }

  destroy(): void {
    this.element.removeEventListener("click", this.onClick);
    this.element.removeEventListener("pointermove", this.onMove);
    this.element.removeEventListener("pointerleave", this.onLeave);
    this.clear();
  }
}
