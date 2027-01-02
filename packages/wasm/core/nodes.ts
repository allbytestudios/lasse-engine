// The tree of nodes: adding, removing, and where everything is.
import { Flag, Int, Kind, Num } from "./layout";

export let numbers = new StaticArray<f64>(0);
export let whole = new StaticArray<i32>(0);
/** The corners of all outlines, x and y by turns: as they were given, and where they are in the world. */
export let points = new StaticArray<f64>(0);
export let placed = new StaticArray<f64>(0);
let pointsUsed = 0;

/** How many rows have ever been used. Rows of removed nodes in between are used again. */
export let used = 0;
let free = -1;

// @ts-ignore: decorator
@inline export function num(node: i32, column: i32): f64 { return unchecked(numbers[node * Num.size + column]); }
// @ts-ignore: decorator
@inline export function setNum(node: i32, column: i32, value: f64): void { unchecked(numbers[node * Num.size + column] = value); }
// @ts-ignore: decorator
@inline export function int(node: i32, column: i32): i32 { return unchecked(whole[node * Int.size + column]); }
// @ts-ignore: decorator
@inline export function setInt(node: i32, column: i32, value: i32): void { unchecked(whole[node * Int.size + column] = value); }
// @ts-ignore: decorator
@inline export function has(node: i32, flag: i32): bool { return (int(node, Int.flags) & flag) != 0; }
export function setFlag(node: i32, flag: i32, on: bool): void {
  const flags = int(node, Int.flags);
  setInt(node, Int.flags, on ? flags | flag : flags & ~flag);
}

export function capacity(): i32 { return whole.length / Int.size; }

/** A new node without a parent. */
export function create(kind: i32): i32 {
  let node = free;
  if (node >= 0) free = int(node, Int.after);
  else {
    if (used == capacity()) {
      const rows = max(64, used * 2);
      numbers = longer(numbers, rows * Num.size);
      whole = longer(whole, rows * Int.size);
    }
    node = used++;
  }
  for (let i = 0; i < Num.size; i++) setNum(node, i, 0);
  for (let i = 0; i < Int.size; i++) setInt(node, i, 0);
  for (let i: i32 = Int.parent; i <= Int.animation; i++) setInt(node, i, -1);
  setInt(node, Int.cell, 0);
  setInt(node, Int.kind, kind);
  setInt(node, Int.flags, Flag.visible | Flag.active | Flag.changed);
  for (let i: i32 = Num.scale; i <= Num.depth; i++) if (i != Num.turn) setNum(node, i, 1);
  for (let i: i32 = Num.worldScale; i <= Num.acrossX; i++) if (i != Num.worldTurn) setNum(node, i, 1);
  setNum(node, Num.paceX, 1);
  setNum(node, Num.paceY, 1);
  setInt(node, Int.tint, 0xffffff);
  setNum(node, Num.speed, 1);
  return node;
}

/** Gives a node a parent, as its last child or in front of the child `before`. */
export function attach(node: i32, parent: i32, before: i32): void {
  detach(node);
  const previous = before < 0 ? int(parent, Int.last) : int(before, Int.before);
  setInt(node, Int.parent, parent);
  setInt(node, Int.before, previous);
  setInt(node, Int.after, before);
  if (previous < 0) setInt(parent, Int.first, node); else setInt(previous, Int.after, node);
  if (before < 0) setInt(parent, Int.last, node); else setInt(before, Int.before, node);
}

export function detach(node: i32): void {
  const parent = int(node, Int.parent);
  if (parent < 0) return;
  const before = int(node, Int.before), after = int(node, Int.after);
  if (before < 0) setInt(parent, Int.first, after); else setInt(before, Int.after, after);
  if (after < 0) setInt(parent, Int.last, before); else setInt(after, Int.before, before);
  setInt(node, Int.parent, -1);
  setInt(node, Int.before, -1);
  setInt(node, Int.after, -1);
}

/** Frees the row of a node that has no parent and no children. */
export function release(node: i32): void {
  setInt(node, Int.kind, Kind.None);
  setInt(node, Int.after, free);
  free = node;
}

