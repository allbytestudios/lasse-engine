import { Emitter, type Point } from "@lasse-engine/core";
import { named, number, object, only, text, type SoundFile } from "./files";
import { Sound, type AnyNode } from "./nodes";
import type { World } from "./world";

/** The sorts of sound that a player can set a volume for. */
export const soundGroups = ["music", "effects", "surroundings"] as const;
export type SoundGroup = (typeof soundGroups)[number];

/** A sound as it is heard now: how loud, from 0, and from which side, from -1 (left) to 1 (right). */
export interface Heard { sound: string; volume: number; side: number; /** It begins so many seconds after this step, for a moment between two steps. */ wait?: number }
export interface Music { sound: string; volume: number; /** How long it takes to fade over, in seconds. */ fade: number }
export interface PlayOptions {
  /** 1 is as loud as the project says. */
  volume?: number;
  /** Where it comes from: a node, or a place in the world. Without it, it is heard everywhere. */
  from?: AnyNode | Point;
  /** Begins so many seconds later, for a moment between two steps. Not for longer: that is what `after` is for. */
  wait?: number;
  /** How far away it can still be heard, in the world. Default 400. */
  reach?: number;
}

const REACH = 400;

/** What there is to hear in a game. It only says so: whoever shows the game plays it, and a program can read it. */
export class Sounds extends Emitter<{ play: Heard; music: Music | undefined }> {
  private now: Music | undefined;

  constructor(private readonly world: World) {
    super();
    for (const [name, file] of Object.entries(object(world.project.sounds ?? {}, "sounds"))) {
      const where = `sound ${name}`, { group = "effects", volume = 1, speed = 1, ...rest } = object(file, where);
      only(rest, ["file"], where);
      text(rest.file, `${where}, file`);
      named(Object.fromEntries(soundGroups.map((known) => [known, known])), text(group, `${where}, group`), "group", where);
      if (number(volume, `${where}, volume`) < 0) throw new Error(`${where}: its volume can't be below 0`);
      if (number(speed, `${where}, speed`) <= 0) throw new Error(`${where}: its speed has to be above 0`);
      if (group === "music" && speed !== 1) throw new Error(`${where}: music always has its own speed`);
    }
  }

  /** What the project says about a sound. */
  file(name: string): SoundFile {
    return named(this.world.project.sounds ?? {}, name, "sound", "sounds");
  }

  /** Plays a sound once. */
  play(sound: string, { volume = 1, from, reach = REACH, wait = 0 }: PlayOptions = {}): void {
    const loud = volume * (this.file(sound).volume ?? 1);
    const place = from && ("worldPosition" in from ? from.worldPosition : from);
    const heard = { sound, ...(place ? this.at(place, reach, loud) : { volume: loud, side: 0 }), ...(wait > 0 && { wait }) };
    if (heard.volume > 0) this.emit("play", heard);
  }

  /** The music that is playing, or that is fading in. */
  get music(): Readonly<Music> | undefined { return this.now; }

  /** Lets this music fade in, and what was playing fade out. The same music just goes on, also in another room. */
  playMusic(sound: string, { volume = 1, fade = 1 }: { volume?: number; fade?: number } = {}): void {
    const loud = volume * (this.file(sound).volume ?? 1);
    if (this.now?.sound === sound && this.now.volume === loud) return;
    this.now = { sound, volume: loud, fade };
    this.emit("music", this.now);
  }

  stopMusic({ fade = 1 }: { fade?: number } = {}): void {
    if (!this.now) return;
    this.now = undefined;
    this.leaving = fade;
    this.emit("music", undefined);
  }
  /** How long the music that was stopped takes to fade out. */
  leaving = 1;

  /** What goes on all the time in this room, such as wind, or a brook that is louder nearby. Also the pen, while someone's words appear. */
  get around(): (Heard & { by: object })[] {
    const { talk, project } = this.world, pen = project.talk?.sounds?.write;
    const writing = pen !== undefined && talk.writing ? [{ by: talk, sound: pen, volume: this.file(pen).volume ?? 1, side: 0 }] : [];
    return [...writing, ...this.world.soundNodes.filter((node) => node.playing && !node.music).map((node) => {
      const loud = node.volume * (this.file(node.sound).volume ?? 1);
      return { by: node, sound: node.sound, ...(node.reach > 0 ? this.at(node.worldPosition, node.reach, loud) : { volume: loud, side: 0 }) };
    })];
  }

  /** People hear from the middle of the screen. */
  private at({ x, y }: Point, reach: number, volume: number): { volume: number; side: number } {
    const { screen, view: ear } = this.world;
    const near = Math.max(0, 1 - Math.hypot(x - ear.x, y - ear.y) / reach);
    return { volume: volume * near * near, side: Math.max(-1, Math.min(1, (x - ear.x) / reach)) };
  }
}
