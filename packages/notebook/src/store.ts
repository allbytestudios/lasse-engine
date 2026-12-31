import { openRecords, type Records } from "@lasse-engine/studio/src/tools";
import type { NotebookStore, Saved } from "./session";

/** Keeps what people do in memory only. */
export function memoryStore(): NotebookStore {
  const kept = new Map<string, Saved>();
  return { load: async (id) => structuredClone(kept.get(id)), save: (id, saved) => void kept.set(id, structuredClone(saved)) };
}

/**
 * Keeps what people do in this browser. `person` keeps several people apart. The database needs a moment, which it doesn't get
 * when the page closes, so a copy waits in localStorage until it is done.
 */
export async function browserStore(person = "", records?: Records): Promise<NotebookStore> {
  const kept = records ?? (await openRecords());
  const nameOf = (id: string) => `notebook/${person}/${id}`;
  const waiting = (id: string) => `unsaved:${nameOf(id)}`;
  return {
    async load(id) {
      const copy = read(waiting(id));
      if (copy !== null) {
        await kept.put(nameOf(id), JSON.parse(copy));
        write(waiting(id), null);
      }
      const name = nameOf(id);
      return (await kept.all(name))[""] as Saved | undefined;
    },
    save(id, saved) {
      const copy = JSON.stringify(saved);
      if (kept.lasting) write(waiting(id), copy);
      return kept.put(nameOf(id), saved).then(() => read(waiting(id)) === copy && write(waiting(id), null), () => {}).then(() => {});
    },
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // the browser blocks storage
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Not remembered next time. */ }
}
