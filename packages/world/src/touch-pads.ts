// Draws the places for the thumbs, as on a gamepad: a cross, four round buttons in a diamond, and smaller ones above and between them. It tells which actions they hold.
import { buttonAt, diamond, layoutFor, meantBy, Stick, type Places, type Spot, type Touch } from "./touch";

interface Hands { touch(finger: string, actions: readonly string[], more?: { moves?: boolean; lifted?: boolean }): void; isDown(action: string): boolean }
const SVG = "http://www.w3.org/2000/svg";
/** The arms of the cross in a square of 100, each with its arrow. */
const ARMS = { left: ["M36 36H10a6 6 0 0 0-6 6v16a6 6 0 0 0 6 6h26l14-14z", "M13 50l11-7v14z"], right: ["M64 36h26a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H64L50 50z", "M87 50l-11-7v14z"], up: ["M36 36V10a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v26L50 50z", "M50 13l-7 11h14z"], down: ["M36 64v26a6 6 0 0 0 6 6h16a6 6 0 0 0 6-6V64L50 50z", "M50 87l-7-11h14z"] } as const;
/** What is on the buttons of a gamepad, in a square of 24, each with its color. */
const SYMBOLS: Partial<Record<Spot, readonly [path: string, color: string]>> = {
  PadSouth: ["M6 6l12 12M18 6L6 18", "#8fb6ff"], PadEast: ["M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "#ff8f8f"], PadWest: ["M6 6h12v12H6z", "#f5a3d7"], PadNorth: ["M12 5l7.5 13h-15z", "#6fe0b0"],
  PadStart: ["M8 6l10 6-10 6z", "#ffffff"], PadSelect: ["M4 8.5h16v7H4z", "#ffffff"],
};
/** Enough to see them on any picture, and the picture through them. */
const GLASS = "#1c2436a6", EDGE = "#ffffff80", HELD = "#ffd166";
const SHOULDER = 40, GAP = 12;
const px = (size: number) => `${size}px`;

function part(style: Partial<CSSStyleDeclaration>, ...children: (Node | string)[]): HTMLDivElement {
  const made = document.createElement("div");
  Object.assign(made.style, style);
  made.append(...children);
  return made;
}
function drawn(name: "svg" | "g" | "path", more: Record<string, string>, ...children: SVGElement[]): SVGElement {
  const made = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(more)) made.setAttribute(key, value);
  made.append(...children);
  return made;
}

export class TouchPads {
  private readonly over: HTMLDivElement;
  private readonly moving: HTMLDivElement | undefined;
  private readonly pressing: HTMLDivElement | undefined;
  private readonly round = new Map<HTMLElement, Spot>();
  /** Those outside the diamond. */
  private readonly small = new Map<HTMLElement, Spot>();
  /** What lights up while its action is held. */
  private readonly lit = new Map<HTMLElement | SVGElement, readonly string[]>();
  private readonly watch: ResizeObserver;
  /** How the host was. */
  private before: Partial<Record<"position" | "boxSizing" | "paddingBottom", string>> = {};
  private readonly beforeWidth: string;
  private shown = false;
  /** Something changed, so the next frame lays everything out again. Doing it while the browser measures would measure again and again, which it reports as a mistake. */
  private late = false;

