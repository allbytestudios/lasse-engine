import { Draw, Flag, Int, Kind, Num } from "./layout";
import { capacity, has, int, num, longer } from "./nodes";
import { isMirrored, movedBy } from "./animate";

/** What to draw, one row for each picture, from back to front. */
export let drawing = new StaticArray<f64>(0);
export let drawCount = 0;

/** The children that still have to be sorted or drawn. The second half is for sorting. */
let waiting = new StaticArray<i32>(0);
let half = 0;

/** The middle of what the camera sees, and half of its size. */
let seenX: f64 = 0;
let seenY: f64 = 0;
let seenWidth: f64 = 0;
let seenHeight: f64 = 0;
/** How far the backdrop that is being drawn is moved from its place. */
let shiftX: f64 = 0;
let shiftY: f64 = 0;
/** More copies than this of one backdrop are a mistake in its numbers. */
const COPIES = 64;

/** Draws what is in `root`, for a camera that looks at a place and sees this much. */
export function draw(root: i32, x: f64, y: f64, width: f64, height: f64): void {
  if (half < capacity()) {
    half = capacity();
    drawing = new StaticArray<f64>(half * Draw.size);
    waiting = new StaticArray<i32>(half * 2);
  }
  seenX = x; seenY = y;
  seenWidth = width / 2; seenHeight = height / 2;
  shiftX = shiftY = 0;
  drawCount = 0;
  visit(root, 0);
}

function visit(node: i32, top: i32): void {
  if (!has(node, Flag.visible) || num(node, Num.worldAlpha) <= 0) return;
  const kind = int(node, Int.kind);
  if (kind == Kind.Backdrop) return backdrop(node, top);
  if ((kind == Kind.Sprite || kind == Kind.AnimatedSprite) && int(node, Int.sheet) >= 0) add(node);
  if (kind >= Kind.Text) add(node);
  children(node, top);
}

function add(node: i32): void {
  // Copies of backdrops can make more rows than there are nodes.
  if ((drawCount + 1) * Draw.size > drawing.length) drawing = longer(drawing, drawing.length * 2);
  const at = drawCount++ * Draw.size, scale = num(node, Num.worldScale), across = scale * num(node, Num.stretchX);
  const isPicture = int(node, Int.kind) < Kind.Text;
  unchecked(drawing[at + Draw.sheet] = isPicture ? int(node, Int.sheet) : -1);
  unchecked(drawing[at + Draw.cell] = isPicture ? int(node, Int.cell) : node);
  unchecked(drawing[at + Draw.x] = num(node, Num.worldX) + shiftX);
  unchecked(drawing[at + Draw.y] = num(node, Num.worldY) + shiftY);
  unchecked(drawing[at + Draw.scaleX] = has(node, Flag.flipped) != isMirrored(node) ? -across : across);
  unchecked(drawing[at + Draw.scaleY] = scale * num(node, Num.stretchY));
  unchecked(drawing[at + Draw.turn] = num(node, Num.worldTurn));
  if (int(node, Int.kind) == Kind.AnimatedSprite) {
    const right = movedBy(node, 0) * unchecked(drawing[at + Draw.scaleX]), down = movedBy(node, 1) * unchecked(drawing[at + Draw.scaleY]);
    if (right != 0 || down != 0) {
      const angle = num(node, Num.worldTurn) * (Math.PI / 180), cos = Math.cos(angle), sin = Math.sin(angle);
      unchecked(drawing[at + Draw.x] += right * cos - down * sin);
      unchecked(drawing[at + Draw.y] += right * sin + down * cos);
    }
  }
  unchecked(drawing[at + Draw.alpha] = min<f64>(1, num(node, Num.worldAlpha)));
  unchecked(drawing[at + Draw.tint] = int(node, Int.tint));
  unchecked(drawing[at + Draw.effect] = int(node, Int.effect));
}

/** Draws a backdrop where the camera makes it appear, as often as it takes to fill the screen. */
function backdrop(node: i32, top: i32): void {
  const beforeX = shiftX, beforeY = shiftY, scale = num(node, Num.worldScale);
  const x = beforeX + seenX * (1 - num(node, Num.paceX)), y = beforeY + seenY * (1 - num(node, Num.paceY));
  const wide = num(node, Num.repeatX) * scale, high = num(node, Num.repeatY) * scale;
  // The pictures in it can reach one whole repeat to either side.
  const firstX: f64 = wide > 0 ? Math.ceil((seenX - seenWidth - wide - num(node, Num.worldX) - x) / wide) : 0;
  const lastX: f64 = wide > 0 ? min(firstX + COPIES, Math.floor((seenX + seenWidth + wide - num(node, Num.worldX) - x) / wide)) : 0;
  const firstY: f64 = high > 0 ? Math.ceil((seenY - seenHeight - high - num(node, Num.worldY) - y) / high) : 0;
  const lastY: f64 = high > 0 ? min(firstY + COPIES, Math.floor((seenY + seenHeight + high - num(node, Num.worldY) - y) / high)) : 0;
  for (let row = firstY; row <= lastY; row++) {
    for (let column = firstX; column <= lastX; column++) {
      shiftX = x + column * wide;
      shiftY = y + row * high;
      children(node, top);
    }
  }
  shiftX = beforeX;
  shiftY = beforeY;
}

function children(node: i32, top: i32): void {
  if (!has(node, Flag.sorted)) {
    for (let child = int(node, Int.first); child >= 0; child = int(child, Int.after)) visit(child, top);
    return;
  }
  let end = top;
  for (let child = int(node, Int.first); child >= 0; child = int(child, Int.after)) unchecked(waiting[end++] = child);
  sort(top, end);
  for (let i = top; i < end; i++) visit(unchecked(waiting[i]), end);
}

/** Sorts by how far down they stand. Who stands equally far keeps the order of the tree. */
function sort(start: i32, end: i32): void {
  if (end - start < 2) return;
  const middle = (start + end) >> 1;
  sort(start, middle);
  sort(middle, end);
  // Often everything is still in order since the last time.
  if (num(waiting[middle - 1], Num.worldY) <= num(waiting[middle], Num.worldY)) return;
  for (let i = start; i < middle; i++) unchecked(waiting[half + i] = waiting[i]);
  let left = start, right = middle, to = start;
  while (left < middle) {
    const next = unchecked(waiting[half + left]);
    if (right < end && num(unchecked(waiting[right]), Num.worldY) < num(next, Num.worldY)) unchecked(waiting[to++] = waiting[right++]);
    else {
      unchecked(waiting[to++] = next);
      left++;
    }
  }
}
