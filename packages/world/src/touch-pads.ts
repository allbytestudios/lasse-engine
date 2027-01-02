// Draws the places for the thumbs beside or below the picture of a game, and tells which actions they hold.
import { layoutFor, meantBy, type Touch, type TouchFile } from "./touch";

interface Hands { touch(finger: string, actions: readonly string[], more?: { moves?: boolean; lifted?: boolean }): void; isDown(action: string): boolean }
const WIDEST = { move: 280, button: 170 };
const ARROWS = { left: "M14 5l-8 7 8 7z", right: "M10 5l8 7-8 7z", up: "M5 14l7-8 7 8z", down: "M5 10l7 8 7-8z" };

function part(style: Partial<CSSStyleDeclaration>, ...children: (Node | string)[]): HTMLDivElement {
  const made = document.createElement("div");
  Object.assign(made.style, style);
  made.append(...children);
  return made;
}
function arrow(way: keyof typeof ARROWS, style: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  Object.assign(svg.style, { width: "36px", height: "36px", display: "block" });
  path.setAttribute("d", ARROWS[way]);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return part({ position: "absolute", transform: "translate(-50%, -50%)", ...style }, svg);
}

export class TouchPads {
  private readonly over: HTMLDivElement;
  private readonly moving: HTMLDivElement | undefined;
  private readonly pressing: HTMLDivElement;
  /** What lights up while its action is held. */
  private readonly lit = new Map<HTMLElement, string>();
  private readonly watch: ResizeObserver;
  /** How the host was. */
  private before: Partial<Record<"position" | "boxSizing" | "paddingBottom" | "paddingInline", string>> = {};
  private readonly beforeWidth: string;
  private shown = false;
  /** Something changed, so the next frame lays everything out again. Doing it while the browser measures would measure again and again, which it reports as a mistake. */
  private late = false;

