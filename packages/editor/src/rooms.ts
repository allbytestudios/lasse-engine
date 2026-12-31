// A room is a scene with a camera: pictures, walls and areas, and objects that are placed in it. These functions read and change it.
import type { Size } from "@lasse-engine/core";
import type { NodeFile } from "@lasse-engine/world";
import { inside, number, picturesOf, shownBy, tidy, within, type ObjectPicture, type Spot } from "./objects";
import { change, freeName, type Project } from "./project";
import type { Bounds, Place } from "./shapes";

/** How large a game is on the screen. The camera shows this much, divided by its zoom. */
export const SCREEN = { width: 800, height: 600 };

export const isRoom = (scene: NodeFile): boolean => scene.children?.some((child) => child.kind === "Camera") ?? false;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  /** Whether it goes along with the player. */
  follow: boolean;
  /** It shows nothing beyond these. */
  limits?: Bounds;
}
/** How quickly the camera follows. */
const SMOOTH = 5;

/** An object at its place in a room. */
export interface Thing extends Spot {
  object: string;
  name: string;
  /** The names that lead to it, for `find`. */
  path: string;
}
/** A picture that is part of the room itself, such as the floor. */
export interface RoomPicture extends ObjectPicture {
  /** Whether it is drawn over the objects, such as beams under a roof. */
  front: boolean;
  /** For a picture that is among the objects: how far down it stands, which says what it is in front of. */
  stands?: number;
  /** The game doesn't show it, at least not at first. */
  hidden?: true;
}

interface Found { node: NodeFile; parent: NodeFile; spot: Spot; path: string; front: boolean; stands?: number; hidden?: true }

const nameOf = (node: NodeFile) => String(node.name ?? node.scene ?? node.kind ?? "Node");

/** The nodes of one sort in a room, with where their parents are. */
function findIn(room: NodeFile, wanted: (node: NodeFile) => boolean): Found[] {
  const found: Found[] = [];
  const last = lastWithThings(room);
  const camera = room.children?.find((child) => child.kind === "Camera");
  const look = (parent: NodeFile, spot: Spot, path: string, place: number, above: Pick<Found, "stands" | "hidden"> = {}) => {
    for (const [i, node] of (parent.children ?? []).entries()) {
      const top = parent === room ? i : place;
      const here = path === "" ? nameOf(node) : `${path}/${nameOf(node)}`;
      const at = within(node, spot), more = { ...above, ...(node.visible === false && { hidden: true as const }) };
      if (parent.sorted === true && more.stands === undefined) more.stands = at.y;
      const isWanted = wanted(node);
      if (isWanted) found.push({ node, parent, spot, path: here, front: last >= 0 && top > last, ...more });
      // A backdrop is shown where it is while the camera is at its place.
      if (node.kind === "Backdrop" && Array.isArray(node.pace)) {
        at.x += number(camera?.x, 0) * (1 - (node.pace as number[])[0]!);
        at.y += number(camera?.y, 0) * (1 - (node.pace as number[])[1]!);
      }
      look(node, at, here, top, more);
    }
  };
  look(room, { x: 0, y: 0, scale: 1 }, "", 0);
  return found;
}

/** The place of the last child of a room that has objects in it. What comes after that is drawn over them. */
function lastWithThings(room: NodeFile): number {
  const has = (node: NodeFile): boolean => node.scene !== undefined || node.sorted === true || (node.children?.some(has) ?? false);
  return (room.children ?? []).map(has).lastIndexOf(true);
}

const isThing = (node: NodeFile) => node.scene !== undefined;
const isPicture = (node: NodeFile) => node.kind === "Sprite" || node.kind === "AnimatedSprite";
const things = (room: NodeFile) => findIn(room, isThing);
const pictures = (room: NodeFile) => findIn(room, isPicture);

export const thingsIn = ({ files }: Project, room: string): Thing[] =>
  things(files.scenes[room]!).map(({ node, spot, path }) => ({ ...within(node, spot), object: String(node.scene), name: nameOf(node), path }));

/** The node of a thing, to read or change what belongs to its place. */
export const nodeOfThing = (room: NodeFile, index: number): NodeFile => things(room)[index]!.node;

export const picturesIn = (project: Project, room: string): RoomPicture[] =>
  pictures(project.files.scenes[room]!).map(({ node, spot, front, stands, hidden }) => ({ ...within(node, spot), ...(shownBy(project, node) ?? { sheet: "", cell: 0, mirrored: false }), front,
    ...(stands !== undefined && { stands }), ...(hidden && { hidden }) }));

export function cameraOf({ files }: Project, room: string): Camera {
  const camera = files.scenes[room]!.children!.find((child) => child.kind === "Camera")!;
  const [left, top, right, bottom] = Array.isArray(camera.limits) ? camera.limits as number[] : [];
  return {
    x: number(camera.x, 0), y: number(camera.y, 0), zoom: number(camera.zoom, 1), follow: camera.follow === true,
    ...(bottom !== undefined && { limits: { left: left!, top: top!, right: right!, bottom } }),
  };
}

