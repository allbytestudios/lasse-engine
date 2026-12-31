// Which files are open, and which one is in front. Needs no page.

export interface Layout {
  /** The ids of the open files, in the order of their tabs. */
  tabs: string[];
  front?: string;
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

/** Opens a file behind the one in front, or only brings it to the front if it is open already. */
export function opened({ tabs, front }: Layout, id: string): Layout {
  if (tabs.includes(id)) return { tabs, front: id };
  const at = front === undefined ? tabs.length : tabs.indexOf(front) + 1;
  return { tabs: [...tabs.slice(0, at), id, ...tabs.slice(at)], front: id };
}

/** Closes a file. If it was in front, the one after it comes to the front, or else the one before it. */
export function closed({ tabs, front }: Layout, id: string): Layout {
  const at = tabs.indexOf(id), rest = tabs.filter((other) => other !== id);
  return rest.length === 0 ? { tabs: [] } : { tabs: rest, front: front === id ? rest[Math.min(at, rest.length - 1)]! : front! };
}

/** The layout of an earlier visit. What isn't in the project any more is left out. */
export function remembered(text: string | null, known: readonly string[]): Layout {
  try {
    const { tabs, front } = JSON.parse(text ?? "{}") as Partial<Record<keyof Layout, unknown>>;
    if (!Array.isArray(tabs)) return { tabs: [] };
    const still = [...new Set(tabs)].filter((id): id is string => known.includes(id as string));
    return still.length === 0 ? { tabs: [] } : { tabs: still, front: still.includes(front as string) ? (front as string) : still[0]! };
  } catch {
    return { tabs: [] };
  }
}
