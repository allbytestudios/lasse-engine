// Finds a way for a character around the solids that stop it. It looks on a grid that starts at the character, and measures with the character's own size and the same shapes as `move`.
// So whoever follows the way isn't stopped on it, unless something changes meanwhile.
import { wallAt, wallsThere, feetOf, distanceToLine, prepare, TOUCHING } from "./collide";
import { Found, Int, Kind, Num } from "./layout";
import { int, num, placed } from "./nodes";

/** The most cells to look at, which is about 3800 by 3800 for a radius of 7.5, and twice as far each way with the coarser grid. What is further away is left out. */
const CELLS = 1 << 20;
/** How much longer a way in eight directions can be than a straight one. */
const DETOUR = 1.0824;
const DIAGONAL = Math.SQRT2;

/** The corners of the way that was found last, x and y by turns, without the start. If none was found: the nearest place that can be reached. */
export let way = new Array<f64>();

/** For each cell: whether the character fits there. Tight ones are so close to a wall that a step from them has to be measured. */
const FREE: u8 = 0;
const TIGHT: u8 = 1;
const BLOCKED: u8 = 2;
let cells = new StaticArray<u8>(0);
/** For each cell: how long the way to it is, and from which cell it comes, or -1. */
let lengths = new StaticArray<f64>(0);
let cameFrom = new StaticArray<i32>(0);
let done = new StaticArray<bool>(0);

/** The shapes to go around, and for each how much further away than touching: 0 for walls. */
let inTheWay = new Array<i32>();
let apart = new Array<f64>();
/** The areas to keep away from this time. */
let avoided = new Array<i32>();

let radius: f64 = 0;
let step: f64 = 0;
let originX: f64 = 0;
let originY: f64 = 0;
let columns = 0;
let rows = 0;
/** Whether something is left out, so that there can be a way although none was found. */
let cut = false;

// @ts-ignore: decorator
@inline function xOf(cell: i32): f64 { return originX + <f64>(cell % columns) * step; }
// @ts-ignore: decorator
@inline function yOf(cell: i32): f64 { return originY + <f64>(cell / columns) * step; }

/** For the next `findWay`: an area that it keeps away from, as far as the feet are wide, because whoever follows a way with the keys is never exactly on it. */
export function avoid(area: i32): void { avoided.push(area); }

function listShapes(mask: i32): void {
  inTheWay.length = apart.length = 0;
  for (let i = 0; i < wallsThere(); i++) {
    const wall = wallAt(i);
    if ((int(int(wall, Int.parent), Int.layer) & mask) == 0) continue;
    inTheWay.push(wall);
    apart.push(0);
  }
  for (let i = 0; i < avoided.length; i++) {
    for (let child = int(avoided[i], Int.first); child >= 0; child = int(child, Int.after)) {
      if (int(child, Int.kind) != Kind.Shape) continue;
      inTheWay.push(child);
      apart.push(radius);
    }
  }
  avoided.length = 0;
}

/** Finds a way to a place in the world, or to within a distance of it. Says how it went, and leaves the corners in `way`. */
export function findWay(character: i32, toX: f64, toY: f64, near: f64): i32 {
  prepare(character);
  way.length = 0;
  const feet = feetOf(character);
  radius = feet < 0 ? 0 : num(feet, Num.radius) * num(feet, Num.worldScale);
  listShapes(int(character, Int.mask));
  if (!(radius > 0)) return Found.stuck;
  // The way is measured at the feet, and told for the character.
  const offsetX = num(feet, Num.worldX) - num(character, Num.worldX), offsetY = num(feet, Num.worldY) - num(character, Num.worldY);
  const fromX = num(feet, Num.worldX), fromY = num(feet, Num.worldY);
  const result = search(fromX, fromY, toX + offsetX, toY + offsetY, near);
  for (let i = 0; i < way.length; i += 2) {
    way[i] -= offsetX;
    way[i + 1] -= offsetY;
  }
  return result;
}

