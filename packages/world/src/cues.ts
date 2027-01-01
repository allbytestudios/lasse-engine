import { FileError, list, named, number, object, only, text, wholeNumber, type ProjectFile } from "./files";

/** The same as in the core: keeps rounding error from making something a step late. */
const EARLY = 1e-6;

/** Something that happens at a place in an animation, as it was read from the file. */
export interface Cue { frame: number; name?: string; sound?: string; volume: number; /** Its place, in seconds from the start at normal speed. */ start: number; shift: number }
/** What a script hears of it. */
export interface CueHeard { name: string; frame: number; animation: string }
export interface Cued { cues: readonly Cue[]; /** One round of the animation at normal speed, in seconds. */ length: number; repeats: boolean }

/** `frames` has the way back of a back-and-forth too, and the file names the first `count` of them. */
export function readCues(given: unknown, frames: readonly { seconds: number }[], count: number, project: ProjectFile, where: string): Cue[] {
  const ends: number[] = [];
  for (const { seconds } of frames) ends.push((ends.at(-1) ?? 0) + seconds);
  const length = ends.at(-1)!, lasts = `the animation, which takes ${Math.round(length * 1000) / 1000} seconds`;
  return list(given, `${where}, cues`).map((one, i) => {
    const at = `${where}, cue ${i + 1}`, cue = object(one, at);
    only(cue, ["at", "frame", "name", "sound", "volume", "shift"], at);
    if ((cue.at === undefined) === (cue.frame === undefined)) throw new FileError(at, "it needs either `at`, in seconds from the start, or `frame`");
    let frame: number, start: number;
    if (cue.at === undefined) {
      frame = wholeNumber(cue.frame, `${at}, frame`, 0);
      if (frame >= count) throw new FileError(at, `there is no frame ${frame}. It is the place in \`frames\`, from 0 to ${count - 1}`);
      start = frame === 0 ? 0 : ends[frame - 1]!;
    } else {
      start = number(cue.at, `${at}, at`);
      if (!(start >= 0 && start <= length)) throw new FileError(at, `${start} seconds isn't in ${lasts}`);
      frame = ends.findIndex((end) => end > start + EARLY);
      if (frame < 0) frame = frames.length - 1;
    }
    if (cue.name === undefined && cue.sound === undefined) throw new FileError(at, "it needs a name, a sound, or both");
    const shift = cue.shift === undefined ? 0 : number(cue.shift, `${at}, shift`), volume = cue.volume === undefined ? 1 : number(cue.volume, `${at}, volume`);
    if (Math.abs(shift) >= length) throw new FileError(at, `a shift has to be shorter than ${lasts}`);
    if (volume < 0) throw new FileError(at, "its volume can't be below 0");
    if (cue.sound !== undefined) named(project.sounds ?? {}, text(cue.sound, `${at}, sound`), "sound", at);
    return {
      frame, start, shift, volume,
      ...(cue.name !== undefined && { name: text(cue.name, `${at}, name`) }), ...(cue.sound !== undefined && { sound: cue.sound as string }),
    };
  });
}

/** A cue that came in a step. `wait` is how much of the step was still to go then, in seconds. A sound that waits so long after the step is always equally late, and its time is exact. */
export interface Due { cue: Cue; wait: number }

/** Follows one animation that plays, and says which cues have come. Each comes once in every round, however much time passes at once. */
export class CueTrack {
  /** How far it is, with all rounds before. */
  private passed = 0;
  /** In which round each comes next. */
  private readonly next: number[];

  constructor(readonly animation: string, private readonly of: Cued) { this.next = of.cues.map(() => 0); }

  /** When a cue comes in a round. A shift is in real seconds, so a fast animation gets through more of it. */
  private when({ start, shift }: Cue, speed: number): number {
    const at = start + shift * speed;
    return this.of.repeats ? at : Math.min(at, this.of.length);
  }

  /** Lets time pass. `seconds` is where the core is in this round, which is always right. */
  advance(dt: number, speed: number, seconds: number): Due[] {
    const { next, of: { cues, length, repeats } } = this, due: { cue: Cue; at: number }[] = [];
    const passed = this.passed + dt * speed;
    this.passed = repeats ? Math.max(0, Math.round((passed - seconds) / length)) * length + seconds : seconds;
    cues.forEach((cue, i) => {
      for (;;) {
        const at = next[i]! * length + this.when(cue, speed);
        if (!(at <= this.passed + EARLY)) return;
        due.push({ cue, at });
        next[i] = repeats ? next[i]! + 1 : Infinity;
      }
    });
    return due.sort((a, b) => a.at - b.at).map(({ cue, at }) => ({ cue, wait: speed > 0 ? Math.min(dt, Math.max(0, dt - (this.passed - at) / speed)) : 0 }));
  }

  /** Someone went to another place by hand. What was jumped over doesn't come. */
  jump(seconds: number, speed: number): void {
    const { length, repeats, cues } = this.of;
    this.passed = repeats ? Math.floor((this.passed + EARLY) / length) * length + seconds : seconds;
    cues.forEach((cue, i) => {
      const when = this.when(cue, speed), ahead = (this.passed - when - 2 * EARLY) / length;
      this.next[i] = repeats ? Math.max(0, Math.ceil(ahead)) : ahead > 0 ? Infinity : 0;
    });
  }
}
