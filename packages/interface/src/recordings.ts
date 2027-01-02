// Recordings that a program keeps in the browser, so that they are still there when the page comes back with changed code.
import { readRecording, type Recording } from "@lasse-engine/world";

export interface Recordings {
  /** Gives how many letters it took. An error says that there is no room. */
  write(name: string, recording: Recording): number;
  read(name: string): Recording | undefined;
  names(): string[];
  remove(name: string): void;
}

/** `game` is a name that no other game on this site has. */
export function browserRecordings(game: string, storage: Storage = localStorage): Recordings {
  const start = `lasse:${game}:recording:`;
  return {
    write(name, recording) {
      const written = JSON.stringify(recording);
      try {
        storage.setItem(start + name, written);
      } catch {
        throw new Error(`the browser has no room for this recording of ${Math.ceil(written.length / 1000)} thousand letters. Remove another one first`);
      }
      return written.length;
    },
    read(name) {
      const found = storage.getItem(start + name);
      return found === null ? undefined : readRecording(found);
    },
    names: () => Array.from({ length: storage.length }, (_, i) => storage.key(i)!).filter((key) => key.startsWith(start)).map((key) => key.slice(start.length)).sort(),
    remove(name) { storage.removeItem(start + name); },
  };
}