/** Which picture or thing of a room is drawn, from back to front. */
export type Drawn = { kind: "picture" | "thing"; index: number };

export function drawingOrder(project: Project, room: string): Drawn[] {
  const all = picturesIn(project, room).map(({ front, stands }, index) => ({ front, stands, kind: "picture" as const, index }));
  const flat = all.filter(({ stands }) => stands === undefined);
  const layer = (front: boolean) => flat.filter((one) => one.front === front).map(({ kind, index }) => ({ kind, index }));
  // Lower down is closer. Sorting keeps the order of things at the same height, as the engine does.
  const order = new Map<NodeFile, number>(), number = (node: NodeFile) => {
    order.set(node, order.size);
    node.children?.forEach(number);
  };
  const root = project.files.scenes[room]!, nodesOfThings = things(root), nodesOfPictures = pictures(root);
  number(root);
  const standing = [
    ...thingsIn(project, room).map(({ y }, index) => ({ y, index, kind: "thing" as const, node: nodesOfThings[index]!.node })),
    ...all.flatMap(({ stands: y, index, kind }) => (y === undefined ? [] : [{ y, index, kind, node: nodesOfPictures[index]!.node }])),
  ].sort((a, b) => a.y - b.y || order.get(a.node)! - order.get(b.node)!).map(({ kind, index }) => ({ kind, index }));
  return [...layer(false), ...standing, ...layer(true)];
}

/** The pictures of a thing, where they are in the room. */
export function picturesOfThing(project: Project, { object, x, y, scale, turn, alpha }: Thing): ObjectPicture[] {
  const spot = { x, y, scale, ...(turn !== undefined && { turn }), ...(alpha !== undefined && { alpha }) };
  // Each picture is like a node in the thing.
  return picturesOf(project, object).map((picture) => ({ ...picture, ...within({ ...picture }, spot) }));
}

/**
 * Artists often draw the parts of a room on canvases of the same size, so that they fit when they are put on top of each other. This finds the place for a picture that
 * is as large as one that is already in the room. `sizeOf` gives the size of a frame of a sheet.
 */
export function matchingPlace(project: Project, room: string, picture: Pick<ObjectPicture, "x" | "y" | "scale" | "sheet">, sizeOf: (sheet: string) => Size): Place | undefined {
  const feetOf = (sheet: string, { width, height } = sizeOf(sheet)) => project.files.sheets[sheet]!.feet ?? [width / 2, height / 2];
  const own = sizeOf(picture.sheet);
  const other = picturesIn(project, room).find(({ sheet, scale, mirrored }) => {
    const size = sizeOf(sheet);
    return size.width === own.width && size.height === own.height && scale === picture.scale && !mirrored;
  });
  if (!other) return undefined;
  const [feetX, feetY] = feetOf(picture.sheet), [otherX, otherY] = feetOf(other.sheet);
  return [tidy(other.x + (feetX - otherX) * other.scale - picture.x), tidy(other.y + (feetY - otherY) * other.scale - picture.y)];
}

// Changes

/** A room as large as a picture, with walls along its edge. The camera shows all of it, or follows the player if it is larger than the screen. */
export function newRoom(floor?: { sheet: string; box: Bounds }): NodeFile {
  const width = floor ? floor.box.right - floor.box.left : 400, height = floor ? floor.box.bottom - floor.box.top : 300;
  const fits = Math.min(SCREEN.width / width, SCREEN.height / height, 4), large = fits < 1;
  const x = Math.round(width / 2), y = Math.round(height / 2);
  return { children: [
    { kind: "Camera", name: "camera", zoom: large ? 1 : tidy(fits), ...(large && { follow: true, smooth: SMOOTH, limits: [-x, -y, x, y] }) },
    // The middle of the picture is the middle of the room, wherever its feet are.
    ...(floor ? [{ kind: "Sprite", name: "floor", sheet: floor.sheet, x: tidy(-(floor.box.left + floor.box.right) / 2), y: tidy(-(floor.box.top + floor.box.bottom) / 2) }] : []),
    { kind: "Solid", name: "walls", children: [{ kind: "Shape", outline: [[-x, -y], [x, -y], [x, y], [-x, y]] }] },
    { name: "things", sorted: true, children: [] },
  ] };
}

function place(node: NodeFile, { x, y, scale }: Partial<Spot>, parent: Spot): void {
  if (x !== undefined || y !== undefined) {
    const now = within(node, parent), [ownX, ownY] = inside([x ?? now.x, y ?? now.y], parent);
    if (x !== undefined || parent.turn) node.x = ownX;
    if (y !== undefined || parent.turn) node.y = ownY;
  }
  if (scale === undefined) return;
  node.scale = tidy(scale / parent.scale);
  if (node.scale === 1) delete node.scale;
}

