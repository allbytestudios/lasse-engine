import { waits } from "./stories";
import { named, number, object, only, text, wholeNumber, type ProjectFile } from "./files";
import type { AnyNode } from "./nodes";

/** A picture that is used as a frame around something: its edges keep their size, and what is between them is stretched. */
export interface FrameFile {
  image: string;
  /** How wide the edges are, in pixels of the picture. */
  edge: number;
}

/** How conversations look and sound in this game. Everything has a default. Sizes are in the units of the screen. */
export interface TalkFile {
  /** How fast the text appears. Default 50. */
  lettersPerSecond?: number;
  /** One of the fonts that the game was given, or else a usual one. */
  font?: string;
  /** Of the letters. The default follows from the height of the screen. */
  size?: number;
  color?: string;
  /** Behind the text, if there is no frame. */
  background?: string;
  frame?: FrameFile;
  /** The least height of the box, without and with a portrait. */
  height?: number;
  portraitHeight?: number;
  /** How much higher portraits are than the lower edge of their place, so that heads can stand out above the box. Default 0. */
  portraitLift?: number;
  /** The plate with the name. */
  name?: { size?: number; color?: string; background?: string };
  choices?: { size?: number; frame?: FrameFile; /** Around the one that is chosen now. */ chosen?: FrameFile };
  /** Sounds of the project: while the text appears, when another choice is taken, and when a line is over. */
  sounds?: { write?: string; move?: string; next?: string };
}

/** One page of a conversation. */
export interface Line {
  text: string;
  /** Who says it. */
  who?: string;
  /** A picture of who says it, by its name among those that the game was given. */
  portrait?: string;
  /** What happens when the text has got so far, in this order. The project's own texts get them from their commands: see `readText`. */
  marks?: readonly Mark[];
}
export interface Mark {
  /** After this many letters. */
  at: number;
  /** The letters wait for so many seconds. */
  pause?: number;
  run?(owner: unknown): void;
}

export interface TalkOptions {
  /** What is said, page by page. */
  lines: readonly (string | Line)[];
  /** For all lines that don't say it themselves. */
  who?: string;
  portrait?: string;
  /** What the player can answer to the last line. */
  choices?: readonly string[];
  /** Who takes part. The box stays away from them if it can. */
  beside?: readonly AnyNode[];
  /** Calls when it is over, with the number of the answer. Not when it is cancelled, such as when the room changes. */
  then?(choice: number | undefined): void;
}

/** What a player sees of a conversation at this moment. */
export interface Shown {
  readonly line: Readonly<Line>;
  /** The part that can be read already. */
  readonly text: string;
  /** Whether that is all of it. */
  readonly whole: boolean;
  /** Empty until the player can choose. */
  readonly choices: readonly string[];
  readonly chosen: number;
  readonly beside: readonly AnyNode[];
}

interface Running {
  owner: unknown;
  lines: readonly { line: Readonly<Line>; letters: readonly string[] }[];
  choices: readonly string[];
  beside: readonly AnyNode[];
  then: TalkOptions["then"];
  at: number;
  /** Seconds since the line began. */
  passed: number;
  /** How many of its marks are behind it, and how long it still waits at the last one. */
  done: number;
  wait: number;
  whole: boolean;
  chosen: number;
  /** Gives the keys back. */
  release(): void;
}

const LETTERS = 50;

