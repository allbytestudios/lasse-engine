import type { AnyNode } from "./nodes";
import type { FrameFile, Shown, TalkFile } from "./talk";
import type { World } from "./world";

/** How much room someone takes on the screen above and beside their feet, for keeping the box away from them. */
const PERSON = { up: 90, down: 10, side: 30 };
const MARGIN = 20, HIDDEN = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" };

function part(style: Partial<CSSStyleDeclaration>, ...children: Node[]): HTMLDivElement {
  const made = document.createElement("div");
  Object.assign(made.style, style);
  made.append(...children);
  return made;
}

/**
 * Draws a conversation over the picture of a game, as HTML. The browser only works when something changes, and nothing has to be downloaded for it. Everything is
 * placed in the units of the screen and then enlarged with the picture. The mouse goes through it, so clicks still belong to the game.
 */
export class TalkBox {
  private readonly over: HTMLDivElement;
  private shown: Shown | undefined;
  private box: { seen: Text; rest: Text; more: HTMLElement; choices?: HTMLElement[] } | undefined;
  private atTop = false;
  private readonly watch: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly world: World, private readonly urlOf: (image: string) => string | undefined, private readonly style: TalkFile) {
    const { width, height } = world.screen;
    this.over = part({ position: "absolute", width: `${width}px`, height: `${height}px`, transformOrigin: "0 0", pointerEvents: "none", overflow: "hidden", display: "none", textAlign: "left" });
    this.over.className = "talk";
    canvas.after(this.over);
    this.watch = new ResizeObserver(() => this.place());
    this.watch.observe(canvas);
  }

  /** Call it for every frame. It does nothing while nothing changes. */
  draw(): void {
    const now = this.world.talk.now, before = this.shown;
    if (now === before) return;
    this.shown = now;
    if (!now) {
      this.over.style.display = "none";
      this.over.replaceChildren();
      this.box = undefined;
      return;
    }
    if (!before) this.open(now);
    if (now.line !== before?.line) this.build(now);
    const { seen, rest, more } = this.box!;
    // What isn't there yet has its place already, so no word jumps to the next line while it appears.
    seen.data = now.text;
    rest.data = now.line.text.slice(now.text.length);
    more.style.visibility = now.whole && now.choices.length === 0 ? "visible" : "hidden";
    if (now.choices.length > 0) this.choose(now);
  }

  destroy(): void {
    this.watch.disconnect();
    this.over.remove();
  }

  /** Exactly over the picture, wherever the page has put it. */
  private place(): void {
    const { offsetLeft, offsetTop, clientLeft, clientTop, clientWidth, clientHeight } = this.canvas, { width, height } = this.world.screen;
    const scale = Math.min(clientWidth / width, clientHeight / height);
    const left = offsetLeft + clientLeft + (clientWidth - width * scale) / 2, top = offsetTop + clientTop + (clientHeight - height * scale) / 2;
    Object.assign(this.over.style, { left: `${left}px`, top: `${top}px`, transform: `scale(${scale})` });
  }

  private get size(): number { return this.style.size ?? Math.max(16, Math.round(this.world.screen.height / 29)); }

  private open(now: Shown): void {
    const { font, color = "#ffffff" } = this.style;
    Object.assign(this.over.style, { display: "block", color, font: `${this.size}px ${font === undefined ? "" : `${JSON.stringify(font)}, `}system-ui, sans-serif`, lineHeight: "1.25" });
    this.place();
    this.atTop = this.covered(now, true) < this.covered(now, false);
  }

  private heightOf({ portrait }: { portrait?: string }): number {
    const { height = this.size * 4.4, portraitHeight = this.size * 6.25 } = this.style;
    return portrait === undefined ? height : portraitHeight;
  }

  /** Where someone's feet are on the screen. */
  private onScreen(node: AnyNode): { x: number; y: number } | undefined {
    if (node.removed) return undefined;
    const { screen, view: middle } = this.world, { zoom } = middle;
    const { x, y } = node.worldPosition;
    return { x: screen.width / 2 + (x - middle.x) * zoom, y: screen.height / 2 + (y - middle.y) * zoom };
  }

  /** How much of the people who talk would be behind the box. */
  private covered(now: Shown, top: boolean): number {
    const { height } = this.world.screen, tall = this.heightOf(now.line), from = top ? MARGIN : height - MARGIN - tall;
    return now.beside.reduce((sum, node) => {
      const at = this.onScreen(node);
      return at ? sum + Math.max(0, Math.min(from + tall, at.y + PERSON.down) - Math.max(from, at.y - PERSON.up)) : sum;
    }, 0);
  }

  private framed(frame: FrameFile | undefined): Partial<CSSStyleDeclaration> {
    const url = frame && this.urlOf(frame.image);
    if (!url) return { background: this.style.background ?? "#1a2030", border: "2px solid currentColor", borderRadius: "6px" };
    return { borderStyle: "solid", borderWidth: `${frame.edge}px`, borderImage: `url(${JSON.stringify(url)}) ${frame.edge} fill / ${frame.edge}px stretch` };
  }

  private build({ line }: Shown): void {
    const { style, atTop } = this, tall = this.heightOf(line), { who, portrait } = line, url = portrait === undefined ? undefined : this.urlOf(portrait);
    const seen = document.createTextNode(""), rest = document.createTextNode(line.text), hidden = document.createElement("span");
    hidden.style.visibility = "hidden";
    hidden.append(rest);
    const more = part({ position: "absolute", right: "14px", bottom: "10px", width: "0", height: "0", borderLeft: "8px solid transparent", borderRight: "8px solid transparent", borderTop: "11px solid currentColor" });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) more.animate([{ transform: "translateY(0)" }, { transform: "translateY(-5px)" }], { duration: 400, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
    const words = part({ position: "relative", flex: "1", padding: "12px 34px 12px 14px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" });
    words.append(seen, hidden);
    const { size = this.size, color = "inherit", background = style.background ?? "#1a2030" } = style.name ?? {};
    const plate = who === undefined ? undefined : part({ padding: "2px 12px", textAlign: "center", fontSize: `${size}px`, lineHeight: "1.15", whiteSpace: "nowrap", color, background, border: "1px solid #000000", boxShadow: "inset 1.5px 1.5px #ffffff66, inset -1.5px -1.5px #00000066" }, document.createTextNode(who));
    const row = part({ position: "relative", display: "flex", boxSizing: "border-box", minHeight: `${tall}px` });
    row.append(part({ ...this.framed(style.frame), position: "absolute", inset: "0", boxSizing: "border-box" }));
    if (url) {
      const picture = Object.assign(document.createElement("img"), { src: url, alt: "" });
      Object.assign(picture.style, { position: "absolute", left: "0", bottom: `${style.portraitLift ?? 0}px`, width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%" });
      const beside = part({ position: "relative", width: `${tall - 24}px`, height: `${tall - 24}px`, margin: "12px 0 12px 12px", flex: "none" }, picture);
      if (plate) {
        Object.assign(plate.style, { position: "absolute", left: "0", right: "0", bottom: "0", padding: "0" });
        beside.append(plate);
      }
      row.append(beside);
    }
    row.append(words, more);
    const all = part({ position: "absolute", left: `${MARGIN}px`, right: `${MARGIN}px`, ...(atTop ? { top: `${MARGIN}px` } : { bottom: `${MARGIN}px` }) });
    if (plate && !url) {
      plate.style.width = "fit-content";
      plate.style.minWidth = "160px";
      all.append(plate);
    }
    all.append(row);
    all.setAttribute("aria-hidden", "true"); // letter by letter is no good to listen to
    const spoken = part(HIDDEN, document.createTextNode(`${who === undefined ? "" : `${who}: `}${line.text}`));
    spoken.setAttribute("role", "status");
    this.over.replaceChildren(all, spoken);
    if (plate && url) shrink(plate);
    this.box = { seen, rest, more };
    this.over.dataset.at = atTop ? "top" : "bottom";
  }

  private choose({ choices, chosen, beside }: Shown): void {
    const box = this.box!, { size = Math.round(this.size * 0.75), frame, chosen: around } = this.style.choices ?? {};
    if (!box.choices) {
      const { width, height } = this.world.screen, all = this.over.firstElementChild as HTMLElement, away = MARGIN + all.offsetHeight + 15;
      // The first one who takes part is the player, usually. The answers are on the other side of the screen.
      const player = this.world.player ?? beside[0], place = player && this.onScreen(player), left = place !== undefined && place.x > width / 2;
      box.choices = choices.map((choice) => part({ position: "relative", padding: "8px 24px", margin: "4px 0" }, part({ position: "relative" }, document.createTextNode(choice))));
      const list = part({ position: "relative", padding: "18px" }, ...box.choices);
      const panel = part({
        position: "absolute", width: `${Math.round(width / 3)}px`, fontSize: `${size}px`, maxHeight: `${height - away - MARGIN}px`,
        ...(left ? { left: `${MARGIN}px` } : { right: `${MARGIN}px` }), ...(this.atTop ? { top: `${away}px` } : { bottom: `${away}px` }),
      }, part({ ...this.framed(frame), position: "absolute", inset: "0", boxSizing: "border-box" }), list);
      panel.className = "talk-choices";
      panel.setAttribute("role", "listbox");
      this.over.append(panel);
    }
    for (const [i, choice] of box.choices.entries()) {
      choice.setAttribute("role", "option");
      choice.setAttribute("aria-selected", String(i === chosen));
      if (choice.dataset.framed !== String(i === chosen)) {
        choice.dataset.framed = String(i === chosen);
        choice.querySelector("[data-around]")?.remove();
        if (i === chosen) {
          const edge = part({ ...(around ? this.framed(around) : { border: "2px solid currentColor", borderRadius: "4px" }), position: "absolute", inset: "0", boxSizing: "border-box" });
          edge.dataset.around = "";
          choice.prepend(edge);
        }
      }
    }
  }
}

/** Makes a name smaller until it fits on its plate. */
function shrink(plate: HTMLElement): void {
  for (let size = parseFloat(plate.style.fontSize); plate.scrollWidth > plate.clientWidth && size > 12; size--) plate.style.fontSize = `${size - 1}px`;
}
