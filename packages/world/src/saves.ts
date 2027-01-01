import type { Direction } from "@lasse-engine/core";
import { directionOf, stepToward } from "@lasse-engine/core";
import { FileError, named, number, object, only, text, type ProjectFile } from "./files";
import type { Plain } from "./recording";

/** Where the player stands in the room, measured in the world. */
export interface Place { x: number; y: number; facing: Direction }

/** A saved game: where the player is, and what the game remembers. It is plain data, for a file or the browser. */
export interface Saved {
  /** The version of this form. */
  saved: 1;
  room: string;
  player: Place;
  /** What lasts as long as `save`. */
  memory: { [key: string]: Plain };
  /** Which playthrough it belongs to: all saved games that come from the same new game have the same one. */
  playthrough?: string;
}

const isDirection = (value: unknown): value is Direction => {
  try {
    return directionOf(stepToward(value as Direction)) === value;
  } catch {
    return false;
  }
};

export function checkPlace(value: unknown, where: string): Place {
  const place = object(value, where);
  only(place, ["x", "y", "facing"], where);
  number(place.x, `${where}, x`), number(place.y, `${where}, y`);
  if (!isDirection(place.facing)) throw new FileError(`${where}, facing`, `${JSON.stringify(place.facing)} isn't a direction`);
  return place as unknown as Place;
}

/** Checks a saved game that comes from a file or the browser, and says what is wrong with it. */
export function readSaved(data: unknown, project: Pick<ProjectFile, "scenes">): Saved {
  const file = object(data, "saved game");
  if (file.saved !== 1) throw new FileError("saved game", `this is version ${JSON.stringify(file.saved)}, and only version 1 can be read`);
  only(file, ["saved", "room", "player", "memory", "playthrough"], "saved game");
  named(project.scenes, text(file.room, "saved game, room"), "scene", "saved game, room");
  checkPlace(file.player, "saved game, player");
  object(file.memory, "saved game, memory");
  if (file.playthrough !== undefined) text(file.playthrough, "saved game, playthrough");
  return file as unknown as Saved;
}

/** The saved games of one game in this browser, by name. */
export interface Saves {
  /** Gives false when the browser doesn't keep it, such as when it has no room left. */
  write(name: string, saved: Saved): boolean;
  /** Undefined when there is none with this name. What is broken is an error, so that nobody thinks it is a new game. */
  read(name: string): Saved | undefined;
  remove(name: string): void;
  /** With the time of each, in milliseconds since 1970, and the latest first. */
  list(): { name: string; time: number }[];
}

/** `game` is a name that no other game on this site has. */
export function browserSaves(game: string, project: Pick<ProjectFile, "scenes">, storage: Storage = localStorage): Saves {
  const start = `lasse:${game}:save:`;
  const stored = (name: string): { time: number; saved: unknown } | undefined => {
    const found = storage.getItem(start + name);
    if (found === null) return undefined;
    try {
      return JSON.parse(found) as { time: number; saved: unknown };
    } catch {
      throw new FileError(`saved game "${name}"`, "this isn't JSON");
    }
  };
  return {
    write(name, saved) {
      try {
        storage.setItem(start + name, JSON.stringify({ time: Date.now(), saved }));
        return true;
      } catch {
        return false;
      }
    },
    read(name) {
      const found = stored(name);
      return found && readSaved(found.saved, project);
    },
    remove(name) { storage.removeItem(start + name); },
    list() {
      const names = Array.from({ length: storage.length }, (_, i) => storage.key(i)!).filter((key) => key.startsWith(start)).map((key) => key.slice(start.length));
      return names.map((name) => {
        try {
          return { name, time: Number(stored(name)?.time) || 0 };
        } catch {
          return { name, time: 0 };
        }
      }).sort((a, b) => b.time - a.time || (a.name < b.name ? -1 : 1));
    },
  };
}
