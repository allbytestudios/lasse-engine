// Which files are open, in which split, and which one is in front of each. Needs no page.

/** One split: a row of tabs, and the file in front below it. */
export interface Split {
  /** The ids of its files, in the order of their tabs. There is always at least one. */
  tabs: string[];
  front: string;
  /** Its part of the width. All of them together are 1. */
  size: number;
}

export interface Layout {
  /** From left to right. */
  splits: Split[];
  /** The one that was used last. Other files open there. */
  active: number;
}

/** Where a tab can go: into a split, in front of one of its tabs or at the end, or into a new one at this place. */
export type Target = { split: number; before?: string | undefined } | { at: number };

export const MOST_SPLITS = 3;
/** No split gets narrower than this part of the width. */
const LEAST = 0.15;

export const allTabs = ({ splits }: Layout): string[] => splits.flatMap(({ tabs }) => tabs);
export const splitWith = ({ splits }: Layout, id: string): number => splits.findIndex(({ tabs }) => tabs.includes(id));
export const layoutOf = (groups: readonly (readonly string[])[]): Layout =>
  ({ splits: groups.filter(({ length }) => length > 0).map((tabs, _, { length }) => ({ tabs: [...tabs], front: tabs[0]!, size: 1 / length })), active: 0 });

const replaced = (splits: Split[], at: number, by: Partial<Split>) => splits.map((split, i) => (i === at ? { ...split, ...by } : split));

/** Brings a file to the front of its split. If it isn't open, it opens in the active one, behind the tab that is in front there. */
export function opened(layout: Layout, id: string): Layout {
  const { splits, active } = layout, known = splitWith(layout, id);
  if (known >= 0) return { splits: replaced(splits, known, { front: id }), active: known };
  if (splits.length === 0) return layoutOf([[id]]);
  const { tabs, front } = splits[active]!, at = tabs.indexOf(front) + 1;
  return { splits: replaced(splits, active, { tabs: [...tabs.slice(0, at), id, ...tabs.slice(at)], front: id }), active };
}

/** Closes a file. If it was in front, the one after it comes to the front, or else the one before it. A split without tabs goes away, and its neighbour gets the room. */
export function closed({ splits, active }: Layout, id: string): Layout {
  const from = splits.findIndex(({ tabs }) => tabs.includes(id)), split = splits[from];
  if (!split) return { splits, active };
  const at = split.tabs.indexOf(id), tabs = split.tabs.filter((other) => other !== id);
  if (tabs.length > 0) return { splits: replaced(splits, from, { tabs, front: split.front === id ? tabs[Math.min(at, tabs.length - 1)]! : split.front }), active };
  const near = from > 0 ? from - 1 : 1, rest = replaced(splits, near, { size: (splits[near]?.size ?? 0) + split.size }).filter((_, i) => i !== from);
  return { splits: rest, active: active > from || (active === from && from > 0) ? active - 1 : active };
}

/** Moves a tab, and brings it to the front there. A move that isn't possible changes nothing. */
export function moved(layout: Layout, id: string, target: Target, most = MOST_SPLITS): Layout {
  const from = splitWith(layout, id), source = layout.splits[from];
  if (!source) return layout;
  const alone = source.tabs.length === 1;
  if ("at" in target) {
    const { at } = target;
    // A split of its own, right next to where it is a split of its own already, is the same place.
    if (alone ? at === from || at === from + 1 : layout.splits.length >= most) return layout;
    const near = at > from ? Math.min(at - 1, layout.splits.length - 1) : at;
    const half = (alone ? source.size : layout.splits[near]!.size / 2), rest = alone ? layout.splits : replaced(layout.splits, near, { size: half });
    const splits = [...rest.slice(0, at), { tabs: [id], front: id, size: half }, ...rest.slice(at)], old = from + (at <= from ? 1 : 0);
    if (alone) return { splits: splits.filter((_, i) => i !== old), active: old < at ? at - 1 : at };
    const made = withoutTab(splits, old, id);
    // Halves of something narrow would be too narrow.
    return { splits: half < LEAST ? made.map((split) => ({ ...split, size: 1 / made.length })) : made, active: at };
  }
  const { split, before } = target;
  if (!layout.splits[split] || before === id || (split === from && alone)) return layout;
  const into = (tabs: string[]) => {
    const at = before === undefined ? -1 : tabs.indexOf(before);
    return at < 0 ? [...tabs, id] : [...tabs.slice(0, at), id, ...tabs.slice(at)];
  };
  if (split === from) return { splits: replaced(layout.splits, from, { tabs: into(source.tabs.filter((other) => other !== id)), front: id }), active: from };
  const without = closed(layout, id), to = alone && split > from ? split - 1 : split;
  return { splits: replaced(without.splits, to, { tabs: into(without.splits[to]!.tabs), front: id }), active: to };
}

