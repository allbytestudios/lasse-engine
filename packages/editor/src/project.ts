// What the editor changes, as plain functions: each takes a project and returns a new one.
import type { Direction } from "@lasse-engine/core";
import type { AnimationFile, NodeFile, ProjectFile, SheetFile } from "@lasse-engine/world";

export interface Project {
  files: ProjectFile;
  /** The pictures by name, as `data:` addresses, so that a project is one piece of data. */
  pictures: Readonly<Record<string, string>>;
}

export type Frame = NonNullable<AnimationFile["frames"]>[number];
export type Repeat = NonNullable<AnimationFile["repeat"]>;
export const FRAMES_PER_SECOND = 10;

export const emptyProject = (): Project => ({ files: { sheets: {}, animations: {}, scenes: {} }, pictures: {} });

export function change(project: Project, edit: (files: ProjectFile & { animations: NonNullable<ProjectFile["animations"]> }) => void): Project {
  const files = structuredClone(project.files);
  edit(Object.assign(files, { animations: files.animations ?? {} }));
  return { ...project, files };
}

/** The name, or with a number behind it if it is taken. */
export function freeName(name: string, taken: object): string {
  if (!Object.hasOwn(taken, name)) return name;
  for (let i = 2; ; i++) if (!Object.hasOwn(taken, `${name}-${i}`)) return `${name}-${i}`;
}

/** Puts something under another name, at the same place. */
function rename<T>(all: Record<string, T>, from: string, to: string): Record<string, T> {
  return Object.fromEntries(Object.entries(all).map(([name, value]) => [name === from ? to : name, value]));
}

/** Everything a node can look like: as it is, and in each of its states. */
const looksOf = (node: NodeFile): { [property: string]: unknown }[] => [node, ...(node.states ?? [])];

export function eachNode(files: ProjectFile, visit: (node: NodeFile) => void): void {
  const go = (node: NodeFile) => {
    visit(node);
    node.children?.forEach(go);
  };
  Object.values(files.scenes).forEach(go);
}

// Sheets

export function addSheet(project: Project, name: string, picture: string, cut: Omit<SheetFile, "image">): Project {
  const added = change(project, (files) => (files.sheets[name] = { image: name, ...cut }));
  return { ...added, pictures: { ...project.pictures, [name]: picture } };
}

/** Changes how a sheet is cut. Animations keep showing the same places of the picture. Frames that no longer exist are taken out. */
export function cutSheet(project: Project, name: string, cut: Partial<SheetFile>): Project {
  const before = project.files.sheets[name]!;
  const { columns: old = 1 } = before;
  const { columns = 1, rows = 1 } = { ...before, ...cut };
  const moved = (cell: number) => {
    const column = cell % old, row = Math.floor(cell / old);
    return column < columns && row < rows ? row * columns + column : undefined;
  };
  return change(project, (files) => {
    Object.assign(files.sheets[name]!, cut);
    if (columns === old && rows === (before.rows ?? 1)) return;
    for (const animation of animationsOf(files, name)) {
      if (animation.frames) Object.assign(animation, moveCues(animation, kept(animation.frames, (frame) => moved(cellOf(frame)) !== undefined)));
      const frames = animation.frames?.flatMap((frame): Frame[] => {
        const cell = moved(cellOf(frame));
        return cell === undefined ? [] : [typeof frame === "number" ? cell : { ...frame, cell }];
      });
      if (frames) animation.frames = frames.length > 0 ? frames : [0];
    }
    eachNode(files, (node) => {
      for (const look of looksOf(node)) if (look.sheet === name && typeof look.cell === "number") look.cell = moved(look.cell) ?? 0;
    });
  });
}

export function renameSheet(project: Project, from: string, to: string): Project {
  return change(project, (files) => {
    files.sheets = rename(files.sheets, from, to);
    for (const animation of animationsOf(files, from)) animation.sheet = to;
    eachNode(files, (node) => { for (const look of looksOf(node)) if (look.sheet === from) look.sheet = to; });
  });
}

