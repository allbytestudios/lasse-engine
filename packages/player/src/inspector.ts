// Inside the closed frame: shows the page the nodes of the running scene, and marks the chosen one on the picture. While nobody looks, it does nothing at all.
import { edgesWithin, Ground, listNodes, nodesAt, placeOf, setValue, showGroundHandles, valuesOf, type AnyNode, type GameView, type GroundHandles } from "@lasse-engine/world";
import type { FromFrame, ToFrame } from "./messages";

/** How often it looks whether something has changed, in milliseconds. */
const LOOK = 200;
const SVG = "http://www.w3.org/2000/svg";

export type InspectMessage = Extract<ToFrame, { type: "inspect" | "choose" | "pick" | "value" }>;

export class Inspector {
  private chosen: AnyNode | undefined;
  private sent = { nodes: "", node: "" };
  private timer: ReturnType<typeof setInterval> | undefined;
  private frame = 0;
  /** For a chosen `Ground`, whose corners can be dragged. */
  private handles: { of: AnyNode; shown: GroundHandles } | undefined;
  private readonly cover = document.createElementNS(SVG, "svg");
  private readonly marks = [document.createElementNS(SVG, "path"), document.createElementNS(SVG, "path")] as const;

  /** `fileOf` gives the file that a script is in, if it is one of the project. */
  constructor(private readonly view: GameView, private readonly fileOf: (script: string) => string | undefined, private readonly send: (message: FromFrame) => void) {
    const { cover, marks: [back, front] } = this, { width, height } = view.world.screen;
    cover.setAttribute("viewBox", `0 0 ${width} ${height}`);
    cover.setAttribute("aria-hidden", "true");
    Object.assign(cover.style, { position: "fixed", pointerEvents: "none" });
    // Two lines on top of each other can be seen on any picture.
    for (const [path, color, size] of [[back, "#10151f", "5"], [front, "#ffd166", "2"]] as const) {
      for (const [name, value] of Object.entries({ fill: "none", stroke: color, "stroke-width": size, "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" })) path.setAttribute(name, value);
      cover.append(path);
    }
    cover.addEventListener("click", ({ clientX, clientY }) => this.pickAt(clientX, clientY));
  }

  hear(message: InspectMessage): void {
    if (message.type === "inspect") this.open(message.open);
    else if (message.type === "pick") this.picking(message.on);
    else if (message.type === "choose") this.choose(message.id);
    else {
      const node = this.find(message.id);
      try {
        if (node) setValue(node, message.name, message.value, message.script);
      } catch (error) {
        this.send({ type: "refused", message: error instanceof Error ? error.message : String(error) });
      }
      // Also when it was refused, so that the page shows what is true.
      this.sent.node = "";
      this.look();
    }
  }

  private open(is: boolean): void {
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.sent = { nodes: "", node: "" };
    if (!is) {
      this.chosen = undefined;
      this.holdGround();
      this.picking(false);
      return this.cover.remove();
    }
    document.body.append(this.cover);
    this.timer = setInterval(() => this.look(), LOOK);
    const draw = () => {
      // The picture is smaller while there are controls for the thumbs beside it.
      const { left, top, width, height } = this.view.canvas.getBoundingClientRect();
      Object.assign(this.cover.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      this.mark();
      this.frame = requestAnimationFrame(draw);
    };
    draw();
    this.look();
  }

  private picking(on: boolean): void {
    Object.assign(this.cover.style, { pointerEvents: on ? "all" : "none", cursor: on ? "crosshair" : "" });
  }

  private choose(id: number | undefined): void {
    this.chosen = id === undefined ? undefined : this.find(id);
    this.sent.node = "";
    this.look();
  }

  private find(id: number): AnyNode | undefined {
    const visit = (node: AnyNode): AnyNode | undefined => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
      return undefined;
    };
    return visit(this.view.world.root);
  }

  /** Clicking the same place again goes on to what is behind. */
  private pickAt(x: number, y: number): void {
    const { world, cellOf, canvas } = this.view, { width, height } = world.screen, box = canvas.getBoundingClientRect(), size = Math.min(box.width / width, box.height / height);
    const found = nodesAt(world, { x: (x - box.left - box.width / 2) / size + width / 2, y: (y - box.top - box.height / 2) / size + height / 2 }, cellOf);
    const next = found[(this.chosen ? found.indexOf(this.chosen) + 1 : 0) % found.length];
    if (!next) return;
    this.chosen = next;
    this.sent.node = "";
    // The list has to know a node before it can be chosen in it.
    this.look();
    this.send({ type: "picked", id: next.id });
  }

  private look(): void {
    const { world } = this.view, nodes = listNodes(world), files: Record<string, string> = {};
    for (const { scripts } of nodes) for (const script of scripts) {
      const file = this.fileOf(script);
      if (file !== undefined) files[script] = file;
    }
    if (this.chosen?.removed) this.chosen = undefined;
    this.holdGround();
    this.tell("nodes", { type: "nodes", nodes, files });
    this.tell("node", { type: "node", ...(this.chosen && { id: this.chosen.id }), values: this.chosen ? valuesOf(this.chosen) : [] });
  }

  private holdGround(): void {
    const { chosen, handles } = this;
    if (handles?.of === chosen) return;
    handles?.shown.destroy();
    this.handles = chosen instanceof Ground ? { of: chosen, shown: showGroundHandles(this.view, { ground: chosen }) } : undefined;
  }

  private tell(what: "nodes" | "node", message: FromFrame): void {
    const now = JSON.stringify(message);
    if (now === this.sent[what]) return;
    this.sent[what] = now;
    this.send(message);
  }

  private mark(): void {
    const { chosen, view: { cellOf } } = this;
    let line = "";
    if (chosen && !chosen.removed) {
      const edges = edgesWithin(chosen, cellOf), { x, y } = placeOf(chosen);
      line = edges.map((corners) => `M${corners.map((at) => `${at.x.toFixed(1)} ${at.y.toFixed(1)}`).join("L")}Z`).join("") + `M${x - 6} ${y}h12M${x} ${y - 6}v12`;
    }
    for (const path of this.marks) if (path.getAttribute("d") !== line) path.setAttribute("d", line);
  }
}
