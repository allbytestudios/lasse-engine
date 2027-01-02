// For placing the depth of a room by eye, over the running game: its corners can be dragged, and a figure at each of them shows how large people are there. A game never needs it.
import type { Point } from "@lasse-engine/core";
import { Ground, type GroundCorner } from "./ground";
import { pathOf } from "./look";
import type { Plain } from "./recording";
import type { GameView } from "./show";

export interface GroundHandlesOptions {
  /** Which one, if the room has several. */
  ground?: Ground;
  /** How high someone is at size 1, in the room, for the figures. Default 64. */
  height?: number;
  /** Something was changed by hand. The text is what belongs in the file. */
  onChange?(text: string): void;
}
export interface GroundHandles {
  /** What belongs in the file of the scene: `"shapes": …, "vantage": …, "lean": …`. */
  readonly text: string;
  destroy(): void;
}

const SVG = "http://www.w3.org/2000/svg";
const NEAR = 0.01, LEAST = 0.02, MOST = 10;
const to = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places + 0;
const draw = (name: string, more: Record<string, string>): SVGElement => {
  const made = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(more)) made.setAttribute(key, value);
  return made;
};

interface State { shapes: GroundCorner[][]; vantage: Point | undefined; lean: number }

const stateOf = ({ shapes, vantage, lean }: Ground): State => ({ shapes: shapes.map((piece) => piece.map((corner) => ({ ...corner }))), vantage: vantage && { ...vantage }, lean });

/** As it is written in a file. */
export function groundFile({ shapes, vantage, lean }: State): { shapes: number[][][]; vantage?: [number, number]; lean?: number } {
  return {
    shapes: shapes.map((piece) => piece.map(({ x, y, size, pace }) => [to(x, 1), to(y, 1), to(size, 3), ...(pace === undefined ? [] : [to(pace, 3)])])),
    ...(vantage && { vantage: [to(vantage.x, 1), to(vantage.y, 1)] as [number, number] }), ...(lean !== 0 && { lean: to(lean, 2) }),
  };
}

/** Corners at the same place belong together, so that pieces beside each other stay joined. Each group is a list of [piece, corner]. */
export function cornersOf(shapes: readonly (readonly GroundCorner[])[]): [piece: number, corner: number][][] {
  const groups: { at: GroundCorner; all: [number, number][] }[] = [];
  for (const [i, piece] of shapes.entries()) for (const [k, corner] of piece.entries()) {
    const known = groups.find(({ at }) => Math.hypot(at.x - corner.x, at.y - corner.y) <= NEAR);
    if (known) known.all.push([i, k]);
    else groups.push({ at: corner, all: [[i, k]] });
  }
  return groups.map(({ all }) => all);
}

