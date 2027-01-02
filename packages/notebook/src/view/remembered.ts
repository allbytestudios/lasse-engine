/** What is open or folded on this device, as a list of names in the browser's storage. The oldest ones are forgotten when there are too many. */
export function remembered(key: string, id: string, most = 100): { on: boolean; set(on: boolean): void } {
  const read = (): string[] => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(saved) ? saved.filter((one): one is string => typeof one === "string") : [];
    } catch {
      return []; // storage can be off, or hold something else
    }
  };
  return {
    on: read().includes(id),
    set(on) {
      const others = read().filter((one) => one !== id);
      try {
        localStorage.setItem(key, JSON.stringify(on ? [...others.slice(1 - most), id] : others));
      } catch {} // then it isn't known next time
    },
  };
}
