// Finds out how a picture is probably cut into frames, by looking at its see-through parts.
import { cellBox, cellSize, type Box, type Grid, type Size } from "@lasse-engine/core";

/** A picture's pixels: red, green, blue and how solid it is, as in ImageData. */
export interface Pixels extends Size { data: Uint8ClampedArray }

/** Fainter than this counts as see-through. */
const FAINT = 8;

/** How many columns (or rows) of this size fit. At least one. */
export const countThatFits = (length: number, size: number, margin = 0, gap = 0): number =>
  Math.max(1, Math.floor((length - margin * 2 + gap) / (size + gap) + 1e-9));

/** The first guess for a new picture. The person who imports it can correct it. */
export function guessGrid(pixels: Pixels): { columns: number; rows: number } {
  const { width, height } = pixels;
  const acrossX = new Uint8Array(width), acrossY = new Uint8Array(height);
  let seeThrough = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isSolid(pixels, x, y)) acrossX[x] = acrossY[y] = 1;
      else seeThrough = true;
    }
  }
  // A picture without see-through parts is a floor or a wall more often than a sheet, unless it is a long strip.
  const strip = (long: number, short: number) => (long % short === 0 && (seeThrough ? long > short : long >= short * 3) ? long / short : 1);
  if (!seeThrough) return { columns: strip(width, height), rows: strip(height, width) };
  const columns = countParts(acrossX), rows = countParts(acrossY);
  if (columns > 1 || rows > 1) return { columns, rows };
  return { columns: strip(width, height), rows: strip(height, width) };
}

/** The number of equal parts with something in each and nothing across their borders. 1 if it doesn't divide that way. */
function countParts(filled: Uint8Array): number {
  let runs = 0;
  for (let i = 0; i < filled.length; i++) if (filled[i] && !filled[i - 1]) runs++;
  // Loose parts, such as a hat above a head, can make more runs than there are frames.
  for (let parts = runs; parts > 1; parts--) {
    if (filled.length % parts !== 0) continue;
    const size = filled.length / parts;
    const fits = Array.from({ length: parts }, (_, i) => i * size).every((start) =>
      filled.subarray(start, start + size).includes(1) && !(start > 0 && filled[start] && filled[start - 1]));
    if (fits) return parts;
  }
  return 1;
}

/** Where the feet probably are: in the middle, at the lowest pixel of most frames. */
export function guessFeet(pixels: Pixels, grid: Grid): [number, number] {
  const { width, height } = cellSize(pixels, grid);
  const lowest: number[] = [];
  for (let cell = 0; cell < (grid.columns ?? 1) * (grid.rows ?? 1); cell++) {
    const box = whole(cellBox(pixels, grid, cell));
    let y = box.y + box.height - 1;
    while (y >= box.y && !rowHasSomething(pixels, box, y)) y--;
    if (y >= box.y) lowest.push(y - box.y + 1);
  }
  lowest.sort((a, b) => a - b);
  return [Math.round(width / 2), lowest[lowest.length >> 1] ?? Math.round(height)];
}

/** Sheets with frames of the same size are probably the same character, so they get the same feet. Otherwise someone jumps when turning around. */
export function shareFeet<Cut extends { frame: Size; feet: [number, number] }>(cuts: readonly Cut[]): Cut[] {
  return cuts.map((cut) => {
    const alike = cuts.filter(({ frame }) => frame.width === cut.frame.width && frame.height === cut.frame.height).map(({ feet }) => feet[1]).sort((a, b) => a - b);
    return { ...cut, feet: [cut.feet[0], alike[alike.length >> 1]!] };
  });
}

export function isEmptyCell(pixels: Pixels, grid: Grid, cell: number): boolean {
  const box = whole(cellBox(pixels, grid, cell));
  for (let y = box.y; y < box.y + box.height; y++) if (rowHasSomething(pixels, box, y)) return false;
  return true;
}

const isSolid = ({ data, width }: Pixels, x: number, y: number) => data[(y * width + x) * 4 + 3]! > FAINT;

function rowHasSomething(pixels: Pixels, { x: left, width }: Box, y: number): boolean {
  for (let x = left; x < left + width; x++) if (isSolid(pixels, x, y)) return true;
  return false;
}

/** The pixels that are completely inside. */
function whole({ x, y, width, height }: Box): Box {
  const left = Math.ceil(x - 1e-9), top = Math.ceil(y - 1e-9);
  return { x: left, y: top, width: Math.floor(x + width + 1e-9) - left, height: Math.floor(y + height + 1e-9) - top };
}
