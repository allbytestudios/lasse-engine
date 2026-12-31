// A sheet, enlarged, with the lines where it is cut. Either to mark the feet, or to pick frames.
import { cellBox, cellSize } from "@lasse-engine/core";
import { button, element } from "@lasse-engine/studio/src/ui";
import type { SheetFile } from "@lasse-engine/world";
import { ZoomIn, ZoomOut } from "lucide";
import type { Picture } from "./pictures";

/** More pixels than this each way, and browsers stop drawing. */
const LARGEST = 8192;
const ZOOMS = [0.1, 0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16];

export interface SheetViewOptions {
  label: string;
  /** Called with a point of a frame, in pixels from its top left corner. */
  onFeet?(feet: [number, number]): void;
  /** Called with all cells that were picked since the button went down. */
  onPick?(cells: number[]): void;
  /** The button was let go. */
  onDone(): void;
}

export interface SheetLook {
  sheet: SheetFile;
  picture: Picture;
  /** Cells that are used, and the one that is showing now. */
  used?: ReadonlySet<number>;
  current?: number;
}

export class SheetView {
  readonly element: HTMLElement;
  private readonly canvas = element("canvas", "jq-sheet-canvas");
  private readonly holder: HTMLElement;
  private look: SheetLook | undefined;
  private zoom: number | undefined;
  private picked: number[] | undefined;
  private marking = false;
  /** The cell that the arrow keys are at. */
  private cursor = 0;
  private readonly resized = new ResizeObserver(() => this.draw());

  constructor(private readonly options: SheetViewOptions) {
    this.holder = element("div", "jq-sheet-holder", this.canvas);
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", options.label);
    const tools = element("div", "jq-sheet-tools",
      button({ icon: ZoomOut, label: "Smaller", iconOnly: true, onClick: () => this.zoomBy(-1) }),
      button({ icon: ZoomIn, label: "Larger", iconOnly: true, onClick: () => this.zoomBy(1) }));
    this.element = element("div", "jq-sheet-view", this.holder, tools);
    this.canvas.addEventListener("pointerdown", (event) => this.press(event));
    this.canvas.addEventListener("pointermove", (event) => this.drag(event));
    for (const end of ["pointerup", "pointercancel"] as const) this.canvas.addEventListener(end, () => this.release());
    this.canvas.addEventListener("keydown", (event) => this.key(event));
    this.canvas.addEventListener("focus", () => this.draw());
    this.canvas.addEventListener("blur", () => this.draw());
    this.resized.observe(this.holder);
  }

  show(look: SheetLook): void {
    if (look.picture !== this.look?.picture) {
      this.zoom = undefined;
      this.cursor = 0;
    }
    this.look = look;
    this.draw();
  }

  destroy(): void {
    this.resized.disconnect();
  }

  private get scale(): number {
    const { width, height } = this.look!.picture.image;
    const most = LARGEST / Math.max(width, height) / devicePixelRatio;
    if (this.zoom !== undefined) return Math.min(this.zoom, most);
    const fits = Math.min((this.holder.clientWidth - 24) / width, (this.holder.clientHeight - 24) / height, 8);
    return Math.min(fits >= 1 ? Math.floor(fits) : Math.max(fits, 0.05), most);
  }

  private zoomBy(steps: 1 | -1): void {
    if (!this.look) return;
    const now = this.scale;
    this.zoom = (steps > 0 ? ZOOMS.find((zoom) => zoom > now) : ZOOMS.filter((zoom) => zoom < now).at(-1)) ?? now;
    this.draw();
  }