  constructor(private readonly host: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly ratio: number, file: Required<TouchFile>, private readonly keys: Hands, private readonly look: Touch) {
    const { position, boxSizing, paddingBottom, paddingInline } = host.style;
    this.before = { position, boxSizing, paddingBottom, paddingInline };
    this.beforeWidth = canvas.style.maxWidth;
    const pad = { position: "relative", boxSizing: "border-box", border: "2px solid #ffffff59", background: "#33415e", color: "#ffffff", touchAction: "none", overflow: "hidden" } as const;
    if (file.move.length > 0) {
      const four = file.move.length === 4, [left, right, up, down] = file.move as [string, string, string, string];
      const ways: [keyof typeof ARROWS, string, Partial<CSSStyleDeclaration>][] = [["left", left, { left: four ? "17%" : "25%", top: "50%" }], ["right", right, { left: four ? "83%" : "75%", top: "50%" }], ...(four ? [["up", up, { left: "50%", top: "17%" }], ["down", down, { left: "50%", top: "83%" }]] as [keyof typeof ARROWS, string, Partial<CSSStyleDeclaration>][] : [])];
      const arrows = ways.map(([way, action, style]) => {
        const made = arrow(way, style);
        this.lit.set(made, action);
        return made;
      });
      this.moving = part({ ...pad, ...(four ? { height: "100%", maxWidth: "100%", aspectRatio: "1", borderRadius: "50%" } : { width: "100%", height: "100%", maxWidth: `${WIDEST.move}px`, maxHeight: `${WIDEST.button}px`, borderRadius: "16px" }) }, ...(four ? [] : [part({ position: "absolute", left: "50%", top: "20%", bottom: "20%", width: "2px", background: "#ffffff26" })]), ...arrows);
      this.follow(this.moving, "move", (event) => {
        const box = this.moving!.getBoundingClientRect();
        return meantBy(file.move, (event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1);
      });
    }
    this.pressing = part({ display: "flex", gap: "10px", width: "100%", height: "100%", alignItems: "center" }, ...file.buttons.map(({ does, text = does }) => {
      const button = part({ ...pad, flex: "1 1 0", minWidth: "0", minHeight: "0", width: "100%", height: "100%", maxWidth: `${WIDEST.button}px`, maxHeight: `${WIDEST.button}px`, borderRadius: "16px", display: "grid", placeItems: "center", textAlign: "center", padding: "4px" }, text);
      this.lit.set(button, does);
      this.follow(button, "button", () => [does]);
      return button;
    }));
    // A screen reader has its own ways on a touch screen, and can use the buttons of the game.
    this.over = part({ position: "absolute", inset: "0", pointerEvents: "none", display: "none", font: "600 16px system-ui, sans-serif", userSelect: "none" });
    this.over.style.setProperty("-webkit-user-select", "none");
    this.over.style.setProperty("-webkit-touch-callout", "none");
    this.over.setAttribute("aria-hidden", "true");
    this.over.className = "game-touch";
    // Holding a finger down would open the browser's menu, and that lets go of everything.
    this.over.addEventListener("contextmenu", (event) => event.preventDefault());
    host.append(this.over);
    this.watch = new ResizeObserver(() => (this.late = true));
    this.watch.observe(host);
    look.on("change", () => (this.late = true));
  }

  /** Call it for every frame. */
  draw(shown: boolean): void {
    const changed = shown !== this.shown;
    this.shown = shown;
    if (!shown) {
      if (changed) this.leave();
      return;
    }
    if (changed || this.late) this.place();
    this.late = false;
    for (const [node, action] of this.lit) {
      const held = this.keys.isDown(action), isButton = node.parentNode === this.pressing;
      const color = held ? "#ffd166" : "#ffffff", opacity = held || this.look.isUseful(action) ? "1" : "0.4";
      if (node.dataset.now === color + opacity) continue;
      node.dataset.now = color + opacity;
      Object.assign(node.style, { color, opacity, ...(isButton && { borderColor: held ? color : "#ffffff59" }) });
    }
  }

  destroy(): void {
    this.watch.disconnect();
    this.over.remove();
    if (this.shown) this.leave();
  }

  private follow(node: HTMLElement, name: string, means: (event: PointerEvent) => string[]): void {
    Object.assign(node.style, { pointerEvents: "auto" });
    const finger = (event: PointerEvent) => `${name} ${event.pointerId}`;
    node.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      // From now on the finger belongs to this place, also when it slides off it.
      node.setPointerCapture(event.pointerId);
      this.keys.touch(finger(event), means(event));
    });
    node.addEventListener("pointermove", (event) => { if (node.hasPointerCapture(event.pointerId)) this.keys.touch(finger(event), means(event), { moves: true }); });
    for (const what of ["pointerup", "pointercancel", "lostpointercapture"] as const) node.addEventListener(what, (event) => this.keys.touch(finger(event), [], { lifted: true }));
  }

  /** Makes room in the host, and lays the places out in it. */
  private place(): void {
    const { host, canvas, over, ratio } = this;
    this.leave();
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    over.style.display = "none";
    const width = host.clientWidth, full = host.clientHeight, usual = canvas.style.display;
    // A host that is only as high as the picture can become as high as the window.
    canvas.style.display = "none";
    const grows = host.clientHeight < full;
    canvas.style.display = usual;
    const { below, width: picture, room } = layoutFor(width, grows ? innerHeight : full, ratio), { swapped } = this.look, px = (size: number) => `${size}px`;
    canvas.style.maxWidth = px(picture);
    host.style.boxSizing = "border-box";
    if (below) host.style.paddingBottom = px(room);
    else host.style.paddingInline = px(room);
    Object.assign(over.style, { display: "block" });
    const size = { height: below ? px(room) : px(Math.min(WIDEST.move, full)), width: below ? "50%" : px(room) };
    for (const [holder, atLeft] of [[this.moving, !swapped], [this.pressing, swapped]] as const) {
      if (!holder) continue;
      const side = part({ position: "absolute", boxSizing: "border-box", padding: "8px", bottom: "0", display: "flex", alignItems: "center", justifyContent: below ? (atLeft ? "flex-start" : "flex-end") : "center", ...size, ...(atLeft ? { left: "0" } : { right: "0" }) });
      const old = holder.parentElement;
      // Beside the picture there is more height than width.
      if (holder === this.pressing) Object.assign(holder.style, { flexDirection: below ? "row" : "column", justifyContent: atLeft ? "flex-start" : "flex-end" });
      else if (holder.style.borderRadius === "50%") Object.assign(holder.style, below ? { height: "100%", width: "auto" } : { width: "100%", height: "auto" });
      // Moving a node would let go of the finger on it, so it only moves into a new place the first time.
      if (old) old.style.cssText = side.style.cssText;
      else {
        side.append(holder);
        over.append(side);
      }
    }
  }

  private leave(): void {
    Object.assign(this.host.style, this.before);
    this.canvas.style.maxWidth = this.beforeWidth;
    if (!this.shown) this.over.style.display = "none";
  }
}