  constructor(private readonly host: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly ratio: number, places: Places, private readonly keys: Hands, private readonly look: Touch) {
    const { position, boxSizing, paddingBottom } = host.style;
    this.before = { position, boxSizing, paddingBottom };
    this.beforeWidth = canvas.style.maxWidth;
    // A screen reader has its own ways on a touch screen, and can use the buttons of the game.
    this.over = part({ position: "absolute", inset: "0", pointerEvents: "none", display: "none", font: "600 15px system-ui, sans-serif", userSelect: "none", overflow: "hidden" });
    this.over.style.setProperty("-webkit-user-select", "none");
    this.over.style.setProperty("-webkit-touch-callout", "none");
    this.over.setAttribute("aria-hidden", "true");
    this.over.className = "game-touch";
    // Holding a finger down would open the browser's menu, and that lets go of everything.
    this.over.addEventListener("contextmenu", (event) => event.preventDefault());

    const zone = { position: "absolute", touchAction: "none" } as const, { move, stick } = places;
    const measured = (node: HTMLElement, mean: (x: number, y: number) => readonly string[]) => (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      return mean((event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1);
    };
    if (stick) this.moving = this.withStick(new Stick(move, stick), move, zone);
    else if (move.length > 0) {
      const arms = (["left", "right", "up", "down"] as const).slice(0, move.length).map((way, i) => {
        const [arm, arrow] = ARMS[way], made = drawn("g", {}, drawn("path", { d: arm, fill: GLASS, stroke: EDGE, "stroke-width": "1.5" }), drawn("path", { d: arrow, fill: "currentColor" }));
        this.lit.set(made, [move[i]!]);
        return made;
      });
      // With only two ways, their arms are all there is of the cross.
      const cross = drawn("svg", { viewBox: move.length === 4 ? "0 0 100 100" : "0 25 100 50", width: "100%", height: "100%" }, ...arms);
      cross.style.display = "block";
      this.moving = part(zone);
      this.moving.append(cross);
      this.follow(this.moving, "move", measured(this.moving, (x, y) => meantBy(move, x, y)));
    }
    /** The two above each thumb have their names, as on a gamepad. */
    const face = (at: Spot, text: string | undefined): Node | string => {
      const [path, color] = SYMBOLS[at] ?? [];
      if (text !== undefined || !path) return text ?? at.slice(3);
      const symbol = drawn("svg", { viewBox: "0 0 24 24", width: diamond[at] ? "62%" : "22", height: diamond[at] ? "62%" : "22" }, drawn("path", { d: path, fill: "none", stroke: color!, "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      symbol.style.display = "block";
      return symbol;
    };
    const inDiamond = places.buttons.filter(({ at }) => diamond[at]);
    const label = { display: "grid", placeItems: "center", textAlign: "center", overflow: "hidden", boxSizing: "border-box", border: `2px solid ${EDGE}`, background: GLASS, color: "#ffffff", lineHeight: "1.05" } as const;
    if (inDiamond.length > 0) {
      this.pressing = part(zone, ...inDiamond.map(({ does, text, at }) => {
        const button = part({ ...label, position: "absolute", borderRadius: "50%", transform: "translate(-50%, -50%)" }, face(at, text));
        button.dataset.does = does.join(" ");
        this.lit.set(button, does);
        this.round.set(button, at);
        return button;
      }));
      // The whole place catches a thumb, which can also slide from one button to another.
      this.follow(this.pressing, "button", measured(this.pressing, (x, y) => {
        const meant = buttonAt(inDiamond, x, y);
        return meant?.does ?? [];
      }));
    }
    for (const { does, text, at } of places.buttons) {
      if (diamond[at]) continue;
      const button = part({ ...label, ...zone, minWidth: "64px", padding: "0 12px", borderRadius: /St|Se/.test(at) ? "999px" : "10px" }, face(at, text));
      button.dataset.does = does.join(" ");
      this.lit.set(button, does);
      this.small.set(button, at);
      this.follow(button, at, () => [...does]);
    }
    for (const one of [this.moving, this.pressing, ...this.small.keys()]) if (one) this.over.append(one);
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
    for (const [node, actions] of this.lit) {
      const held = actions.some((action) => this.keys.isDown(action)), color = held ? HELD : "#ffffff", opacity = held || actions.some((action) => this.look.isUseful(action)) ? "1" : "0.4";
      if (node.dataset.now === color + opacity) continue;
      node.dataset.now = color + opacity;
      Object.assign(node.style, { color, opacity });
      if (node instanceof HTMLElement) node.style.borderColor = held ? HELD : EDGE;
      else node.firstElementChild!.setAttribute("stroke", held ? HELD : EDGE);
    }
  }

  destroy(): void {
    this.watch.disconnect();
    this.over.remove();
    if (this.shown) this.leave();
  }

  /** A round place with a knob, which comes to wherever the thumb lands. */
  private withStick(stick: Stick, move: readonly string[], zone: Partial<CSSStyleDeclaration>): HTMLDivElement {
    const arrows = (["left", "right", "up", "down"] as const).map((way, i) => {
      const arrow = drawn("g", {}, drawn("path", { d: ARMS[way][1], fill: "currentColor" }));
      this.lit.set(arrow, [move[i]!]);
      return arrow;
    });
    const knob = drawn("g", {}, drawn("path", { d: "M50 29a21 21 0 1 0 0 42 21 21 0 0 0 0-42z", fill: "#5b6579", stroke: EDGE, "stroke-width": "2" }));
    this.lit.set(knob, move);
    const base = drawn("g", {}, drawn("path", { d: "M50 3a47 47 0 1 0 0 94 47 47 0 0 0 0-94z", fill: GLASS, stroke: EDGE, "stroke-width": "1.5" }), ...arrows);
    const picture = drawn("svg", { viewBox: "0 0 100 100", width: "100%", height: "100%" }, base, knob);
    Object.assign(picture.style, { display: "block", overflow: "visible", pointerEvents: "none" });
    // A little more than what is drawn catches the thumb.
    const place = part(zone, part({ position: "absolute", inset: `-${GAP}px`, touchAction: "none" }), picture);
    Object.assign(picture.style, { position: "relative" });
    const show = (smooth: boolean) => {
      for (const [node, { x, y }] of [[base, stick.middle], [knob, stick.knob]] as const) Object.assign(node.style, { transition: smooth ? "transform 0.12s ease-out" : "none", transform: `translate(${x * 50}px, ${y * 50}px)` });
    };
    let finger: number | undefined;
    this.follow(place, "move", (event) => {
      const lands = event.type === "pointerdown";
      if (lands ? finger !== undefined : finger !== event.pointerId) return [];
      finger = event.pointerId;
      const box = place.getBoundingClientRect(), x = (event.clientX - box.left) / box.width * 2 - 1, y = (event.clientY - box.top) / box.height * 2 - 1;
      const means = lands ? stick.land(x, y) : stick.slide(x, y);
      show(false);
      return means;
    });
    for (const what of ["pointerup", "pointercancel", "lostpointercapture"] as const) place.addEventListener(what, (event) => {
      if (event.pointerId !== finger) return;
      finger = undefined;
      stick.lift();
      show(true);
    });
    return place;
  }

  private follow(node: HTMLElement, name: string, means: (event: PointerEvent) => readonly string[]): void {
    node.style.pointerEvents = "auto";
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
    const { host, canvas, over, ratio } = this, { swapped } = this.look;
    this.leave();
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    over.style.display = "none";
    const width = host.clientWidth, full = host.clientHeight, usual = canvas.style.display;
    // A host that is only as high as the picture can become as high as the window.
    canvas.style.display = "none";
    const grows = host.clientHeight < full;
    canvas.style.display = usual;
    const shoulders = [...this.small.values()], rows = shoulders.some((at) => /2$/.test(at)) ? 2 : shoulders.some((at) => /1$/.test(at)) ? 1 : 0, middle = shoulders.some((at) => /^PadS/.test(at));
    const upper = rows * (SHOULDER + GAP), layout = layoutFor(width, grows ? innerHeight : full, ratio, upper + (middle ? SHOULDER : 0), this.edge()), { size, from: aside } = layout;
    canvas.style.maxWidth = px(layout.width);
    host.style.boxSizing = "border-box";
    if (!layout.over) host.style.paddingBottom = px(layout.room);
    const side = (left: boolean) => ({ left: left ? px(aside) : "auto", right: left ? "auto" : px(aside) });
    const low = (from: number) => `calc(${px(from)} + env(safe-area-inset-bottom, 0px))`, floor = layout.over ? Math.max(GAP, innerHeight * 0.08) : GAP + (middle ? SHOULDER : 0);
    const flat = this.moving?.firstElementChild?.getAttribute("viewBox") === "0 25 100 50";
    if (this.moving) Object.assign(this.moving.style, { width: px(size), height: px(flat ? size / 2 : size), bottom: low(floor + (flat ? size / 4 : 0)), ...side(!swapped) });
    if (this.pressing) Object.assign(this.pressing.style, { width: px(size), height: px(size), bottom: low(floor), ...side(swapped) });
    for (const [button, at] of this.round) {
      const alone = this.round.size === 1, [x, y] = alone ? [0, 0] : diamond[at]!, wide = size * (alone ? 0.62 : 0.37);
      Object.assign(button.style, { left: `${50 + x * 50}%`, top: `${50 + y * 50}%`, width: px(wide), height: px(wide), fontSize: px(Math.min(17, wide / Math.max(3.2, (button.textContent ?? "").length * 0.68))) });
    }
    for (const [button, at] of this.small) {
      const shoulder = /^Pad([LR])([12])$/.exec(at), style: Partial<CSSStyleDeclaration> = { height: px(SHOULDER - 6), top: "auto", bottom: "auto", left: "auto", right: "auto", transform: "" };
      if (shoulder) {
        const from = (Number(shoulder[2]) - 1) * (SHOULDER + GAP);
        // Sideways they are in the upper corners, and upright above the thumbs, with the first ones nearer to them.
        Object.assign(style, side(shoulder[1] === "L"), layout.over ? { top: `calc(${px(GAP + (rows - 1) * (SHOULDER + GAP) - from)} + env(safe-area-inset-top, 0px))` } : { bottom: low(floor + size + GAP + from) });
      } else Object.assign(style, { bottom: low(6), left: "50%", transform: `translateX(${shoulders.includes("PadStart") && shoulders.includes("PadSelect") ? (at === "PadStart" ? "6px" : "calc(-100% - 6px)") : "-50%"})` });
      Object.assign(button.style, style);
    }
    over.style.display = "block";
  }

  /** What the round corners or the camera of a phone take at the sides. The same on both, so that the picture stays in the middle. */
  private edge(): number {
    const { style } = this.over, before = style.display;
    Object.assign(style, { display: "block", paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" });
    const { paddingLeft, paddingRight } = getComputedStyle(this.over), most = Math.max(parseFloat(paddingLeft) || 0, parseFloat(paddingRight) || 0);
    style.display = before;
    return most;
  }

  private leave(): void {
    Object.assign(this.host.style, this.before);
    this.canvas.style.maxWidth = this.beforeWidth;
    if (!this.shown) this.over.style.display = "none";
  }
}
