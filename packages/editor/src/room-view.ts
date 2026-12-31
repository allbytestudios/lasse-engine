// A room with everything in it, to place and move things.
import { stepToward, type Direction } from "@lasse-engine/core";
import { around, visiblePart, type ObjectShape } from "./objects";
import { COLORS, paintShape } from "./paint-shapes";
import { SCREEN, type Camera, type Drawn } from "./rooms";
import { boundsOf, distanceToLine, isInside, type Bounds, type Form, type Place } from "./shapes";
import { NEAR, ShapeTool, type ShapeToolOptions } from "./shape-tool";
import { arrowStep, Stage, type Drag, type OpenPicture, type ToScreen } from "./stage";

export type RoomItem = Drawn | { kind: "shape"; index: number } | { kind: "camera"; index: 0 };
export const isSame = (a: RoomItem | undefined, b: RoomItem | undefined) => a?.kind === b?.kind && a?.index === b?.index;

export interface RoomLook {
  /** From back to front. */
  drawn: readonly { item: Drawn; x: number; y: number; pictures: readonly OpenPicture[]; shapes: readonly ObjectShape[] }[];
  /** The walls and areas of the room itself. */
  shapes: readonly ObjectShape[];
  /** Where someone comes out of the chosen door, and the way they look. */
  arrival: { x: number; y: number; facing: Direction } | undefined;
  showShapes: boolean;
  camera: Camera;
  chosen: RoomItem | undefined;
}

export interface RoomViewOptions extends ShapeToolOptions {
  onChoose(item: RoomItem | undefined): void;
  onMove(item: RoomItem, x: number, y: number): void;
  onDelete(item: RoomItem): void;
  onCopy(item: RoomItem): void;
  /** An object was dropped here from the list. */
  onDrop(object: string, place: Place): void;
}

/** How objects are named while they are dragged from the list. */
export const DRAGGED = "text/x-jacquard-object";
const EMPTY = { left: -8, top: -16, right: 8, bottom: 0 };

const frameOf = ({ x, y, zoom }: Camera): Form => ({ kind: "box", x, y, width: SCREEN.width / zoom, height: SCREEN.height / zoom });

export class RoomView extends Stage {
  private look: RoomLook | undefined;
  private readonly tool: ShapeTool;

  constructor(private readonly options: RoomViewOptions) {
    super("The room. Move what is chosen with the arrow keys, and remove it with Delete.", options.onDone);
    this.tool = new ShapeTool(options);
    this.canvas.addEventListener("dragover", (event) => event.preventDefault());
    this.canvas.addEventListener("drop", (event) => {
      const object = event.dataTransfer?.getData(DRAGGED);
      if (!object) return; // files are for the page
      event.preventDefault();
      event.stopPropagation();
      options.onDrop(object, this.placeOf(event));
    });
  }

  show(look: RoomLook): void {
    if (!isSame(look.chosen, this.look?.chosen)) this.tool.forgetCorner();
    this.look = look;
    this.draw();
  }

  protected bounds(): Bounds | undefined {
    if (!this.look) return undefined;
    const { camera, shapes, drawn } = this.look;
    return around([boundsOf(frameOf(camera)), ...shapes.map(({ form }) => boundsOf(form)), ...drawn.map((one) => this.boxOf(one))]);
  }

  /** What can be seen of something, in the room. */
  private boxOf({ x, y, pictures, shapes }: RoomLook["drawn"][number]): Bounds {
    const visible = visiblePart(pictures.map((one) => ({ ...one, pixels: one.picture.pixels })));
    // Something without a picture, such as a way out, is as large as its shapes.
    return visible ?? (shapes.length > 0 ? around(shapes.map(({ form }) => boundsOf(form))) : undefined) ?? { left: x + EMPTY.left, top: y + EMPTY.top, right: x + EMPTY.right, bottom: y };
  }