  private draw(): void {
    if (!this.look || this.holder.clientWidth === 0) return;
    const { sheet, picture: { image }, used, current } = this.look;
    const { scale } = this, ratio = devicePixelRatio;
    const { canvas } = this;
    canvas.width = Math.round(image.width * scale * ratio);
    canvas.height = Math.round(image.height * scale * ratio);
    canvas.style.width = `${canvas.width / ratio}px`;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingEnabled = sheet.smooth ?? true;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.scale(ratio, ratio);

    const cells = (sheet.columns ?? 1) * (sheet.rows ?? 1);
    const size = cellSize(image, sheet);
    const readable = Math.min(size.width, size.height) * scale >= 26;
    context.font = "11px ui-monospace, Consolas, monospace";
    context.textBaseline = "top";
    for (let cell = 0; cell < cells; cell++) {
      const box = cellBox(image, sheet, cell);
      const [x, y, width, height] = [box.x, box.y, box.width, box.height].map((value) => value * scale) as [number, number, number, number];
      if (used?.has(cell)) {
        context.fillStyle = "#4ecdc41f";
        context.fillRect(x, y, width, height);
      }
      context.strokeStyle = "#7f9bd4aa";
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
      if (readable) {
        const label = String(cell);
        context.fillStyle = "#0d1628cc";
        context.fillRect(x + 1, y + 1, context.measureText(label).width + 6, 14);
        context.fillStyle = "#dbe6ff";
        context.fillText(label, x + 4, y + 3);
      }
      if (this.options.onFeet) drawCross(context, x + (sheet.feet?.[0] ?? box.width / 2) * scale, y + (sheet.feet?.[1] ?? box.height / 2) * scale);
    }
    if (current !== undefined) this.outline(context, current, "#ffd166");
    if (this.options.onPick && document.activeElement === canvas && canvas.matches(":focus-visible")) this.outline(context, this.cursor, "#ffffff");
  }

  private outline(context: CanvasRenderingContext2D, cell: number, color: string): void {
    const { sheet, picture } = this.look!;
    const box = cellBox(picture.image, sheet, cell), { scale } = this;
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.strokeRect(box.x * scale + 1, box.y * scale + 1, box.width * scale - 2, box.height * scale - 2);
  }

  /** The cell under the pointer, and where in it. */
  private at(event: PointerEvent): { cell: number; x: number; y: number } | undefined {
    const { sheet, picture: { image } } = this.look!;
    const { columns = 1, rows = 1, margin = 0, gap = 0 } = sheet;
    const box = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * image.width - margin, y = ((event.clientY - box.top) / box.height) * image.height - margin;
    const size = cellSize(image, sheet);
    const column = Math.floor(x / (size.width + gap)), row = Math.floor(y / (size.height + gap));
    if (column < 0 || row < 0 || column >= columns || row >= rows) return undefined;
    return { cell: row * columns + column, x: x - column * (size.width + gap), y: y - row * (size.height + gap) };
  }

  private press(event: PointerEvent): void {
    if (event.button !== 0 || !this.look) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.marking = true;
    this.picked = [];
    this.drag(event);
  }

  private drag(event: PointerEvent): void {
    if (!this.marking) return;
    const at = this.at(event);
    if (!at) return;
    const { onFeet, onPick } = this.options;
    onFeet?.([Math.round(at.x), Math.round(at.y)]);
    if (onPick && this.picked!.at(-1) !== at.cell) {
      this.picked!.push(at.cell);
      onPick([...this.picked!]);
    }
  }

  private release(): void {
    if (!this.marking) return;
    this.marking = false;
    this.options.onDone();
  }

  private key(event: KeyboardEvent): void {
    if (!this.look || event.ctrlKey || event.metaKey || event.altKey) return;
    const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = steps[event.key];
    const { sheet, picture } = this.look;
    const { onFeet, onPick } = this.options;
    if (step) {
      event.preventDefault();
      if (onFeet) {
        const { width, height } = cellSize(picture.image, sheet);
        const [x, y] = sheet.feet ?? [Math.round(width / 2), Math.round(height / 2)];
        onFeet([x + step[0], y + step[1]]);
      } else {
        const { columns = 1, rows = 1 } = sheet;
        const column = (this.cursor % columns) + step[0], row = Math.floor(this.cursor / columns) + step[1];
        if (column >= 0 && row >= 0 && column < columns && row < rows) this.cursor = row * columns + column;
        this.draw();
      }
    } else if (onPick && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
      onPick([this.cursor]);
      this.options.onDone();
    }
  }
}

function drawCross(context: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [color, width] of [["#0d1628", 3], ["#ff6b6b", 1]] as const) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x - 6, y);
    context.lineTo(x + 6, y);
    context.moveTo(x, y - 6);
    context.lineTo(x, y + 6);
    context.stroke();
  }
}