/** Lays handles over a game for the depth of the room it is in. What is changed counts at once, and is in the recording. Copy `text` into the file to keep it. */
export function showGroundHandles(view: GameView, { ground = view.world.ground, height = 64, onChange }: GroundHandlesOptions = {}): GroundHandles {
  if (!ground) throw new Error('this room has no Ground yet. Put one in its file first, such as { "kind": "Ground", "shapes": [[[-200, -100, 0.5], [200, -100, 0.5], [200, 100, 1], [-200, 100, 1]]] }');
  const { world, canvas } = view, { width, height: high } = world.screen, node = ground;
  const cover = draw("svg", { viewBox: `0 0 ${width} ${high}` }), lines = draw("g", { fill: "none", stroke: "#ffd166", "stroke-width": "2", "stroke-linejoin": "round" }), figures = draw("g", { fill: "#ffd16699", stroke: "#10151f", "pointer-events": "none" }), handles = draw("g", {});
  Object.assign(cover.style, { position: "fixed", pointerEvents: "none", zIndex: "5" });
  cover.append(lines, figures, handles);
  const panel = document.createElement("div");
  Object.assign(panel.style, { position: "fixed", zIndex: "6", display: "flex", overflowX: "auto", whiteSpace: "nowrap", gap: "14px", alignItems: "center", boxSizing: "border-box", padding: "6px 10px", background: "#10151fe6", color: "#f2f5fb", font: "14px system-ui, sans-serif" });
  const before: State[] = [], groups = cornersOf(node.shapes);
  let now = stateOf(node), chosen = 0, drag: { id: number; what: number | "vantage"; from: Point; start: State } | undefined, frame = 0, closed = false;

  const textNow = () => JSON.stringify(groundFile(now)).slice(1, -1).replaceAll('":', '": ').replaceAll(",", ", ");
  /** Gives it to the game. Something impossible, such as three corners on a line, leaves it as it was. */
  function put(next: State): boolean {
    const { shapes, vantage, lean } = groundFile(next), values: Record<string, Plain> = { shapes, lean: lean ?? 0, ...(vantage && { vantage }) };
    try {
      if (next.shapes.flat().some(({ size }) => !(size >= LEAST && size <= MOST))) return false;
      const path = pathOf(node);
      // Its name is enough for the recording, unless something else has the same one.
      if (world.root.find(path) === node) world.prepare({ do: "set", node: path, values });
      else Object.assign(node, { shapes: next.shapes, vantage: next.vantage, lean: next.lean });
    } catch {
      return false;
    }
    now = stateOf(node);
    return true;
  }
  const keep = (state: State) => {
    before.push(state);
    if (before.length > 200) before.shift();
  };
  /** One whole change, that Undo takes back. */
  function change(edit: (state: State) => void): void {
    const was = structuredClone(now), next = structuredClone(now);
    edit(next);
    if (put(next)) keep(was), onChange?.(textNow());
    show();
  }
  const eachOf = (state: State, group: number, edit: (corner: GroundCorner) => void) => { for (const [piece, corner] of groups[group]!) edit(state.shapes[piece]![corner]!); };
  const cornerOf = (group: number) => { const [piece, corner] = groups[group]![0]!; return now.shapes[piece]![corner]!; };
  const moveBy = (state: State, what: number | "vantage", { x, y }: Point) => {
    if (what === "vantage") state.vantage = { x: state.vantage!.x + x, y: state.vantage!.y + y };
    else eachOf(state, what, (corner) => Object.assign(corner, { x: corner.x + x, y: corner.y + y }));
  };

  // ---- The handles ----

  const makeHandle = (what: number | "vantage") => {
    const made = draw("g", { tabindex: "0", role: "button" }), wide = draw("circle", { fill: "transparent" }), dot = what === "vantage" ? draw("path", { fill: "#7fd1ff", stroke: "#10151f" }) : draw("circle", { fill: "#ffd166", stroke: "#10151f" });
    Object.assign(made.style, { pointerEvents: "all", touchAction: "none", cursor: "move" });
    made.append(wide, dot);
    made.addEventListener("pointerdown", (event) => {
      if (drag || event.button !== 0) return;
      event.preventDefault();
      made.setPointerCapture(event.pointerId);
      made.focus();
      if (what !== "vantage") chosen = what;
      drag = { id: event.pointerId, what, from: { x: event.clientX, y: event.clientY }, start: structuredClone(now) };
      show();
    });
    made.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      const size = sizeNow() * world.view.zoom, next = structuredClone(drag.start);
      moveBy(next, drag.what, { x: (event.clientX - drag.from.x) / size, y: (event.clientY - drag.from.y) / size });
      put(next);
    });
    const end = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return;
      const { start } = drag;
      drag = undefined;
      if (JSON.stringify(start) === JSON.stringify(now)) return;
      keep(start);
      onChange?.(textNow());
      show();
    };
    made.addEventListener("pointerup", end);
    made.addEventListener("pointercancel", end);
    made.addEventListener("focus", () => {
      if (what !== "vantage") chosen = what;
      show();
    });
    made.addEventListener("keydown", (event) => {
      const far = event.shiftKey ? 10 : 1, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key], grow = event.key === "+" ? 1 : event.key === "-" ? -1 : 0;
      // The game must not hear any of them.
      if (way || grow) event.preventDefault(), event.stopPropagation();
      if (way) change((state) => moveBy(state, what, { x: way[0] * far, y: way[1] * far }));
      else if (grow && what !== "vantage") change((state) => eachOf(state, what, (corner) => (corner.size += grow * 0.01)));
    });
    handles.append(made);
    return { what, made, wide, dot };
  };
  const all = [...groups.map((_, i) => makeHandle(i)), ...(node.vantage ? [makeHandle("vantage")] : [])];
  const pieces = node.shapes.map(() => lines.appendChild(draw("polygon", { "vector-effect": "non-scaling-stroke" })));
  const people = groups.map(() => figures.appendChild(draw("path", { "vector-effect": "non-scaling-stroke" })));

  // ---- The panel ----

  const field = (label: string, type: "number" | "range", more: { min: string; max: string; step: string }, hear: (value: number) => void) => {
    const input = Object.assign(document.createElement("input"), { type, ...more }), holder = document.createElement("label");
    Object.assign(holder.style, { display: "flex", gap: "6px", alignItems: "center" });
    Object.assign(input.style, { font: "inherit", width: type === "range" ? "110px" : "64px" });
    input.setAttribute("aria-label", label);
    const shown = document.createElement("span");
    shown.textContent = label;
    holder.append(shown, input);
    input.addEventListener("input", () => { if (input.value.trim() !== "" && Number.isFinite(Number(input.value))) hear(Number(input.value)); });
    // Arrow keys in a field aren't for the game.
    input.addEventListener("keydown", (event) => event.stopPropagation());
    panel.append(holder);
    return input;
  };
  const size = field("Size here", "number", { min: String(LEAST), max: String(MOST), step: "0.01" }, (value) => change((state) => eachOf(state, chosen, (corner) => (corner.size = value))));
  const lean = node.vantage && field("Lean", "range", { min: "0", max: "1", step: "0.01" }, (value) => change((state) => (state.lean = value)));
  const press = (label: string, hear: () => void) => {
    const made = Object.assign(document.createElement("button"), { type: "button", textContent: label });
    Object.assign(made.style, { font: "inherit", padding: "4px 10px" });
    made.addEventListener("click", hear);
    made.addEventListener("keydown", (event) => event.stopPropagation());
    panel.append(made);
    return made;
  };
  const undo = press("Undo", () => {
    const last = before.pop();
    if (last && put(last)) onChange?.(textNow());
    show();
  });
  const copy = press("Copy for the file", () => {
    // A closed frame has no `navigator.clipboard`, and this works there too.
    const text = Object.assign(document.createElement("textarea"), { value: textNow() });
    Object.assign(text.style, { position: "fixed", opacity: "0" });
    panel.append(text);
    text.select();
    const done = document.execCommand("copy");
    text.remove();
    copy.textContent = done ? "Copied" : "The browser didn't allow it";
    setTimeout(() => (copy.textContent = "Copy for the file"), 2000);
  });

  const sizeNow = () => { const box = canvas.getBoundingClientRect(); return Math.min(box.width / width, box.height / high); };
  /** What only changes with an edit. */
  function show(): void {
    if (size !== document.activeElement) size.value = String(to(cornerOf(chosen).size, 3));
    if (lean && lean !== document.activeElement) lean.value = String(now.lean);
    undo.disabled = before.length === 0;
    for (const { what, made } of all) made.setAttribute("aria-label", what === "vantage" ? "The point that people lean toward" : `Corner ${what + 1}, size ${to(cornerOf(what).size, 3)}`);
  }
  /** What moves with the camera and the page. */
  function place(): void {
    if (closed) return;
    frame = requestAnimationFrame(place);
    if (node.removed) return destroy();
    const box = canvas.getBoundingClientRect(), { x, y, zoom } = world.view, from = node.worldPosition, one = 1 / (sizeNow() || 1);
    Object.assign(cover.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    // Below the picture if it fits there. Otherwise no handle is under it.
    const top = Math.max(0, Math.min(box.bottom, innerHeight - panel.offsetHeight)), lowest = high - Math.max(0, box.bottom - top) * one;
    Object.assign(panel.style, { left: `${box.left}px`, width: `${box.width}px`, top: `${top}px` });
    const seen = (at: Point) => ({ x: (from.x + at.x - x) * zoom + width / 2, y: (from.y + at.y - y) * zoom + high / 2 });
    for (const [i, piece] of node.shapes.entries()) pieces[i]?.setAttribute("points", piece.map((corner) => { const at = seen(corner); return `${at.x},${at.y}`; }).join(" "));
    for (const { what, made, wide, dot } of all) {
      const at = seen(what === "vantage" ? now.vantage! : cornerOf(what));
      // One that is far outside still has to be within reach.
      made.setAttribute("transform", `translate(${Math.min(width - 8 * one, Math.max(8 * one, at.x))} ${Math.min(lowest - 8 * one, Math.max(8 * one, at.y))})`);
      wide.setAttribute("r", String(22 * one));
      if (what === "vantage") dot.setAttribute("d", `M0 ${-9 * one}L${9 * one} 0L0 ${9 * one}L${-9 * one} 0Z`);
      else dot.setAttribute("r", String((what === chosen ? 10 : 7) * one));
      dot.setAttribute("stroke-width", String(2 * one));
    }
    for (const [i, person] of people.entries()) {
      const corner = cornerOf(i), at = seen(corner), tall = height * corner.size * zoom, part = (share: number) => to(tall * share, 2);
      person.setAttribute("d", `M${-part(0.16)} 0L${-part(0.2)} ${-part(0.7)}L${part(0.2)} ${-part(0.7)}L${part(0.16)} 0ZM${-part(0.13)} ${-part(0.85)}a${part(0.13)} ${part(0.15)} 0 1 0 ${part(0.26)} 0a${part(0.13)} ${part(0.15)} 0 1 0 ${-part(0.26)} 0Z`);
      person.setAttribute("transform", `translate(${at.x} ${at.y}) rotate(${node.leanAt({ x: from.x + corner.x, y: from.y + corner.y })})`);
    }
  }
  function destroy(): void {
    closed = true;
    cancelAnimationFrame(frame);
    cover.remove();
    panel.remove();
  }
  document.body.append(cover, panel);
  show();
  place();
  return { get text() { return textNow(); }, destroy };
}