/** What shows a sheet, in words. It can only be deleted when nothing does. */
export function usesOfSheet({ files }: Project, sheet: string): string[] {
  const uses = Object.entries(files.animations ?? {}).flatMap(([set, animations]) =>
    Object.entries(animations).filter(([, animation]) => animation.sheet === sheet).map(([name]) => `${set}, ${name}`));
  for (const [scene, root] of Object.entries(files.scenes)) {
    eachNode({ ...files, scenes: { [scene]: root } }, (node) => { if (looksOf(node).some((look) => look.sheet === sheet)) uses.push(`the scene ${scene}`); });
  }
  return uses;
}

export function removeSheet(project: Project, name: string): Project {
  const { image } = project.files.sheets[name]!;
  const removed = change(project, (files) => delete files.sheets[name]);
  if (Object.values(removed.files.sheets).some((sheet) => sheet.image === image)) return removed;
  const { [image]: _, ...pictures } = project.pictures;
  return { ...removed, pictures };
}

// Animations

const animationsOf = (files: ProjectFile, sheet: string) =>
  Object.values(files.animations ?? {}).flatMap((set) => Object.values(set)).filter((animation) => animation.sheet === sheet);

export const cellOf = (frame: Frame): number => (typeof frame === "number" ? frame : frame.cell);
export const secondsOf = (frame: Frame, { framesPerSecond = FRAMES_PER_SECOND }: AnimationFile): number =>
  (typeof frame === "number" ? undefined : frame.seconds) ?? 1 / framesPerSecond;
/** The same frame with another time of its own, or without one. */
const timed = (frame: Frame, seconds: number | undefined): Frame => {
  const offset = typeof frame === "number" ? undefined : frame.offset;
  return seconds === undefined && !offset ? cellOf(frame) : { cell: cellOf(frame), ...(seconds !== undefined && { seconds }), ...(offset && { offset }) };
};
/** Cues stay with their frames. `to` says where a frame goes, or nothing when it is removed. */
export const moveCues = ({ cues }: AnimationFile, to: (frame: number) => number | undefined): Partial<AnimationFile> => (cues ? { cues: cues.flatMap((cue) => { if (cue.frame === undefined) return [cue]; const frame = to(cue.frame); return frame === undefined ? [] : [{ ...cue, frame }]; }) } : {});
/** Where the frames go when only some of them stay. */
const kept = (frames: readonly Frame[], stays: (frame: Frame) => boolean) => (at: number): number | undefined => (frames[at] !== undefined && stays(frames[at]) ? frames.slice(0, at).filter(stays).length : undefined);

/** Its frames. An animation that doesn't name any has all cells of its sheet. */
export function framesOf({ files }: Project, animation: AnimationFile): Frame[] {
  const { columns = 1, rows = 1 } = files.sheets[animation.sheet]!;
  return animation.frames ?? Array.from({ length: columns * rows }, (_, i) => i);
}

/** The places in `frames` in the order in which they are shown, once through. */
export function playOrder(count: number, repeat: Repeat = "loop"): number[] {
  const there = Array.from({ length: count }, (_, i) => i);
  return repeat === "back-and-forth" ? [...there, ...there.slice(1, -1).reverse()] : there;
}

/** How long it takes, once through. */
export function lengthOf(project: Project, animation: AnimationFile): number {
  const frames = framesOf(project, animation);
  return playOrder(frames.length, animation.repeat).reduce((sum, i) => sum + secondsOf(frames[i]!, animation), 0);
}

export function addSet(project: Project, set: string): Project {
  return change(project, (files) => (files.animations[set] = {}));
}

export function renameSet(project: Project, from: string, to: string): Project {
  return change(project, (files) => {
    files.animations = rename(files.animations, from, to);
    eachNode(files, (node) => { if (node.animations === from) node.animations = to; });
  });
}

export function removeSet(project: Project, set: string): Project {
  return change(project, (files) => delete files.animations[set]);
}

/** Adds an animation, or replaces the one with that name. Makes the set if it isn't there. */
export function putAnimation(project: Project, set: string, name: string, animation: AnimationFile): Project {
  return change(project, (files) => ((files.animations[set] ??= {})[name] = animation));
}

