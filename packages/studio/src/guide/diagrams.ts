import type { FlowStep } from "@lasse-engine/games/guides";

const BOX = { width: 114, height: 30, gapX: 5, gapY: 44 };
const SVG = "http://www.w3.org/2000/svg";

export interface MapNode {
  id: string;
  /** Text in the box. Defaults to the id. */
  label?: string;
  /** Said by screen readers instead of the label. */
  description?: string;
  /** Ids of the nodes it uses. They are drawn above it. */
  uses: string[];
  /** Extra class for its colour. */
  className?: string;
  onOpen?(): void;
}

/** Arranges nodes in rows, so that each one is below everything it uses. They must not use each other in a circle. */
export function rows(nodes: { id: string; uses: string[] }[]): string[][] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const known = new Map<string, number>();
  const rowOf = (id: string): number => {
    if (!known.has(id)) known.set(id, 1 + Math.max(-1, ...byId.get(id)!.uses.map(rowOf)));
    return known.get(id)!;
  };
  const result: string[][] = [];
  for (const { id } of nodes) (result[rowOf(id)] ??= []).push(id);
  return result;
}

function make(tag: string, attributes: Record<string, string | number>, text = ""): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.textContent = text;
  return node;
}

/** Draws which nodes use which. Pointing at a box brings out its lines, and picking it calls `onOpen`. */
export function drawMap(title: string, nodes: MapNode[]): SVGElement {
  const layout = rows(nodes);
  const widest = Math.max(...layout.map((row) => row.length));
  const width = widest * (BOX.width + BOX.gapX) + BOX.gapX;
  const height = layout.length * (BOX.height + BOX.gapY) - BOX.gapY + 4;
  const place = new Map<string, { x: number; y: number }>(); // the middle of the top edge
  layout.forEach((row, r) => row.forEach((id, i) => {
    place.set(id, { x: (width * (i + 0.5)) / row.length, y: 2 + r * (BOX.height + BOX.gapY) });
  }));

  const svg = make("svg", { viewBox: `0 0 ${width} ${height}`, class: "jq-map", role: "group", "aria-label": title });
  const lines = nodes.flatMap(({ id, uses }) => uses.map((used) => {
    const to = place.get(id)!;
    const from = place.get(used)!;
    const y = from.y + BOX.height;
    const bend = (to.y - y) / 2;
    const node = make("path", { d: `M${from.x} ${y}C${from.x} ${y + bend} ${to.x} ${to.y - bend} ${to.x} ${to.y}` });
    svg.append(node);
    return { node, ends: [id, used] };
  }));
  for (const { id, label = id, description = label, className = "", onOpen } of nodes) {
    const { x, y } = place.get(id)!;
    const node = make("g", { class: className, "data-id": id, "aria-label": description, role: onOpen ? "link" : "img" });
    node.append(
      make("rect", { x: x - BOX.width / 2, y, width: BOX.width, height: BOX.height, rx: 6 }),
      make("text", { x, y: y + BOX.height / 2 }, label),
    );
    if (onOpen) {
      node.setAttribute("tabindex", "0");
      node.addEventListener("click", onOpen);
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter") onOpen();
      });
    }
    const highlight = (on: boolean) => {
      for (const line of lines) if (line.ends.includes(id)) line.node.classList.toggle("jq-map-near", on);
    };
    node.addEventListener("pointerenter", () => highlight(true));
    node.addEventListener("pointerleave", () => highlight(false));
    svg.append(node);
  }
  return svg;
}

/** Draws who passes what to whom, from top to bottom. The numbers match a list of the same steps. */
export function drawFlow(title: string, lanes: string[], steps: FlowStep[]): SVGElement {
  const width = 560;
  const top = 34;
  const gap = 34;
  const height = top + gap * (steps.length + 0.5);
  const x = (lane: number) => (width * (lane + 0.5)) / lanes.length;
  const svg = make("svg", { viewBox: `0 0 ${width} ${height}`, class: "jq-map jq-flow", role: "img", "aria-label": `${title}. The steps are in the list below.` });
  lanes.forEach((name, lane) => {
    svg.append(
      make("path", { d: `M${x(lane)} ${top - 4}V${height}`, class: "jq-lane" }),
      make("rect", { x: x(lane) - 62, y: 2, width: 124, height: 28, rx: 6 }),
      make("text", { x: x(lane), y: 16 }, name),
    );
  });
  steps.forEach(({ from, to, label }, i) => {
    const y = top + gap * (i + 0.9);
    const side = to > from ? 1 : -1;
    const end = x(to) - side * 3;
    svg.append(
      make("path", { d: `M${x(from) + side * 10} ${y}H${end}M${end - side * 7} ${y - 5}L${end} ${y}L${end - side * 7} ${y + 5}` }),
      make("circle", { cx: x(from), cy: y, r: 10 }),
      make("text", { x: x(from), y, class: "jq-step" }, String(i + 1)),
      make("text", { x: (x(from) + x(to)) / 2, y: y - 9 }, label),
    );
  });
  return svg;
}