/** Makes room for the corners of an outline, and returns where they go. */
export function reserve(node: i32, count: i32): i32 {
  setInt(node, Int.count, 0);
  if ((pointsUsed + count) * 2 > points.length) {
    // Leaves out the corners of removed shapes.
    let live = 0;
    for (let i = 0; i < used; i++) if (int(i, Int.kind) == Kind.Shape) live += int(i, Int.count);
    const kept = new StaticArray<f64>(max(64, (live + count) * 2) * 2), keptPlaced = new StaticArray<f64>(kept.length);
    let at = 0;
    for (let i = 0; i < used; i++) {
      if (int(i, Int.kind) != Kind.Shape) continue;
      const from = int(i, Int.points), corners = int(i, Int.count);
      for (let j = 0; j < corners * 2; j++) {
        kept[at * 2 + j] = points[from * 2 + j];
        keptPlaced[at * 2 + j] = placed[from * 2 + j];
      }
      setInt(i, Int.points, at);
      at += corners;
    }
    points = kept;
    placed = keptPlaced;
    pointsUsed = at;
  }
  const start = pointsUsed;
  pointsUsed += count;
  setInt(node, Int.points, start);
  setInt(node, Int.count, count);
  setFlag(node, Flag.changed, true);
  return start;
}

/** Works out where a node and everything in it is in the world. */
export function place(node: i32): void {
  const parent = int(node, Int.parent);
  let x = num(node, Num.x), y = num(node, Num.y), scale = num(node, Num.scale) * num(node, Num.depth), turn = num(node, Num.turn) + num(node, Num.lean), alpha = num(node, Num.alpha);
  if (parent >= 0) {
    const acrossX = num(parent, Num.acrossX), acrossY = num(parent, Num.acrossY), px = x;
    x = num(parent, Num.worldX) + px * acrossX - y * acrossY;
    y = num(parent, Num.worldY) + px * acrossY + y * acrossX;
    scale *= num(parent, Num.worldScale);
    turn += num(parent, Num.worldTurn);
    alpha *= num(parent, Num.worldAlpha);
  }
  const moved = x != num(node, Num.worldX) || y != num(node, Num.worldY) || scale != num(node, Num.worldScale) || turn != num(node, Num.worldTurn);
  setNum(node, Num.worldAlpha, alpha);
  if (moved) {
    setNum(node, Num.worldX, x);
    setNum(node, Num.worldY, y);
    setNum(node, Num.worldScale, scale);
    setNum(node, Num.worldTurn, turn);
    const angle = turn * (Math.PI / 180);
    setNum(node, Num.acrossX, turn == 0 ? scale : Math.cos(angle) * scale);
    setNum(node, Num.acrossY, turn == 0 ? 0 : Math.sin(angle) * scale);
  }
  if (int(node, Int.kind) == Kind.Shape && (moved || has(node, Flag.changed))) measure(node);
  for (let child = int(node, Int.first); child >= 0; child = int(child, Int.after)) place(child);
}

/** Finds where the corners of a shape are in the world, and the box around it. */
function measure(shape: i32): void {
  const x = num(shape, Num.worldX), y = num(shape, Num.worldY), acrossX = num(shape, Num.acrossX), acrossY = num(shape, Num.acrossY);
  const radius = num(shape, Num.radius) * num(shape, Num.worldScale);
  let left = x - radius, right = x + radius, top = y - radius, bottom = y + radius;
  const count = int(shape, Int.count), start = int(shape, Int.points);
  if (count > 0) {
    left = top = Infinity;
    right = bottom = -Infinity;
    for (let i = start; i < start + count; i++) {
      const cx = points[i * 2], cy = points[i * 2 + 1];
      const px = x + cx * acrossX - cy * acrossY, py = y + cx * acrossY + cy * acrossX;
      placed[i * 2] = px;
      placed[i * 2 + 1] = py;
      left = min(left, px); right = max(right, px);
      top = min(top, py); bottom = max(bottom, py);
    }
    left -= radius; right += radius; top -= radius; bottom += radius;
  }
  setNum(shape, Num.left, left); setNum(shape, Num.right, right);
  setNum(shape, Num.top, top); setNum(shape, Num.bottom, bottom);
  setFlag(shape, Flag.changed, false);
}

/** A copy of a table with more room. */
export function longer<T>(from: StaticArray<T>, length: i32): StaticArray<T> {
  const to = new StaticArray<T>(length);
  for (let i = 0; i < from.length; i++) unchecked(to[i] = from[i]);
  return to;
}