export function renameAnimation(project: Project, set: string, from: string, to: string): Project {
  return change(project, (files) => {
    files.animations[set] = rename(files.animations[set]!, from, to);
    eachNode(files, (node) => { if (node.animations === set) for (const look of looksOf(node)) if (look.play === from) look.play = to; });
  });
}

/** The scenes that show a set of animations, or that start with one of them. */
export function scenesWith({ files }: Project, set: string, name?: string): string[] {
  return Object.entries(files.scenes).filter(([scene, root]) => {
    let uses = false;
    eachNode({ ...files, scenes: { [scene]: root } }, (node) => { uses ||= node.animations === set && (name === undefined || looksOf(node).some((look) => look.play === name)); });
    return uses;
  }).map(([scene]) => scene);
}

export function removeAnimation(project: Project, set: string, name: string): Project {
  return change(project, (files) => delete files.animations[set]![name]);
}

/** Lets an animation show another sheet. Frames that the other sheet doesn't have are taken out. */
export function useSheet(project: Project, set: string, name: string, sheet: string): Project {
  const animation = project.files.animations![set]![name]!;
  const { columns = 1, rows = 1 } = project.files.sheets[sheet]!;
  const all = framesOf(project, animation), stays = (frame: Frame) => cellOf(frame) < columns * rows, frames = all.filter(stays);
  return putAnimation(project, set, name, { ...animation, ...moveCues(animation, kept(all, stays)), sheet, frames: frames.length > 0 ? frames : [0] });
}

/** Gives a frame its own time, or with `undefined` the time of the animation. */
export function setSeconds(frames: readonly Frame[], at: number, seconds: number | undefined): Frame[] {
  return frames.map((frame, i) => (i !== at ? frame : timed(frame, seconds)));
}

export function moveFrame(frames: readonly Frame[], from: number, to: number): Frame[] {
  const moved = [...frames];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

// Directions

/** In the order in which they are asked for. */
export const directions = ["down", "downRight", "right", "upRight", "up", "downLeft", "left", "upLeft"] as const satisfies readonly Direction[];
export const mirrorOf: Partial<Record<Direction, Direction>> = {
  downRight: "downLeft", right: "left", upRight: "upLeft", downLeft: "downRight", left: "right", upLeft: "upRight",
};

/** `walk-left` is the direction `left` of `walk`. */
export function splitName(name: string): { base: string; direction?: Direction } {
  const direction = directions.find((known) => name.endsWith(`-${known}`));
  return direction ? { base: name.slice(0, -direction.length - 1), direction } : { base: name };
}

export function addDirections(project: Project, set: string, base: string, animations: Partial<Record<Direction, AnimationFile>>): Project {
  return change(project, (files) => {
    for (const direction of directions) {
      const animation = animations[direction];
      if (animation) (files.animations[set] ??= {})[`${base}-${direction}`] = structuredClone(animation);
    }
  });
}

/** The other animations with the same name before the direction. */
export function otherDirections({ files }: Project, set: string, name: string): string[] {
  const { base, direction } = splitName(name);
  if (!direction) return [];
  return directions.map((other) => `${base}-${other}`).filter((other) => other !== name && Object.hasOwn(files.animations![set]!, other));
}

/** Gives the other directions the same timing. The times of single frames only go along when there are as many frames. */
export function shareTiming(project: Project, set: string, name: string): Project {
  const from = project.files.animations![set]![name]!, own = framesOf(project, from);
  return change(project, (files) => {
    for (const other of otherDirections(project, set, name)) {
      const animation = files.animations[set]![other]!;
      Object.assign(animation, { framesPerSecond: from.framesPerSecond ?? FRAMES_PER_SECOND, repeat: from.repeat ?? "loop" });
      const frames = framesOf(project, animation);
      if (frames.length !== own.length) continue;
      animation.frames = frames.map((frame, i) => {
        const like = own[i]!;
        return timed(frame, typeof like === "number" ? undefined : like.seconds);
      });
    }
  });
}
