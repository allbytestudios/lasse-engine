import { Emitter, type KeyMap } from "@lasse-engine/core";
import { FileError, named, object } from "./files";
import { soundGroups, type SoundGroup } from "./sounds";
import type { Touch } from "./touch";

/** What a preference of a game can be. */
export type Preference = number | string | boolean;
const isPreference = (value: unknown): value is Preference => typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
const groups = Object.fromEntries(soundGroups.map((name) => [name, name]));

/**
 * For scripts, as `world.preferences`: what belongs to the player, and not to a saved game. Volumes, keys and the controls on a touch screen are always there, and the project adds its own, with the values that they
 * have at first: `"preferences": { "fastFights": false }`. `change` tells of each by its name, and of the others as `volumes`, `keys` and `touch`. `showGame` keeps all of it with `keep`.
 */
export class Preferences extends Emitter<{ change: string }> {
  private readonly loud = new Map<SoundGroup, number>();
  private readonly own = new Map<string, Preference>();

  constructor(private readonly usual: Readonly<Record<string, Preference>>, private readonly keyMap: KeyMap, private readonly touch: Touch) {
    super();
    for (const [name, value] of Object.entries(object(usual, "preferences"))) {
      if (["volumes", "keys", "touch"].includes(name)) throw new FileError("preferences", `"${name}" is there already`);
      if (!isPreference(value)) throw new FileError(`preferences, ${name}`, "expected a number, a text, true or false");
    }
    keyMap.on("change", () => this.emit("change", "keys"));
    touch.on("change", () => this.emit("change", "touch"));
  }

  /** One of the game's own. */
  get<Value extends Preference = Preference>(name: string): Value { return (this.own.get(name) ?? named(this.usual, name, "preference", "preferences")) as Value; }
  set(name: string, value: Preference): void {
    const usual = named(this.usual, name, "preference", "preferences");
    if (!isPreference(value) || typeof value !== typeof usual) throw new FileError(`preferences, ${name}`, `expected something like ${JSON.stringify(usual)}, not ${JSON.stringify(value)}`);
    if (value === this.get(name)) return;
    if (value === usual) this.own.delete(name);
    else this.own.set(name, value);
    this.emit("change", name);
  }

  /** How loud a sort of sound is, from 0 to 1. */
  volume(group: SoundGroup): number { return this.loud.get(named(groups, group, "group", "volume") as SoundGroup) ?? 1; }
  setVolume(group: SoundGroup, volume: number): void {
    if (!(volume >= 0 && volume <= 1)) throw new Error(`a volume goes from 0 to 1, and not to ${volume}`);
    if (volume === this.volume(group)) return;
    if (volume === 1) this.loud.delete(group);
    else this.loud.set(group, volume);
    this.emit("change", "volumes");
  }

  /** Only what the player chose, as plain data to keep. */
  get chosen(): Chosen {
    const { keyMap: { chosen: keys }, touch: { chosen: touch } } = this, volumes = Object.fromEntries(this.loud), own = Object.fromEntries(this.own);
    return Object.fromEntries(Object.entries({ volumes, keys, touch, own }).filter(([, part]) => Object.keys(part).length > 0));
  }

  /** Takes what `chosen` gave. It may come from an older version of the game, or be damaged, so what doesn't fit is left out. Parts that aren't in it stay as they are. */
  choose(chosen: unknown): void {
    const { volumes, keys, touch, own } = part(chosen);
    if (keys !== undefined) this.keyMap.choose(keys);
    if (touch !== undefined) this.touch.choose(touch);
    for (const [group, volume] of Object.entries(part(volumes))) if (Object.hasOwn(groups, group) && typeof volume === "number" && volume >= 0 && volume <= 1) this.setVolume(group as SoundGroup, volume);
    for (const [name, value] of Object.entries(part(own))) if (Object.hasOwn(this.usual, name) && isPreference(value) && typeof value === typeof this.usual[name]) this.set(name, value);
  }
}

export interface Chosen { volumes?: Record<string, number>; keys?: Record<string, string[]>; touch?: { controls?: boolean; swapped?: boolean }; own?: Record<string, Preference> }
const part = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Keeps what a player chose in the browser, under the name of the game. */
export function browserPreferences(game: string, storage: () => Storage = () => localStorage): { read(): unknown; write(chosen: Chosen): void } {
  const name = `lasse:${game}:preferences`;
  return {
    // Broken, or refused by the browser, is the same as nothing: the game can still be played.
    read() { try { return JSON.parse(storage().getItem(name) ?? "{}"); } catch { return {}; } },
    write(chosen) { try { storage().setItem(name, JSON.stringify(chosen)); } catch { /* It lasts until the page is closed. */ } },
  };
}

/** For scripts, as `world.fullscreen`. A browser allows it only right after a key, a click or a tap, and some phones and pages never do. */
export class Fullscreen extends Emitter<{ change: void }> {
  private now = false;
  private ask: ((on: boolean) => void) | undefined;

  /** Without `can`, a game has nothing to offer here, and hides it. */
  constructor(readonly can: boolean) { super(); }
  /** How it really is, also after the player has left it with Escape. */
  get is(): boolean { return this.now; }
  /** Asks the browser for it. If that works, `is` changes a moment later. */
  set(on: boolean): void { if (this.can && on !== this.now) this.ask?.(on); }

  /** For whoever shows the game: what to do when a script asks, and how it is by now. */
  connect(ask: (on: boolean) => void): void { this.ask = ask; }
  tell(is: boolean): void {
    if (is === this.now) return;
    this.now = is;
    this.emit("change", undefined);
  }
}
