// The engine's core. Everything that is done for every node in every update happens here.
import { clearEvents, eventCount as events, events as eventTable } from "./events";
import { animate } from "./animate";
import { forget, forgetLists, list, notice } from "./collide";
import { drawCount as drawings, drawing } from "./draw";
import { attach as attachNode, detach as detachNode, numbers, place, points, release, used, whole } from "./nodes";
import { way } from "./way";

export { create, reserve } from "./nodes";
export { contains, move, takeBack } from "./collide";
export { avoid, findWay } from "./way";
export { addAnimation, addFrame, animateOne, play, showFrame } from "./animate";
export { draw } from "./draw";

export function attach(node: i32, parent: i32, before: i32): void {
  attachNode(node, parent, before);
  forgetLists();
}

/** Takes one node out for good. Its children have to be removed first. */
export function remove(node: i32): void {
  detachNode(node);
  forget(node);
  release(node);
  forgetLists();
}

/** Comes before the scripts: finds out where everything is and what blocks. */
export function begin(root: i32): void {
  place(root);
  list();
}

/** Comes after the scripts: who is where, and the animations. */
export function finish(root: i32, dt: f64): void {
  clearEvents();
  place(root);
  list();
  notice();
  animate(dt);
}

// Where the tables are now. They move when they grow, so ask again after anything that adds.
export function numbersAt(): usize { return changetype<usize>(numbers); }
export function numbersLength(): i32 { return numbers.length; }
export function wholeAt(): usize { return changetype<usize>(whole); }
export function wholeLength(): i32 { return whole.length; }
export function pointsAt(): usize { return changetype<usize>(points); }
export function pointsLength(): i32 { return points.length; }
export function drawingAt(): usize { return changetype<usize>(drawing); }
export function drawCount(): i32 { return drawings; }
export function eventsAt(): usize { return changetype<usize>(eventTable); }
export function eventCount(): i32 { return events; }
/** The corners of the last way: where they are, and how many numbers. */
export function wayAt(): usize { return way.dataStart; }
export function wayLength(): i32 { return way.length; }
export function rows(): i32 { return used; }