export function checkTalk(project: ProjectFile): void {
  if (project.talk === undefined) return;
  const colors = (values: Record<string, unknown>, names: string[], where: string) => {
    for (const name of names) if (values[name] !== undefined && !/^#[\da-f]{6}$/i.test(text(values[name], `${where}, ${name}`))) throw new Error(`${where}, ${name}: expected a color like "#ff8080"`);
  };
  const sizes = (values: Record<string, unknown>, names: string[], where: string) => {
    for (const name of names) if (values[name] !== undefined && number(values[name], `${where}, ${name}`) <= 0) throw new Error(`${where}, ${name}: it has to be more than 0`);
  };
  const frames = (values: Record<string, unknown>, names: string[], where: string) => {
    for (const name of names) {
      if (values[name] === undefined) continue;
      const frame = object(values[name], `${where}, ${name}`);
      only(frame, ["image", "edge"], `${where}, ${name}`);
      text(frame.image, `${where}, ${name}, image`);
      wholeNumber(frame.edge, `${where}, ${name}, edge`, 1);
    }
  };
  const talk = object(project.talk, "talk");
  only(talk, ["lettersPerSecond", "font", "size", "color", "background", "frame", "height", "portraitHeight", "portraitLift", "name", "choices", "sounds"], "talk");
  if (talk.portraitLift !== undefined) number(talk.portraitLift, "talk, portraitLift");
  if (talk.font !== undefined) text(talk.font, "talk, font");
  sizes(talk, ["lettersPerSecond", "size", "height", "portraitHeight"], "talk");
  colors(talk, ["color", "background"], "talk");
  frames(talk, ["frame"], "talk");
  const name = object(talk.name ?? {}, "talk, name"), choices = object(talk.choices ?? {}, "talk, choices"), sounds = object(talk.sounds ?? {}, "talk, sounds");
  only(name, ["size", "color", "background"], "talk, name");
  sizes(name, ["size"], "talk, name");
  colors(name, ["color", "background"], "talk, name");
  only(choices, ["size", "frame", "chosen"], "talk, choices");
  sizes(choices, ["size"], "talk, choices");
  frames(choices, ["frame", "chosen"], "talk, choices");
  only(sounds, ["write", "move", "next"], "talk, sounds");
  for (const [what, sound] of Object.entries(sounds)) named(project.sounds ?? {}, text(sound, `talk, sounds, ${what}`), "sound", `talk, sounds, ${what}`);
}

/**
 * The conversation that is going on, if there is one. While it is open, all keys belong to it, so nobody walks away: `use` shows the rest of a line, then the next one,
 * and takes an answer; `up` and `down` go through the answers. It draws nothing itself. Whoever shows the game does, and a program can read it.
 */
export class Talk {
  private running: Running | undefined;
  private shown: Shown | undefined;
  /** A story that waits for a conversation that was cancelled. */
  private late: (() => void)[] = [];

  constructor(private readonly style: TalkFile, private readonly play: (sound: string) => void, private readonly takeKeys: () => () => void) {}

  get open(): boolean { return this.running !== undefined; }
  /** Whether letters are appearing. */
  get writing(): boolean { return this.running !== undefined && !this.running.whole; }

  /** What can be seen of it. It is the same object until something changes. */
  get now(): Shown | undefined {
    const { running } = this;
    // A line that is only commands shows nothing.
    if (!running || running.lines[running.at]!.letters.length === 0) return undefined;
    const { line, letters } = running.lines[running.at]!, { whole, chosen, beside } = running;
    const text = whole ? line.text : letters.slice(0, this.count(running)).join(""), choices = this.choosing(running) ? running.choices : [];
    const { shown } = this;
    if (shown && shown.line === line && shown.text === text && shown.whole === whole && shown.chosen === chosen && shown.choices.length === choices.length) return shown;
    return (this.shown = { line, text, whole, choices, chosen, beside });
  }

  /** For the scripts: see `Script.talk`. */
  start(owner: unknown, { lines, who, portrait, choices = [], beside = [], then }: TalkOptions): () => void {
    if (this.running) throw new Error(`someone is talking already: ${JSON.stringify(this.running.lines[this.running.at]!.line.text)}. world.talk.open says so`);
    if (lines.length === 0) throw new Error("a conversation needs at least one line");
    const running: Running = {
      owner, choices: [...choices], beside: [...beside], then, at: 0, passed: 0, done: 0, wait: 0, whole: false, chosen: 0, release: () => {},
      lines: lines.map((given) => {
        const line = { ...(who !== undefined && { who }), ...(portrait !== undefined && { portrait }), ...(typeof given === "string" ? { text: given } : given) };
        if (line.text.trim() === "" && !line.marks?.length) throw new Error("a line of a conversation is empty");
        return { line, letters: line.text.trim() === "" ? [] : [...line.text] };
      }),
    };
    if (choices.length > 0 && running.lines.at(-1)!.letters.length === 0) throw new Error("the last line has to say something, because there are choices");
    running.release = this.takeKeys();
    this.running = running;
    this.shown = undefined;
    return () => { if (this.running === running) this.end(); };
  }

  /** For the world: a key was pressed. */
  press(action: string): void {
    const { running } = this;
    if (!running) return;
    const { sounds = {} } = this.style;
    if (action === "use") {
      if (!running.whole) return this.reach(running, true);
      if (sounds.next !== undefined) this.play(sounds.next);
      this.next(running);
    } else if ((action === "up" || action === "down") && this.choosing(running) && running.choices.length > 1) {
      running.chosen = (running.chosen + (action === "up" ? -1 : 1) + running.choices.length) % running.choices.length;
      if (sounds.move !== undefined) this.play(sounds.move);
    }
  }

  advance(dt: number): void {
    for (const call of this.late.splice(0)) call();
    const { running } = this;
    if (!running || running.whole) return;
    const waited = Math.min(running.wait, dt);
    running.wait -= waited;
    running.passed += dt - waited;
    if (running.wait <= 0) this.reach(running, false);
  }

  /** Does what the text has got to. With `all`, the rest of the line appears at once: nothing waits, but everything in it still happens. */
  private reach(running: Running, all: boolean): void {
    const { letters, line: { marks = [] } } = running.lines[running.at]!;
    while (running.done < marks.length && (all || marks[running.done]!.at <= this.count(running))) {
      const { at, pause, run } = marks[running.done++]!;
      run?.(running.owner);
      // It may have ended the conversation.
      if (this.running !== running) return;
      if (pause === undefined || all) continue;
      Object.assign(running, { passed: at / this.speed, wait: pause });
      if (pause > 0) return;
    }
    if (!all && this.count(running) < letters.length) return;
    running.whole = true;
    if (letters.length === 0) this.next(running);
  }

  private next(running: Running): void {
    if (running.at < running.lines.length - 1) {
      Object.assign(running, { at: running.at + 1, passed: 0, done: 0, wait: 0, whole: false });
      // Nobody has to see that there was a line with nothing to read.
      if (running.lines[running.at]!.letters.length === 0) this.reach(running, false);
      return;
    }
    // It is over before anyone hears of it, so that they can start another one.
    this.end();
    running.then?.(running.choices.length > 0 ? running.chosen : undefined);
  }

  /** Ends it at once, without an answer. With an owner, only if it is theirs. Only a story that waits for it goes on, in the next step. */
  cancel(owner?: unknown): void {
    const { running } = this;
    if (!running || (owner !== undefined && running.owner !== owner)) return;
    this.end();
    const { then } = running;
    if (then && waits.has(then)) this.late.push(() => then(undefined));
  }

  private end(): void {
    this.running?.release();
    this.running = this.shown = undefined;
  }

  private choosing({ at, lines, whole }: Running): boolean {
    return whole && at === lines.length - 1;
  }

  private count({ passed }: Running): number {
    return Math.floor(passed * this.speed + 1e-6);
  }
  private get speed(): number { return this.style.lettersPerSecond ?? LETTERS; }
}