function withoutTab(splits: Split[], at: number, id: string): Split[] {
  const { tabs, front } = splits[at]!, rest = tabs.filter((other) => other !== id);
  return replaced(splits, at, { tabs: rest, front: front === id ? rest[Math.min(tabs.indexOf(id), rest.length - 1)]! : front });
}

/** Shows a file next to another one, and the other one stays in use. It goes to the split at the right, or else at the left, or into a new one. */
export function beside(layout: Layout, id: string, from: string, most = MOST_SPLITS): Layout {
  const here = splitWith(layout, from), known = splitWith(layout, id);
  if (here < 0 || id === from) return layout;
  let next = layout;
  if (known < 0 || known === here) {
    if (known < 0) next = opened({ ...layout, active: here }, id);
    const near = here + 1 < layout.splits.length ? here + 1 : here - 1;
    next = moved(next, id, near >= 0 ? { split: near } : { at: here + 1 }, most);
  } else next = opened(layout, id);
  const back = splitWith(next, from);
  return { splits: back === splitWith(next, id) ? next.splits : replaced(next.splits, back, { front: from }), active: back };
}

/** What a screen shows that only has room for some of the splits: the last ones share a place. */
export function fitted({ splits, active }: Layout, most: number): Layout {
  if (splits.length <= most) return { splits, active };
  const last = splits.slice(most - 1), front = splits[active >= most - 1 ? active : most - 1]!.front;
  return {
    splits: [...splits.slice(0, most - 1), { tabs: last.flatMap(({ tabs }) => tabs), front, size: last.reduce((sum, { size }) => sum + size, 0) }],
    active: Math.min(active, most - 1),
  };
}

/** Moves the bar behind a split. `place` is how far from the left it is, from 0 to 1. */
export function resized({ splits, active }: Layout, at: number, place: number): Layout {
  const before = splits.slice(0, at).reduce((sum, { size }) => sum + size, 0), both = splits[at]!.size + splits[at + 1]!.size;
  const least = Math.min(LEAST, both / 2), size = Math.min(both - least, Math.max(least, place - before));
  return { splits: replaced(replaced(splits, at, { size }), at + 1, { size: both - size }), active };
}

/** The layout of an earlier visit. What isn't in the project any more is left out. Without one, there are no splits. */
export function remembered(text: string | null, known: readonly string[]): Layout {
  const nothing: Layout = { splits: [], active: 0 };
  try {
    const { splits, active, tabs, front } = JSON.parse(text ?? "{}") as Record<string, unknown>;
    // Before there were splits, all tabs were in one row.
    const all = (Array.isArray(splits) ? splits : [{ tabs, front, size: 1 }]) as Record<string, unknown>[], seen = new Set<unknown>();
    const good = all.slice(0, MOST_SPLITS).flatMap((split): Split[] => {
      if (!Array.isArray(split?.tabs)) return [];
      const still = split.tabs.filter((id): id is string => known.includes(id as string) && !seen.has(id) && Boolean(seen.add(id)));
      const size = typeof split.size === "number" && split.size >= LEAST / 2 && split.size <= 1 ? split.size : 1 / all.length;
      return still.length === 0 ? [] : [{ tabs: still, front: still.includes(split.front as string) ? (split.front as string) : still[0]!, size }];
    });
    const sum = good.reduce((total, { size }) => total + size, 0);
    return { splits: good.map((split) => ({ ...split, size: split.size / sum })), active: Number.isInteger(active) && good[active as number] ? (active as number) : 0 };
  } catch {
    return nothing;
  }
}

/** Which folders were open at an earlier visit. Undefined when there was none. */
export function foldersOf(text: string | null): string[] | undefined {
  try {
    const { folders } = JSON.parse(text ?? "{}") as { folders?: unknown };
    return Array.isArray(folders) ? folders.filter((id) => typeof id === "string") : undefined;
  } catch {
    return undefined;
  }
}