/** The names of the nodes next to each other in a parent. */
const taken = (parent: NodeFile, except?: NodeFile) => Object.fromEntries((parent.children ?? []).filter((child) => child !== except).map((child) => [nameOf(child), true]));

/** Places an object. It is the last one in `thingsIn`, unless the room has more groups of things. */
export function addThing(project: Project, room: string, object: string, x: number, y: number): Project {
  return change(project, ({ scenes }) => {
    const root = scenes[room]!;
    let group = root.children!.find((child) => child.sorted === true);
    if (!group) root.children!.push(group = { name: freeName("things", taken(root)), sorted: true, children: [] });
    const node: NodeFile = { scene: object, name: freeName(object, taken(group)) };
    place(node, { x, y }, within(group, { x: 0, y: 0, scale: 1 }));
    (group.children ??= []).push(node);
  });
}

export function setThing(project: Project, room: string, index: number, to: Partial<Spot>): Project {
  return change(project, ({ scenes }) => {
    const { node, spot } = things(scenes[room]!)[index]!;
    place(node, to, spot);
  });
}

/** The names that a thing can't have, because something next to it has them. */
export function namesBesideThing({ files }: Project, room: string, index: number): string[] {
  const { node, parent } = things(files.scenes[room]!)[index]!;
  return Object.keys(taken(parent, node));
}

export function renameThing(project: Project, room: string, index: number, name: string): Project {
  return change(project, ({ scenes }) => (things(scenes[room]!)[index]!.node.name = name));
}

/** Puts the same thing next to it. It comes right after it in `thingsIn`. */
export function copyThing(project: Project, room: string, index: number, away: number): Project {
  return change(project, ({ scenes }) => {
    const { node, parent, spot } = things(scenes[room]!)[index]!;
    const at = within(node, spot);
    const copy = { ...structuredClone(node), name: freeName(String(node.scene), taken(parent)) };
    place(copy, { x: at.x + away, y: at.y + away }, spot);
    parent.children!.splice(parent.children!.indexOf(node) + 1, 0, copy);
  });
}

function remove({ node, parent }: Found): void {
  parent.children = parent.children!.filter((child) => child !== node);
}

export function removeThing(project: Project, room: string, index: number): Project {
  return change(project, ({ scenes }) => remove(things(scenes[room]!)[index]!));
}

/** Adds a picture to the room itself, behind the objects. Ask `picturesIn` for its place: it is the last one that isn't in front. */
export function addPicture(project: Project, room: string, sheet: string, x: number, y: number): Project {
  return change(project, ({ scenes }) => {
    const root = scenes[room]!, children = root.children!;
    const node: NodeFile = { kind: "Sprite", name: freeName(sheet.replaceAll("/", "-"), taken(root)), sheet };
    place(node, { x, y }, { x: 0, y: 0, scale: 1 });
    children.splice(behind(root), 0, node);
  });
}

/** The place in the list of children after the last picture that is behind the objects. */
function behind(root: NodeFile): number {
  const children = root.children!, last = lastWithThings(root);
  const end = last < 0 ? children.length : last;
  return children.slice(0, end).map((child) => isPicture(child)).lastIndexOf(true) + 1 || Math.min(1, end);
}

export function setPicture(project: Project, room: string, index: number, to: Partial<Spot>): Project {
  return change(project, ({ scenes }) => {
    const { node, spot } = pictures(scenes[room]!)[index]!;
    place(node, to, spot);
  });
}

/** Draws a picture over the objects, or behind them. */
export function setFront(project: Project, room: string, index: number, front: boolean): Project {
  return change(project, ({ scenes }) => {
    const root = scenes[room]!, found = pictures(root)[index]!;
    if (found.front === front) return;
    const at = within(found.node, found.spot);
    remove(found);
    place(found.node, at, { x: 0, y: 0, scale: 1 });
    root.children!.splice(front ? root.children!.length : behind(root), 0, found.node);
  });
}

export function removePicture(project: Project, room: string, index: number): Project {
  return change(project, ({ scenes }) => remove(pictures(scenes[room]!)[index]!));
}

export function setCamera(project: Project, room: string, { follow, limits, ...to }: Partial<Omit<Camera, "limits">> & { limits?: Bounds | "none" }): Project {
  return change(project, ({ scenes }) => {
    const camera = scenes[room]!.children!.find((child) => child.kind === "Camera")!;
    for (const [key, value] of Object.entries(to)) camera[key] = tidy(value);
    if (follow === true) Object.assign(camera, { follow, smooth: SMOOTH });
    if (follow === false) for (const key of ["follow", "smooth"]) delete camera[key];
    if (limits === "none") delete camera.limits;
    else if (limits) camera.limits = [limits.left, limits.top, limits.right, limits.bottom].map(tidy);
  });
}
