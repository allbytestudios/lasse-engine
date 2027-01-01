// Finds ways over a board, for things of any size. It knows nothing of nodes or pictures.

/** Column and row, counted from 0 at the upper left. */
export type Square = readonly [column: number, row: number];
/** How many columns and rows something covers, from its square to the right and down. */
export type Size = readonly [columns: number, rows: number];
/** How something stands. `facing` is a word of the game, for those to whom it matters which way they look. */
export interface Pose { square: Square; size: Size; facing?: string }
/** Where something can stand, and what it costs to get there. */
export interface Spot extends Pose { cost: number }
/** One step of something that doesn't simply go in four directions. What isn't said stays as it was. Without a cost, it is that of the dearest square it covers then. */
export interface Step { square: Square; size?: Size; facing?: string; cost?: number; /** Settles which of two equally dear ways is taken: the one with the smaller sum, such as 1 for each turn. */ tie?: number }
export type StepsFrom = (at: Spot) => readonly Step[];

export interface Ground {
  columns: number;
  rows: number;
  /** What a step onto a square costs. Infinity where nobody can go, also beside the board. */
  cost(square: Square): number;
  /** Who is there: nobody that matters, someone to walk through but not to stay with, or someone in the way. */
  taken(square: Square): "no" | "pass" | "yes";
}
interface Found { place: Spot; from: Found | undefined; stays: boolean; done: boolean; order: number; tie: number }

const around: StepsFrom = ({ square: [column, row] }) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([right, down]) => ({ square: [column + right!, row + down!] }));
/** So that costs such as 0.1 three times aren't more than 0.3. */
const CLOSE = 1e-9;

export function squaresIn([column, row]: Square, [columns, rows]: Size): Square[] {
  return Array.from({ length: columns * rows }, (_, i): Square => [column + (i % columns), row + Math.floor(i / columns)]);
}

/** Each place that can be got to, cheapest first. It ends early at the first one that is `wanted`. The first in the list is where it starts. */
function explore(ground: Ground, start: Pose, { most = Infinity, steps = around, wanted }: { most?: number; steps?: StepsFrom | undefined; wanted?: (place: Spot) => boolean }): Found[] {
  const all = new Map<string, Found>(), open: Found[] = [], over: Found[] = [];
  const earlier = (a: Found, b: Found) => (Math.abs(a.place.cost - b.place.cost) > CLOSE ? a.place.cost - b.place.cost : a.tie - b.tie || a.order - b.order);
  // A heap: each is earlier than the two that hang below it.
  const push = (one: Found) => {
    let at = open.push(one) - 1;
    for (let above = (at - 1) >> 1; at > 0 && earlier(one, open[above]!) < 0; above = (at - 1) >> 1) {
      open[at] = open[above]!;
      at = above;
    }
    open[at] = one;
  };
  const pop = (): Found => {
    const top = open[0]!, one = open.pop()!;
    if (open.length === 0) return top;
    let at = 0;
    for (let below = 1; below < open.length; below = at * 2 + 1) {
      if (below + 1 < open.length && earlier(open[below + 1]!, open[below]!) < 0) below++;
      if (earlier(one, open[below]!) <= 0) break;
      open[at] = open[below]!;
      at = below;
    }
    open[at] = one;
    return top;
  };
  let order = 0;
  const reach = ({ square, size, facing }: Pose, cost: number, tie: number, from: Found | undefined, stays: boolean) => {
    const key = `${square.join()} ${size.join()} ${facing ?? ""}`, known = all.get(key);
    if (known && (known.done || (Math.abs(known.place.cost - cost) <= CLOSE ? known.tie <= tie : known.place.cost < cost))) return;
    if (known) known.done = true; // the cheaper one takes its place
    const found: Found = { place: { square, size, ...(facing !== undefined && { facing }), cost }, from, stays, done: false, order: order++, tie };
    all.set(key, found);
    push(found);
  };
  reach(start, 0, 0, undefined, true);
  while (open.length > 0) {
    const at = pop();
    if (at.done) continue;
    at.done = true;
    over.push(at);
    if (at.stays && wanted?.(at.place)) break;
    const { cost } = at.place;
    for (const { cost: own, tie = 0, ...pose } of steps(at.place)) {
      const now: Pose = { ...at.place, ...pose };
      let dearest = 0, stays = true, free = true;
      for (const one of squaresIn(now.square, now.size)) {
        const taken = one[0] < 0 || one[1] < 0 || one[0] >= ground.columns || one[1] >= ground.rows ? "yes" : ground.taken(one);
        if (taken === "yes") { free = false; break; }
        if (taken === "pass") stays = false;
        dearest = Math.max(dearest, ground.cost(one));
      }
      if (own !== undefined && !(own >= 0)) throw new Error(`a step can't cost ${own}`);
      // Where nobody can go, no step leads, whatever it costs.
      const step = dearest === Infinity ? Infinity : own ?? dearest;
      if (free && cost + step < Infinity && cost + step <= most + CLOSE) reach(now, cost + step, at.tie + tie, at, stays);
    }
  }
  return over;
}

/** Every place where it could stay, without the one where it is. */
export function placesFrom(ground: Ground, start: Pose, most: number, steps?: StepsFrom): Spot[] {
  return explore(ground, start, { most, steps }).slice(1).filter(({ stays }) => stays).map(({ place }) => place);
}

/** The cheapest way, without the place where it starts. Undefined if there is none. */
export function wayTo(ground: Ground, start: Pose, { square: [column, row], size, facing }: Partial<Pose> & { square: Square }, steps?: StepsFrom): Spot[] | undefined {
  const there = (at: Spot) => at.square[0] === column && at.square[1] === row && (!size || at.size.join() === size.join()) && (facing === undefined || at.facing === facing);
  const last = explore(ground, start, { steps, wanted: there }).at(-1);
  if (!last || !last.stays || !there(last.place)) return undefined;
  const way: Spot[] = [];
  for (let at: Found | undefined = last; at?.from; at = at.from) way.unshift(at.place);
  return way;
}

/** The squares between two others, in a straight line. They are the same in both directions. */
export function between(a: Square, b: Square): Square[] {
  const [from, to] = a[1] < b[1] || (a[1] === b[1] && a[0] <= b[0]) ? [a, b] : [b, a];
  const across = to[0] - from[0], down = to[1] - from[1], long = Math.max(Math.abs(across), Math.abs(down));
  return Array.from({ length: Math.max(0, long - 1) }, (_, i): Square => [from[0] + Math.round((across * (i + 1)) / long), from[1] + Math.round((down * (i + 1)) / long)]);
}