function search(fromX: f64, fromY: f64, toX: f64, toY: f64, near: f64): i32 {
  if (!isClear(fromX, fromY, fromX, fromY)) return nearest(fromX, fromY, Found.stuck);
  if (Math.hypot(toX - fromX, toY - fromY) <= near) return Found.way;
  const occupied = near == 0 && !isClear(toX, toY, toX, toY);
  if (!occupied && near == 0 && isClear(fromX, fromY, toX, toY)) return nearest(toX, toY, Found.way);
  if (!makeGrid(fromX, fromY, toX, toY)) return nearest(fromX, fromY, Found.large);

  const start = <i32>Math.round((fromY - originY) / step) * columns + <i32>Math.round((fromX - originX) / step);
  // How far from the goal the last cell may be, so that no way is thought to be longer than it is.
  const close = near > 0 ? near : step * 1.5, spare = close * DETOUR;
  let best = start, bestAway = Infinity, end = -1;
  unchecked(lengths[start] = 0);
  heapCells.length = heapKeys.length = 0;
  pushCell(start, 0);
  while (heapCells.length > 0) {
    const cell = popCell();
    if (unchecked(done[cell])) continue;
    unchecked(done[cell] = true);
    const x = xOf(cell), y = yOf(cell), away = Math.hypot(toX - x, toY - y);
    if (away < bestAway) {
      best = cell;
      bestAway = away;
    }
    if (!occupied && away <= close && (near > 0 || isClear(x, y, toX, toY))) {
      end = cell;
      break;
    }
    const column = cell % columns, row = cell / columns;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx == 0 && dy == 0) || column + dx < 0 || column + dx >= columns || row + dy < 0 || row + dy >= rows) continue;
      const next = cell + dy * columns + dx;
      if (unchecked(done[next]) || unchecked(cells[next]) == BLOCKED) continue;
      const length = unchecked(lengths[cell]) + (dx != 0 && dy != 0 ? step * DIAGONAL : step);
      if (length >= unchecked(lengths[next])) continue;
      if ((unchecked(cells[cell]) == TIGHT || unchecked(cells[next]) == TIGHT) && !isClear(x, y, xOf(next), yOf(next))) continue;
      unchecked(lengths[next] = length);
      unchecked(cameFrom[next] = cell);
      const leftX = Math.abs(toX - xOf(next)), leftY = Math.abs(toY - yOf(next));
      const left = max(leftX, leftY) + (DIAGONAL - 1) * min(leftX, leftY) - spare;
      pushCell(next, length + max<f64>(0, left));
    }
  }
  if (end < 0) return nearest(xOf(best), yOf(best), occupied ? Found.occupied : cut ? Found.large : Found.closed);
  straighten(fromX, fromY, end, toX, toY, near == 0);
  return Found.way;
}

function nearest(x: f64, y: f64, result: i32): i32 {
  way.push(x);
  way.push(y);
  return result;
}

/** Leaves out every corner that can be passed in a straight line. */
function straighten(fromX: f64, fromY: f64, end: i32, toX: f64, toY: f64, exact: bool): void {
  const passed = new Array<f64>();
  if (exact) {
    passed.push(toY);
    passed.push(toX);
  }
  for (let cell = end; cell >= 0; cell = unchecked(cameFrom[cell])) {
    passed.push(yOf(cell));
    passed.push(xOf(cell));
  }
  passed.reverse();
  // The first one is the start.
  let x = fromX, y = fromY;
  for (let i = 2; i < passed.length; i += 2) {
    const last = i + 2 >= passed.length;
    if (!last && isClear(x, y, passed[i + 2], passed[i + 3])) continue;
    x = passed[i];
    y = passed[i + 1];
    way.push(x);
    way.push(y);
  }
}

/** Marks where the character fits. False if the start and the goal are too far from each other. */
function makeGrid(fromX: f64, fromY: f64, toX: f64, toY: f64): bool {
  let left = min(fromX, toX), right = max(fromX, toX), top = min(fromY, toY), bottom = max(fromY, toY);
  for (let i = 0; i < inTheWay.length; i++) {
    const wall = unchecked(inTheWay[i]);
    left = min(left, num(wall, Num.left)); right = max(right, num(wall, Num.right));
    top = min(top, num(wall, Num.top)); bottom = max(bottom, num(wall, Num.bottom));
  }
  // Around everything there is room to walk.
  const around = radius * 4;
  // With what rounding can add.
  const edge = around * 2 + radius * 3, whole = (right - left + edge) * (bottom - top + edge) / (radius * radius);
  cut = !(whole <= <f64>CELLS);
  if (cut) {
    // Only the part around the start and the goal, the same distance on each side of them.
    const wide = Math.abs(toX - fromX) + edge, high = Math.abs(toY - fromY) + edge, room = <f64>CELLS * 0.99 * radius * radius;
    if (!(wide * high <= room)) return false;
    const more = (Math.sqrt((wide + high) * (wide + high) + 4 * (room - wide * high)) - wide - high) / 4;
    left = max(left, min(fromX, toX) - more); right = min(right, max(fromX, toX) + more);
    top = max(top, min(fromY, toY) - more); bottom = min(bottom, max(fromY, toY) + more);
  }
  let count: f64 = Infinity;
  for (step = radius / 2; step <= radius; step *= 2) {
    const before = Math.ceil((fromX - left + around) / step), above = Math.ceil((fromY - top + around) / step);
    const across = before + Math.ceil((right - fromX + around) / step) + 1, down = above + Math.ceil((bottom - fromY + around) / step) + 1;
    count = across * down;
    if (!(count <= CELLS)) continue;
    columns = <i32>across;
    rows = <i32>down;
    originX = fromX - before * step;
    originY = fromY - above * step;
    break;
  }
  if (!(count <= CELLS)) return false;
  const size = columns * rows;
  if (cells.length < size) {
    cells = new StaticArray<u8>(size);
    lengths = new StaticArray<f64>(size);
    cameFrom = new StaticArray<i32>(size);
    done = new StaticArray<bool>(size);
  }
  for (let i = 0; i < size; i++) {
    unchecked(cells[i] = FREE);
    unchecked(lengths[i] = Infinity);
    unchecked(cameFrom[i] = -1);
    unchecked(done[i] = false);
  }
  for (let i = 0; i < inTheWay.length; i++) {
    const wall = unchecked(inTheWay[i]);
    const x = num(wall, Num.worldX), y = num(wall, Num.worldY);
    const reach = radius + unchecked(apart[i]) + num(wall, Num.radius) * num(wall, Num.worldScale), count = int(wall, Int.count), start = int(wall, Int.points);
    if (count == 0) mark(x, y, x, y, reach);
    for (let corner = 0; corner < count; corner++) {
      const a = (start + corner) * 2, b = (start + (corner + 1) % count) * 2;
      mark(placed[a], placed[a + 1], placed[b], placed[b + 1], reach);
    }
  }
  return true;
}

