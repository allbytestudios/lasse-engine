// Doors between rooms. A door is an object with the script `Door`. Where it leads is a setting of each place where it stands.
import { stepToward, type Direction } from "@lasse-engine/core";
import type { NodeFile } from "@lasse-engine/world";
import { number, shaped, type Spot } from "./objects";
import { change, directions, type Project } from "./project";
import { isRoom, nodeOfThing, thingsIn } from "./rooms";
import type { Bounds, Form } from "./shapes";

export interface Way {
  /** The room behind it, or "" for none yet. */
  to: string;
  /** The door in that room where someone comes out, as the names that lead to it. */
  at: string;
  /** Which way someone looks who comes out of this one, and how far in front of it they stand. */
  facing: Direction;
  distance: number;
}

/** The area of a door where someone walks in. It can't do without. */
export const ENTRY = "entry";
const DISTANCE = 40;

export const isDoor = ({ files }: Project, object: string): boolean => files.scenes[object]?.scripts?.Door !== undefined;

/** A door with a picture. Its entry is at the foot of the picture and sticks out a little, so that someone in front of the wall touches it. */
export function door(sheet: string, { left, right, top, bottom }: Bounds): NodeFile {
  const tall = bottom - top, reach = Math.max(4, Math.round(tall / 8));
  return {
    scripts: { Door: { distance: Math.max(16, Math.round(tall * 0.6)) } },
    children: [{ kind: "Sprite", name: "picture", sheet }, area({ kind: "box", x: (left + right) / 2, y: bottom, width: Math.max(4, Math.round((right - left) * 0.8)), height: reach * 2 })],
  };
}

/** A place that leads to another room without looking like a door, such as the end of a road. */
export const exit = (): NodeFile => ({ scripts: { Door: { distance: DISTANCE } }, children: [area({ kind: "box", x: 0, y: 0, width: 60, height: 20 })] });

const area = (form: Form): NodeFile => ({ kind: "Area", name: ENTRY, children: [shaped(form)] });

/** Where a thing in a room leads. Undefined if it isn't a door. */
export function wayOf(project: Project, room: string, index: number): Way | undefined {
  const thing = thingsIn(project, room)[index];
  if (!thing || !isDoor(project, thing.object)) return undefined;
  const { to = "", at = "", facing, distance } = { ...project.files.scenes[thing.object]!.scripts!.Door, ...nodeOfThing(project.files.scenes[room]!, index).scripts?.Door };
  return { to: String(to), at: String(at), facing: directions.find((one) => one === facing) ?? "down", distance: number(distance, DISTANCE) };
}

/** The doors in a room, with the names that lead to them. */
export const doorsIn = (project: Project, room: string): { index: number; path: string }[] =>
  thingsIn(project, room).flatMap(({ object, path }, index) => (isDoor(project, object) ? [{ index, path }] : []));

export function setWay(project: Project, room: string, index: number, way: Partial<Way>): Project {
  return change(project, ({ scenes }) => {
    const scripts = (nodeOfThing(scenes[room]!, index).scripts ??= {});
    scripts.Door = { ...scripts.Door, ...way };
  });
}

/** Leads a door to a room. It comes out at a door there that already leads back or that leads nowhere yet, and that one then leads back. */
export function connect(project: Project, room: string, index: number, to: string): Project {
  const from = thingsIn(project, room)[index]!.path;
  const others = to === "" ? [] : doorsIn(project, to).filter((other) => to !== room || other.index !== index).map((other) => ({ ...other, way: wayOf(project, to, other.index)! }));
  const back = others.find(({ way }) => way.to === room && way.at === from) ?? others.find(({ way }) => way.to === "") ?? others.find(({ way }) => way.to === room) ?? others[0];
  const led = setWay(project, room, index, { to, at: back?.path ?? "" });
  return back?.way.to === "" ? setWay(led, to, back.index, { to: room, at: from }) : led;
}

/** Where someone stands who comes out of a door, in the room. */
export function arrivalAt({ x, y, scale }: Spot, { facing, distance }: Way): { x: number; y: number } {
  const step = stepToward(facing);
  return { x: x + step.x * distance * scale, y: y + step.y * distance * scale };
}

/** The other rooms with a door to this one. */
export const roomsWithDoorTo = (project: Project, room: string): string[] =>
  Object.keys(project.files.scenes).filter((other) => other !== room && isRoom(project.files.scenes[other]!) && doorsIn(project, other).some(({ index }) => wayOf(project, other, index)!.to === room));

/** After a room was renamed or things in it were: doors that led there still do. `rename` gives the new names, or "" for something that is gone. */
export function redirect(project: Project, room: string, to: string, rename: (path: string) => string): Project {
  return change(project, ({ scenes }) => {
    const look = (node: NodeFile) => {
      const way = node.scripts?.Door;
      if (way?.to === room) Object.assign(way, { to }, typeof way.at === "string" && { at: rename(way.at) });
      node.children?.forEach(look);
    };
    Object.values(scenes).forEach(look);
  });
}
