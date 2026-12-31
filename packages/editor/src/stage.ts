// A place to look at something enlarged and to drag things in it. Positions are pixels of the pictures.
import { cellBox } from "@lasse-engine/core";
import { button, element } from "@lasse-engine/studio/src/ui";
import type { SheetFile } from "@lasse-engine/world";
import { Maximize, ZoomIn, ZoomOut } from "lucide";
import type { ObjectPicture } from "./objects";
import type { Picture } from "./pictures";
import type { Bounds, Place } from "./shapes";

const MARGIN = 40;
export type ToScreen = (x: number, y: number) => readonly [number, number];
export type OpenPicture = ObjectPicture & { cut: SheetFile; picture: Picture };

/** What happens while the mouse button is down. */
export interface Drag { move(to: Place): void }

export abstract class Stage {
  readonly element: HTMLElement;
  protected readonly canvas = element("canvas", "jq-shape-canvas");
  /** What is in the middle of the view, and how much it is enlarged. Undefined until something is shown. */
  private camera: { x: number; y: number; zoom: number } | undefined;
  private drag: Drag | "view" | undefined;
  private start = { screenX: 0, screenY: 0, x: 0, y: 0, moved: false };
  private readonly resized = new ResizeObserver(() => this.draw());

  constructor(label: string, private readonly onDone: () => void) {
    const { canvas } = this;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    this.element = element("div", "jq-shape-view", canvas, element("div", "jq-sheet-tools",
      button({ icon: ZoomOut, label: "Smaller", iconOnly: true, onClick: () => this.zoomBy(1 / 1.5) }),
      button({ icon: ZoomIn, label: "Larger", iconOnly: true, onClick: () => this.zoomBy(1.5) }),
      button({ icon: Maximize, label: "Show everything", iconOnly: true, onClick: () => this.showAll() })));
    canvas.addEventListener("pointerdown", (event) => this.down(event));
    canvas.addEventListener("pointermove", (event) => this.move(event));
    for (const end of ["pointerup", "pointercancel"] as const) canvas.addEventListener(end, () => this.up());
    canvas.addEventListener("keydown", (event) => this.key(event));
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.zoomBy(event.deltaY < 0 ? 1.2 : 1 / 1.2, this.placeOf(event));
    }, { passive: false });
    this.resized.observe(canvas);
  }

  /** What has to fit in the view at first. */
  protected abstract bounds(): Bounds | undefined;
  protected abstract paint(context: CanvasRenderingContext2D, at: ToScreen, zoom: number): void;
  /** Someone pressed the mouse button here. Without a drag, the view moves along. */
  protected abstract press(place: Place, zoom: number): Drag | undefined;
  /** Someone clicked where nothing is. */
  protected abstract clickNothing(): void;
  protected abstract key(event: KeyboardEvent): void;

  destroy(): void {
    this.resized.disconnect();
  }

  showAll(): void {
    this.camera = undefined;
    this.draw();
  }

  /** The place in the middle of the view. */
  get middle(): Place {
    return [Math.round(this.camera?.x ?? 0), Math.round(this.camera?.y ?? 0)];
  }

  protected placeOf(event: MouseEvent): Place {
    const box = this.canvas.getBoundingClientRect(), { x, y, zoom } = this.camera ?? { x: 0, y: 0, zoom: 1 };
    return [x + (event.clientX - box.left - box.width / 2) / zoom, y + (event.clientY - box.top - box.height / 2) / zoom];
  }

  protected draw(): void {
    const { canvas } = this;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === 0) return;
    if (!this.camera) {
      const bounds = this.bounds();
      if (!bounds) return;
      const { left, top, right, bottom } = bounds;
      const exact = Math.max(0.1, Math.min((width - MARGIN * 2) / Math.max(1, right - left), (height - MARGIN * 2) / Math.max(1, bottom - top), 12));
      this.camera = { x: (left + right) / 2, y: (top + bottom) / 2, zoom: exact >= 1 ? Math.floor(exact) : exact };
    }
    const { x: middleX, y: middleY, zoom } = this.camera;
    const ratio = devicePixelRatio;
    const pixels = [Math.round(width * ratio), Math.round(height * ratio)] as const;
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) [canvas.width, canvas.height] = pixels;
    const context = canvas.getContext("2d")!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    this.paint(context, (x, y) => [width / 2 + (x - middleX) * zoom, height / 2 + (y - middleY) * zoom], zoom);
  }

  protected paintPicture(context: CanvasRenderingContext2D, { x, y, scale, turn = 0, alpha = 1, stretch: [wide, high] = [1, 1], tint, cell, mirrored, cut, picture }: OpenPicture, at: ToScreen, zoom: number): void {
    const box = cellBox(picture.image, cut, cell);
    const [feetX, feetY] = cut.feet ?? [box.width / 2, box.height / 2];
    context.save();
    context.translate(...at(x, y));
    context.rotate((turn * Math.PI) / 180);
    context.scale(zoom * scale * wide * (mirrored ? -1 : 1), zoom * scale * high);
    context.globalAlpha = Math.min(1, Math.max(0, alpha));
    context.imageSmoothingEnabled = cut.smooth ?? true;
    if (tint) context.drawImage(tinted(picture.image, box, tint), -feetX, -feetY);
    else context.drawImage(picture.image, box.x, box.y, box.width, box.height, -feetX, -feetY, box.width, box.height);
    context.restore();
  }

  private zoomBy(times: number, around?: Place): void {
    if (!this.camera) return;
    const { x, y, zoom } = this.camera;
    const next = Math.min(40, Math.max(0.1, zoom * times));
    const [ax, ay] = around ?? [x, y];
    // The place under the pointer stays where it is.
    this.camera = { x: ax + ((x - ax) * zoom) / next, y: ay + ((y - ay) * zoom) / next, zoom: next };
    this.draw();
  }

  private down(event: PointerEvent): void {
    if (event.button !== 0 || !this.camera) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.start = { screenX: event.clientX, screenY: event.clientY, x: this.camera.x, y: this.camera.y, moved: false };
    this.drag = this.press(this.placeOf(event), this.camera.zoom) ?? "view";
    this.draw();
  }

  private move(event: PointerEvent): void {
    const { drag, camera, start } = this;
    if (!drag || !camera) return;
    const dx = event.clientX - start.screenX, dy = event.clientY - start.screenY;
    // A click shakes a little. That shouldn't move anything.
    start.moved ||= Math.hypot(dx, dy) > 3;
    if (!start.moved) return;
    if (drag !== "view") return drag.move(this.placeOf(event));
    this.camera = { ...camera, x: start.x - dx / camera.zoom, y: start.y - dy / camera.zoom };
    this.draw();
  }

  private up(): void {
    const { drag } = this;
    if (!drag) return;
    this.drag = undefined;
    if (drag === "view" && !this.start.moved) this.clickNothing();
    this.onDone();
  }
}

/** A frame of a picture, multiplied with a color. Only the last ones are kept. */
function tinted(image: HTMLCanvasElement, { x, y, width, height }: { x: number; y: number; width: number; height: number }, color: string): HTMLCanvasElement {
  const known = tints.get(image) ?? new Map<string, HTMLCanvasElement>(), key = [x, y, width, height, color].join(" ");
  tints.set(image, known);
  let made = known.get(key);
  if (made) return made;
  made = Object.assign(document.createElement("canvas"), { width, height });
  const context = made.getContext("2d")!, draw = () => context.drawImage(image, x, y, width, height, 0, 0, width, height);
  draw();
  context.globalCompositeOperation = "multiply";
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  // Only where the picture is.
  context.globalCompositeOperation = "destination-in";
  draw();
  if (known.size >= 8) known.clear();
  known.set(key, made);
  return made;
}
const tints = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();

/** How far an arrow key goes: one pixel, or ten with Shift. Undefined for other keys. */
export function arrowStep(event: KeyboardEvent): Place | undefined {
  const far = event.shiftKey ? 10 : 1;
  const steps: Record<string, Place> = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] };
  return steps[event.key];
}