/** Marks the cells around one line of a wall. */
function mark(ax: f64, ay: f64, bx: f64, by: f64, reach: f64): void {
  // Between two places that are at least this far away, a slanted step comes nowhere closer than `reach`.
  const tight = Math.sqrt(reach * reach + (step * step) / 2);
  const firstColumn = max(0, <i32>Math.ceil((min(ax, bx) - tight - originX) / step)), lastColumn = min(columns - 1, <i32>Math.floor((max(ax, bx) + tight - originX) / step));
  const firstRow = max(0, <i32>Math.ceil((min(ay, by) - tight - originY) / step)), lastRow = min(rows - 1, <i32>Math.floor((max(ay, by) + tight - originY) / step));
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      const cell = row * columns + column;
      if (unchecked(cells[cell]) == BLOCKED) continue;
      const distance = distanceToLine(originX + <f64>column * step, originY + <f64>row * step, ax, ay, bx, by);
      if (distance < reach - 2 * TOUCHING) unchecked(cells[cell] = BLOCKED);
      else if (distance < tight) unchecked(cells[cell] = TIGHT);
    }
  }
}

/** Whether the character can go straight from one place to another. */
function isClear(ax: f64, ay: f64, bx: f64, by: f64): bool {
  const left = min(ax, bx), right = max(ax, bx), top = min(ay, by), bottom = max(ay, by);
  for (let i = 0; i < inTheWay.length; i++) {
    const wall = unchecked(inTheWay[i]);
    const far = radius + unchecked(apart[i]);
    if (right + far <= num(wall, Num.left) || left - far >= num(wall, Num.right) || bottom + far <= num(wall, Num.top) || top - far >= num(wall, Num.bottom)) continue;
    const x = num(wall, Num.worldX), y = num(wall, Num.worldY);
    const reach = radius + unchecked(apart[i]) + num(wall, Num.radius) * num(wall, Num.worldScale) - 2 * TOUCHING, count = int(wall, Int.count), start = int(wall, Int.points);
    if (count == 0 && distanceToLine(x, y, ax, ay, bx, by) < reach) return false;
    for (let corner = 0; corner < count; corner++) {
      const c = (start + corner) * 2, d = (start + (corner + 1) % count) * 2;
      const cx = placed[c], cy = placed[c + 1], dx = placed[d], dy = placed[d + 1];
      // Two lines are nearest at one of their ends, unless they cross.
      if (distanceToLine(ax, ay, cx, cy, dx, dy) < reach || distanceToLine(bx, by, cx, cy, dx, dy) < reach) return false;
      if (distanceToLine(cx, cy, ax, ay, bx, by) < reach || distanceToLine(dx, dy, ax, ay, bx, by) < reach) return false;
      if (side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0 && side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0) return false;
    }
  }
  return true;
}

function side(ax: f64, ay: f64, bx: f64, by: f64, x: f64, y: f64): f64 { return (bx - ax) * (y - ay) - (by - ay) * (x - ax); }

// The cells to look at next, the most promising one first.
let heapCells = new Array<i32>();
let heapKeys = new Array<f64>();

function pushCell(cell: i32, key: f64): void {
  let at = heapCells.length;
  heapCells.push(cell);
  heapKeys.push(key);
  while (at > 0) {
    const above = (at - 1) >> 1;
    if (unchecked(heapKeys[above]) <= key) break;
    unchecked(heapCells[at] = heapCells[above]);
    unchecked(heapKeys[at] = heapKeys[above]);
    at = above;
  }
  unchecked(heapCells[at] = cell);
  unchecked(heapKeys[at] = key);
}

function popCell(): i32 {
  const first = unchecked(heapCells[0]), cell = heapCells.pop(), key = heapKeys.pop(), count = heapCells.length;
  if (count == 0) return first;
  let at = 0;
  while (true) {
    let below = at * 2 + 1;
    if (below >= count) break;
    if (below + 1 < count && unchecked(heapKeys[below + 1]) < unchecked(heapKeys[below])) below++;
    if (unchecked(heapKeys[below]) >= key) break;
    unchecked(heapCells[at] = heapCells[below]);
    unchecked(heapKeys[at] = heapKeys[below]);
    at = below;
  }
  unchecked(heapCells[at] = cell);
  unchecked(heapKeys[at] = key);
  return first;
}
