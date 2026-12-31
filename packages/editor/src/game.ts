// Runs a scene in a dialog, with the engine itself, and can draw the shapes over it.
import "@awesome.me/webawesome/dist/components/dialog/dialog.js";
import { walkingKeys } from "@lasse-engine/core";
import { element } from "@lasse-engine/studio/src/ui";
import { Area, showGame, Walk, type AnyNode, type GameOptions, type GameView, type ProjectFile } from "@lasse-engine/world";
import { switchField } from "./fields";
import { Door } from "./starter/door";
import { turned, type ObjectShape } from "./objects";
import { COLORS, paintShape } from "./paint-shapes";

export interface GameDialog {
  title: string;
  /** What the picture is, for people who can't see it. */
  label: string;
  note?: string;
  files: ProjectFile;
  images: GameOptions["images"];
  start: string;
  screen: { width: number; height: number };
  /** The shapes of the nodes at these paths in a room, measured from the node. Without a path they are the room's own. */
  shapes(room: string): readonly { path?: string; shapes: readonly ObjectShape[] }[];
  showShapes: boolean;
  /** What to call an area. Default is its own name. */
  areaName?(path: string | undefined, area: string): string;
}

export async function playInDialog(parent: HTMLElement, options: GameDialog): Promise<void> {
  const { title, label, note = "", files, images, start, screen, areaName = (_, area) => area } = options;
  let { showShapes } = options;
  const place = element("div", "jq-walk"), lines = element("canvas", "jq-walk-lines"), notice = element("p", "jq-note", "");
  notice.setAttribute("role", "status");
  const lineSwitch = switchField("Show the shapes", (on) => (showShapes = on));
  lineSwitch.set(showShapes);
  const dialog = element("wa-dialog", "", element("p", "", "Walk with the arrow keys or W, A, S and D.", ...(note ? [` ${note}`] : [])), place, element("div", "jq-walk-foot", lineSwitch.element, notice));
  dialog.label = title;
  dialog.style.setProperty("--width", `${screen.width + 60}px`);
  parent.append(dialog);
  let view: GameView | undefined;
  let frame = 0;
  dialog.addEventListener("wa-after-hide", (event) => {
    if (event.target !== dialog) return;
    cancelAnimationFrame(frame);
    view?.destroy();
    dialog.remove();
  });
  dialog.open = true;
  let opened: GameView;
  try {
    opened = await showGame(place, { images, keys: walkingKeys, scripts: { Walk, Door }, start, screen: { ...screen, background: "#0d1628" }, label, project: files });
  } catch (error) {
    dialog.remove();
    throw error;
  }
  if (!dialog.isConnected) return opened.destroy(); // it was closed while the game was opening
  view = opened;
  Object.assign(place, { game: view }); // for the browser checks

  const inside = new Set<string>();
  let nodes: { path?: string; shapes: readonly ObjectShape[]; node: AnyNode }[] = [];
  const openRoom = (room: string) => {
    const { root } = opened.world;
    nodes = options.shapes(room).map(({ path, shapes }) => ({ path, shapes, node: path === undefined ? root : root.find(path) }));
    inside.clear();
    notice.textContent = "";
    for (const { path, node } of nodes) {
      for (const area of areasIn(node, path === undefined ? nodes.map((one) => one.node) : [])) {
        const name = areaName(path, area.name);
        const tell = () => (notice.textContent = inside.size > 0 ? `In the area ${[...inside].join(" and ")}` : "");
        const note = (is: boolean) => () => {
          inside[is ? "add" : "delete"](name);
          tell();
        };
        area.on("enter", note(true));
        area.on("leave", note(false));
        if (area.visitors.size > 0) note(true)(); // someone started in it
      }
    }
  };
  openRoom(start);
  opened.world.on("room", (room) => {
    dialog.label = room;
    openRoom(room);
  });
  Object.assign(lines, { width: screen.width * 2, height: screen.height * 2 });
  place.append(lines);
  const context = lines.getContext("2d")!;
  const drawLines = () => {
    frame = requestAnimationFrame(drawLines);
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.clearRect(0, 0, screen.width, screen.height);
    if (!showShapes) return;
    const { camera } = opened.world, zoom = camera?.zoom ?? 1, middle = camera?.center ?? { x: 0, y: 0 };
    for (const { path, shapes, node } of nodes) {
      const { x, y } = node.worldPosition, scale = node.worldScale, turn = node.worldTurn;
      const at = (px: number, py: number) => {
        const [ax, ay] = turned([px * scale, py * scale], turn);
        return [screen.width / 2 + (x + ax - middle.x) * zoom, screen.height / 2 + (y + ay - middle.y) * zoom] as const;
      };
      for (const { form, purpose, name } of shapes) paintShape(context, form, COLORS[purpose], at, zoom * scale, purpose === "area" && inside.has(areaName(path, name)));
    }
  };
  drawLines();
}

/** The areas in a node, but not in the ones that have shapes of their own. */
function areasIn(node: AnyNode, without: readonly AnyNode[]): Area[] {
  return node.children.filter((child) => !without.includes(child)).flatMap((child) => [...(child instanceof Area ? [child] : []), ...areasIn(child, without)]);
}