  protected paint(context: CanvasRenderingContext2D, at: ToScreen, zoom: number): void {
    const { drawn, shapes, showShapes, camera, chosen, arrival } = this.look!;
    for (const { pictures } of drawn) for (const picture of pictures) this.paintPicture(context, picture, at, zoom);
    if (showShapes) for (const { form, purpose } of [...drawn.flatMap((one) => one.shapes), ...shapes]) paintShape(context, form, COLORS[purpose], at, zoom);
    // What the camera shows.
    context.setLineDash([6, 5]);
    context.strokeStyle = chosen?.kind === "camera" ? "#ffffff" : "#9fb4e8";
    context.lineWidth = chosen?.kind === "camera" ? 2 : 1;
    const frame = boundsOf(frameOf(camera)), [left, top] = at(frame.left, frame.top), [right, bottom] = at(frame.right, frame.bottom);
    context.strokeRect(left, top, right - left, bottom - top);
    context.setLineDash([]);
    if (!chosen || chosen.kind === "camera") return;
    if (chosen.kind === "shape") {
      if (shapes[chosen.index]) this.tool.paint(context, shapes[chosen.index]!, at, zoom);
      return;
    }
    const one = drawn.find(({ item }) => isSame(item, chosen));
    if (!one) return;
    const box = this.boxOf(one), [x, y] = at(box.left, box.top), [endX, endY] = at(box.right, box.bottom), [feetX, feetY] = at(one.x, one.y);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 1.5;
    context.strokeRect(x, y, endX - x, endY - y);
    context.fillStyle = "#ff6b6b";
    context.fillRect(feetX - 6, feetY - 0.5, 13, 1.5);
    context.fillRect(feetX - 0.5, feetY - 6, 1.5, 13);
    if (!arrival) return;
    // Someone who stands there, with a line for the way they look.
    const step = stepToward(arrival.facing), [standX, standY] = at(arrival.x, arrival.y);
    context.strokeStyle = "#ffd166";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(standX, standY, 6, 0, Math.PI * 2);
    context.moveTo(standX + step.x * 6, standY + step.y * 6);
    context.lineTo(standX + step.x * 16, standY + step.y * 16);
    context.stroke();
  }

  protected press(place: Place, zoom: number): Drag | undefined {
    const { drawn, shapes, showShapes, camera, chosen } = this.look!;
    const inBox = ({ left, top, right, bottom }: Bounds) => place[0] >= left && place[0] <= right && place[1] >= top && place[1] <= bottom;
    if (chosen?.kind === "shape" && shapes[chosen.index]) {
      const { form } = shapes[chosen.index]!;
      const drag = this.tool.dragHandle(chosen.index, form, place, zoom);
      if (drag) return drag;
    }
    const near = (form: Form) => distanceToLine(form, place) * zoom <= NEAR;
    // The thing that is chosen comes first, so that it can also be moved from behind another one.
    const same = drawn.find(({ item }) => isSame(item, chosen));
    if (same?.item.kind === "thing" && inBox(this.boxOf(same))) return this.moving(same.item, same, place);
    if (chosen?.kind === "camera" && near(frameOf(camera))) return this.moving({ kind: "camera", index: 0 }, camera, place);
    // Then things from front to back. Pictures are chosen in the list: the floor is under everything, so every click would hit it.
    const thing = drawn.filter(({ item }) => item.kind === "thing").reverse().find((one) => inBox(this.boxOf(one)));
    if (thing) return this.moving(thing.item, thing, place);
    // Walls are around the whole room, so only their lines count. An area can be taken anywhere in it.
    const wall = showShapes ? shapes.map(({ form, purpose }) => near(form) || (purpose === "area" && isInside(form, place))).lastIndexOf(true) : -1;
    if (wall >= 0) {
      this.choose({ kind: "shape", index: wall });
      return this.tool.dragShape(wall, shapes[wall]!.form, place);
    }
    // A picture that was chosen in the list, such as the floor.
    if (same && inBox(this.boxOf(same))) return this.moving(same.item, same, place);
    return near(frameOf(camera)) ? this.moving({ kind: "camera", index: 0 }, camera, place) : undefined;
  }

  private choose(item: RoomItem): void {
    if (!isSame(item, this.look!.chosen)) this.options.onChoose(item);
  }

  private moving(item: RoomItem, { x, y }: { x: number; y: number }, from: Place): Drag {
    this.choose(item);
    return { move: (to) => this.options.onMove(item, ...this.options.snap([x + to[0] - from[0], y + to[1] - from[1]])) };
  }

  protected clickNothing(): void {
    this.options.onChoose(undefined);
  }

  protected key(event: KeyboardEvent): void {
    if (!this.look?.chosen || event.altKey) return;
    const { chosen, drawn, shapes, camera } = this.look;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      this.options.onCopy(chosen);
    }
    if (event.ctrlKey || event.metaKey) return;
    if (chosen.kind === "shape") {
      this.tool.key(event, chosen.index, shapes[chosen.index]!.form);
      return;
    }
    const step = arrowStep(event), at = chosen.kind === "camera" ? camera : drawn.find(({ item }) => isSame(item, chosen))!;
    if (step) {
      event.preventDefault();
      this.options.onMove(chosen, at.x + step[0], at.y + step[1]);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      this.options.onDelete(chosen);
    }
  }
}
