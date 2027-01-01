import { Flag, Happened, Int, Kind, Num } from "./layout";
import { has, int, num, setFlag, setInt, setNum, used } from "./nodes";
import { report } from "./events";

/** Keeps rounding error from showing the previous picture for one update too long. */
const EARLY = 1e-6;

class Animation {
  sheet: i32 = 0;
  mirrored: bool = false;
  repeat: bool = false;
  cells: Array<i32> = [];
  /** When each frame ends, in seconds from the start. */
  ends: Array<f64> = [];
  /** How far the picture of each frame is moved, in pixels of the sheet. */
  moved: Array<f64> = [];
}
const animations = new Array<Animation>();

export function addAnimation(sheet: i32, mirrored: bool, repeat: bool): i32 {
  const animation = new Animation();
  animation.sheet = sheet;
  animation.mirrored = mirrored;
  animation.repeat = repeat;
  return animations.push(animation) - 1;
}

export function addFrame(animation: i32, cell: i32, seconds: f64, x: f64, y: f64): void {
  animations[animation].moved.push(x);
  animations[animation].moved.push(y);
  const ends = animations[animation].ends;
  animations[animation].cells.push(cell);
  ends.push((ends.length > 0 ? ends[ends.length - 1] : 0) + seconds);
}

export function isMirrored(node: i32): bool {
  const animation = int(node, Int.animation);
  return animation >= 0 && animations[animation].mirrored;
}

/** How far the picture that is showing is moved: across, or down with `part` 1. */
export function movedBy(node: i32, part: i32): f64 {
  const animation = int(node, Int.animation);
  return animation >= 0 ? animations[animation].moved[int(node, Int.frame) * 2 + part] : 0;
}

export function play(node: i32, animation: i32): void {
  setInt(node, Int.animation, animation);
  setNum(node, Num.seconds, 0);
  setFlag(node, Flag.playing, true);
  show(node);
}

/** Goes to the start of a frame. A playing animation goes on from there. */
export function showFrame(node: i32, frame: i32): void {
  if (int(node, Int.animation) < 0) return;
  const ends = animations[int(node, Int.animation)].ends;
  const to = max(0, min(frame, ends.length - 1));
  setNum(node, Num.seconds, to > 0 ? ends[to - 1] : 0);
  show(node);
}

export function animate(dt: f64): void {
  for (let node = 0; node < used; node++) animateOne(node, dt);
}

export function animateOne(node: i32, dt: f64): void {
  if (int(node, Int.kind) != Kind.AnimatedSprite || !has(node, Flag.playing) || int(node, Int.animation) < 0) return;
  const animation = animations[int(node, Int.animation)], ends = animation.ends;
  const length = ends[ends.length - 1];
  let seconds = num(node, Num.seconds) + dt * num(node, Num.speed);
  if (seconds + EARLY >= length) {
    if (animation.repeat) seconds = max<f64>(0, seconds % length);
    else {
      seconds = length;
      setFlag(node, Flag.playing, false);
      report(Happened.end, node, -1);
    }
  }
  setNum(node, Num.seconds, seconds);
  show(node);
}

function show(node: i32): void {
  const animation = animations[int(node, Int.animation)], cells = animation.cells, ends = animation.ends;
  let seconds = num(node, Num.seconds) + EARLY;
  if (animation.repeat && seconds >= ends[ends.length - 1]) seconds = 0;
  let frame = 0;
  while (frame < cells.length - 1 && ends[frame] <= seconds) frame++;
  setInt(node, Int.sheet, animation.sheet);
  setInt(node, Int.cell, cells[frame]);
  setInt(node, Int.frame, frame);
}
