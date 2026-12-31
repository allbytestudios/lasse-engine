import { Emitter, Random, Timers } from "@lasse-engine/core";
import { Core, Happened } from "@lasse-engine/wasm";
import { buildNode, buildScene, changeNode } from "./build";
import { Controls, type Keys } from "./controls";
import { checkDialogues, Dialogues } from "./dialogue";
import { FileError, list, named, number, object, only, text, wholeNumber, yesNo, type AnimationFile, type ProjectFile, type SheetFile } from "./files";
import { AnimatedSprite, Area, Camera, Character, Node, Sound, type AnyNode } from "./nodes";
import type { AnyScript, Scripts } from "./script";
import { lookOf, plain, type Change as FromOutside, type Plain, type Recording } from "./recording";
import { readSaved, type Place, type Saved } from "./saves";
import { Sounds } from "./sounds";
import { sheetsIn } from "./needs";
import { Stories } from "./stories";
import { checkTalk, Talk } from "./talk";
import { Tweens } from "./tweens";
import { Walk } from "./walk";

export type { Keys } from "./controls";
/** How long the screen takes to go dark, and to come back, in seconds. */
const FADE = 0.25;
/** After this many steps, a recording notes how the game looks. */
const MARK = 60;
const noKeys: Keys = { isDown: () => false, on: () => () => {} };

export interface WorldOptions {
  project: ProjectFile;
  /** The scene to begin with. */
  start: string;
  scripts?: Scripts;
  keys?: Keys;
  /** The size of the screen, so that a camera knows how much it shows. */
  screen?: { width: number; height: number };
  /** Decides all chance in the game: the same seed, steps and keys give the same game. Without it, every game is different. */
  seed?: string | number;
  /** What the game remembers from the start, such as from a saved game. Plain data. */
  memory?: Readonly<Record<string, Plain>>;
  /** Goes on with this saved game instead of beginning at `start` with `memory`. */
  saved?: Saved;
}

interface Change { scene: string; at: string; who: Character | undefined; saved?: Saved }

/** A game that is running: its nodes, their scripts, and what they need to know. It draws nothing itself. It says `room` when another room is there,
 * and `differs` when a recording that is played again doesn't give the same game any more. */
export class World extends Emitter<{ room: string; differs: number }> {
  private top!: AnyNode;
  private current: string;
  private next: Change | undefined;
  private dark = 0;
  /** How often the areas have looked who is in them. */
  round = 0;
  readonly screen: { width: number; height: number };
  /** What the game remembers from room to room, such as which chests are open. */
  readonly memory = new Map<string, unknown>();
  readonly project: ProjectFile;
  readonly scripts: Scripts;
  /** All chance in the game comes from here, so that a game can be repeated. `random.seed` says with which seed. */
  readonly random: Random;
  /** For the scripts: see `Script.after`. */
  readonly timers = new Timers();
  /** For the scripts: see `Script.tween`. */
  readonly tweens = new Tweens();
  /** What there is to hear, and how to play a sound. */
  readonly sound: Sounds;
  /** The conversation that is going on. A script starts one with `Script.talk`. */
  readonly talk: Talk;
  /** What is happening step by step. A script starts it with `Script.story`. */
  readonly stories = new Stories((seconds, call) => this.timers.after(seconds, call));
  /** What people say, from the files of the project. */
  readonly dialogues: Dialogues;
  private count = 0;
  private readonly controls: Controls;
  private readonly begun: Pick<Recording, "start" | "seed" | "memory" | "place">;
  private readonly marks: Recording["marks"] = [];
  private seconds = 0;
  private inStep = false;
  private drawn = false;
  private different: number | undefined;
  /** Which keys are held down, and a `press` when one goes down. A press waits for the next step, so it always belongs to one. */
  readonly keys: Keys;
  /** The names of the sheets. Their place in this list is their number in the core. */
  readonly sheets: readonly string[];
  private readonly layerNames: readonly string[];
  private readonly animations = new Map<string, Map<string, number>>();
  private readonly nodes = new Map<number, AnyNode>();
  private running: AnyScript[] = [];
  private starting: AnyScript[] = [];

  private constructor(readonly core: Core, options: WorldOptions, private readonly replay?: Recording) {
    super();
    this.project = options.project;
    this.scripts = options.scripts ?? {};
    this.screen = options.screen ?? { width: 0, height: 0 };
    this.random = new Random(options.seed ?? crypto.randomUUID());
    const saved = options.saved && readSaved(options.saved, this.project), start = saved?.room ?? options.start, place = saved?.player ?? replay?.place;
    const memory = plain(saved?.memory ?? options.memory ?? {});
    this.begun = { start, seed: this.random.seed, memory: plain(memory), ...(place && { place: plain(place) }) };
    for (const [key, value] of Object.entries(memory)) this.memory.set(key, value);
    this.controls = new Controls(options.keys ?? noKeys, replay?.entries);
    const { controls } = this;
    controls.begin(0);
    // Nobody can do anything while the screen goes dark, and during a conversation or a story nothing else.
    this.keys = { isDown: (action) => !this.next && !this.talk.open && !this.stories.open && controls.isDown(action), on: controls.on.bind(controls) };
    this.layerNames = list(this.project.layers ?? ["walls", "people"], "layers").map((name) => text(name, "layers"));
    if (this.layerNames.length > 32) throw new FileError("layers", "there can be at most 32");
    this.sheets = Object.keys(object(this.project.sheets, "sheets"));
    for (const name of this.sheets) checkSheet(this.project.sheets[name]!, `sheet ${name}`);
    for (const [set, animations] of Object.entries(this.project.animations ?? {})) this.readAnimations(set, animations);
    this.sound = new Sounds(this);
    checkTalk(this.project);
    this.talk = new Talk(this.project.talk ?? {}, (sound) => this.sound.play(sound));
    checkDialogues(this.project);
    this.dialogues = new Dialogues(this.project, this.memory, this.random, this.talk);
    this.current = start;
    this.top = buildScene(this, start, this);
    if (place) this.put(place, this.top);
    this.startMusic();
    this.startScripts();
    // Finds out who is where and what to draw, before any time has passed.
    this.finish(0);
    controls.end();
    this.afterStep();
  }

  static async open(options: WorldOptions): Promise<World> {
    return new World(await Core.open(), options);
  }

  /**
   * The same game as in the recording: each `update` does one of its steps, while `replaying` is true. After that the player goes on from there. `differs` says where
   * it isn't the same any more, which means that the project has changed since, or that something in the game doesn't come from its steps, keys and seed.
   */
  static async replay(options: Pick<WorldOptions, "project" | "scripts" | "keys">, recording: Recording): Promise<World> {
    const { start, seed, screen, memory } = recording;
    return new World(await Core.open(), { ...options, start, seed, screen, memory }, plain(recording));
  }

  /** Whether it still follows a recording. */
  get replaying(): boolean { return this.controls.replaying; }
  /** The first step after which the game was noticed to be another one than in the recording. It is checked once a second and at the end. */
  get differs(): number | undefined { return this.different; }

  /** Everything since the start, to play it again exactly. Things that were changed from outside without `prepare` are missing in it. */
  get recording(): Recording {
    const { count, marks, controls: { entries } } = this;
    const last = marks.at(-1)?.[0] !== count && !entries.some(([step]) => step > count);
    return plain({ recording: 1, ...this.begun, screen: { width: this.screen.width, height: this.screen.height }, steps: count, entries, marks: last ? [...marks, [count, this.looks()]] : marks });
  }

  /** Whether the player can do something now. It is false while the room changes. */
  get ready(): boolean { return !this.next; }

  /** Sets something from outside, between two steps, such as a tool or a test does. Scripts change things themselves instead. */
  prepare(change: FromOutside): void {
    if (this.inStep) throw new Error("prepare is for tools and tests. A script can change the game directly");
    if (this.replaying) throw new Error("this game follows a recording, so nothing can be changed yet");
    this.carryOut(change);
  }

  /** Whether the game can be saved now. It can't while the room changes, or in the middle of a conversation or a story, because those can't go on from the middle. */
  get canSave(): boolean { return !this.next && !this.talk.open && !this.stories.open && this.player !== undefined; }

  /**
   * The room, where the player stands, and everything in `memory`. The rest of the room begins anew, so whatever should stay has to be in `memory`.
   * `World.open` with `saved`, or `prepare({ do: "load", saved })`, goes on from there.
   */
  save(): Saved {
    const { player } = this;
    if (!this.canSave || !player) throw new Error("the game can't be saved now. world.canSave says when it can");
    return plain({ saved: 1, room: this.current, player: { ...player.worldPosition, facing: player.script(Walk).facing }, memory: Object.fromEntries(this.memory) as Saved["memory"] });
  }

  /** The first node of the room, with everything in it. */
  get root(): AnyNode { return this.top; }
  /** The name of the scene that the player is in. */
  get room(): string { return this.current; }
  /** How many steps the game has done, also those while the screen was dark. */
  get steps(): number { return this.count; }
  /** How long the game has been going on, in seconds. It stands still while the room changes. */
  get time(): number { return this.timers.time; }
  /** How dark the screen is while the room changes: from 0 to 1. */
  get fade(): number { return this.dark; }
  /** The character that the player walks with. */
  get player(): Character | undefined { return playerIn(this.top); }

  /**
   * Leaves this room for another one. The screen goes dark, and meanwhile the game stands still. `who` arrives at the node `at` in the new room, as the player
   * character that is in it, or else as the same character as here. What has to be remembered goes into `memory`, because the nodes of this room are removed.
   */
  go(scene: string, { at = "", who }: { at?: string; who?: Character } = {}): void {
    if (this.next) return;
    named(this.project.scenes, scene, "scene", "go");
    this.next = { scene, at, who };
    this.talk.cancel();
  }

  /** Makes a scene from its file and puts it in `parent`. Its scripts start with the next update. */
  add(scene: string, parent: AnyNode = this.root): AnyNode {
    const before = new Set(parent.children);
    try {
      return buildScene(this, scene, parent);
    } catch (error) {
      // Nothing half finished stays behind.
      for (const node of parent.children) if (!before.has(node)) node.remove();
      throw error;
    }
  }

  /** Moves the game on by `dt` seconds: keys that were pressed, timers, the scripts, then animations and areas. */
  update(dt: number): void {
    const { controls } = this;
    this.count++;
    this.inStep = true;
    try {
      const [length] = controls.take("seconds");
      const seconds = controls.replaying ? (length ? (length[2] as number) : this.seconds) : dt;
      if (seconds !== this.seconds) controls.write("seconds", (this.seconds = seconds));
      this.advance(seconds, controls.begin(this.count));
    } finally {
      this.inStep = false;
      controls.end();
    }
    this.afterStep();
  }

  private advance(dt: number, pressed: readonly string[]): void {
    if (this.next) {
      // It is dark for one step before the other room is there, so that whoever shows the game can wait then until it has the pictures.
      if (this.dark === 1) this.change(this.next);
      else this.dark = Math.min(1, this.dark + dt / FADE);
      return;
    }
    this.dark = Math.max(0, this.dark - dt / FADE);
    this.core.begin(this.root.id);
    this.startScripts();
    this.talk.advance(dt);
    for (const action of pressed) {
      if (this.next) break;
      if (this.talk.open) this.talk.press(action);
      else if (!this.stories.open) this.controls.emit("press", action);
    }
    this.timers.advance(dt);
    this.tweens.advance(dt);
    // A script may remove nodes that come later.
    for (const script of [...this.running]) if (!script.node.removed) script.update(dt);
    this.finish(dt);
  }

  /** What the camera sees after the last step, from back to front. It is only worked out when someone asks. */
  get drawing(): { rows: Float64Array; count: number } {
    if (!this.drawn) {
      const { camera, screen: { width, height } } = this, zoom = camera?.zoom ?? 1, { x, y } = camera?.center ?? { x: width / 2, y: height / 2 };
      this.core.draw(this.root.id, x, y, width / zoom, height / zoom);
      this.drawn = true;
    }
    return this.core.drawing;
  }

  /** The sheets that this room can show, or while the room changes, the next one. Whoever draws the game needs their pictures. */
  get sheetsNeeded(): Set<string> {
    const { next, project } = this, found = sheetsIn(project, { scene: next?.scene ?? this.current });
    // Whoever comes along from another room, and what scripts have added.
    if (next?.who?.file) sheetsIn(project, next.who.file, found);
    if (!next) for (const { file } of this.nodes.values()) if (file) sheetsIn(project, file, found);
    return found;
  }

  /** For the sounds: all nodes that are one. */
  get soundNodes(): Sound[] {
    return [...this.nodes.values()].filter((node) => node instanceof Sound);
  }

  /** The first camera in the world. */
  get camera(): Camera | undefined {
    return firstOf(this.root, (node) => node instanceof Camera) as Camera | undefined;
  }

  attach(node: AnyNode, script: AnyScript): void {
    Object.assign(script, { node, world: this });
    node.scripts.push(script);
    this.starting.push(script);
  }

  /** For the nodes: layers as bits. */
  layers(names: readonly string[]): number {
    let bits = 0;
    for (const name of names) {
      const place = this.layerNames.indexOf(name);
      if (place < 0) throw new Error(`there is no layer "${name}". There is ${this.layerNames.map((known) => `"${known}"`).join(", ")}`);
      bits |= 1 << place;
    }
    return bits;
  }

  sheet(name: string, cell: number): number {
    if (!this.sheets.includes(name)) throw new Error(`there is no sheet "${name}". There is ${this.sheets.map((known) => `"${known}"`).join(", ") || "none"}`);
    const { columns = 1, rows = 1 } = this.project.sheets[name]!;
    if (cell >= columns * rows) throw new Error(`sheet "${name}" has ${columns * rows} cells, so there is no cell ${cell}`);
    return this.sheets.indexOf(name);
  }

  animation(set: string, name: string): number {
    const animations = this.animations.get(set);
    if (!animations) throw new Error(`there is no set of animations "${set}"`);
    const animation = animations.get(name);
    if (animation === undefined) throw new Error(`"${set}" has no animation "${name}". It has ${[...animations.keys()].join(", ")}`);
    return animation;
  }

  detachScripts(node: AnyNode): void {
    const started = node.scripts.filter((script) => this.running.includes(script));
    this.running = this.running.filter((script) => !started.includes(script));
    this.starting = this.starting.filter((script) => !node.scripts.includes(script));
    this.tweens.cancel(node);
    for (const script of node.scripts) {
      this.timers.cancel(script);
      this.tweens.cancel(script);
      this.talk.cancel(script);
      this.stories.cancel(script);
    }
    for (const script of started) {
      script.removed();
      script.clear();
    }
  }

  forget(node: AnyNode): void {
    this.nodes.delete(node.id);
    if (!(node instanceof Character || node instanceof Area)) return;
    for (const area of this.nodes.values()) if (area instanceof Area) this.left(area, node);
  }

  /** For an area that is about to be removed: everyone in it leaves. */
  empty(area: Area): void {
    for (const who of [...area.visitors, ...area.areas]) this.left(area, who);
  }

  /** For the nodes: a new one says that it is there. */
  remember(node: AnyNode): void {
    this.nodes.set(node.id, node);
  }

  private afterStep(): void {
    const { count, replay, controls } = this;
    if (count > 0 && count % MARK === 0) this.marks.push([count, this.looks()]);
    if (!controls.replaying) return;
    const mark = replay!.marks.find(([step]) => step === count);
    if (mark && mark[1] !== this.looks() && this.different === undefined) {
      this.different = count;
      this.emit("differs", count);
    }
    for (const [, , change] of controls.take("change")) this.carryOut(change as FromOutside);
    if (count >= replay!.steps) controls.replaying = false;
  }

  private looks(): number {
    const { line, text, choices, chosen } = this.talk.now ?? {};
    const said = line ? JSON.stringify([line, text, choices, chosen]) : "";
    return lookOf(this.current + said, this.drawing, [...this.nodes.values()].filter((node) => node instanceof Character), this.random);
  }

  private carryOut(change: FromOutside): void {
    if (change.do === "set") changeNode(this, this.root.find(change.node), change.values, change.node);
    else if (change.do === "remember") this.memory.set(change.key, plain(change.value));
    else if (change.do === "load") {
      const saved = plain(readSaved(change.saved, this.project));
      // Even in the middle of something: whoever loads a game leaves this one.
      this.next = { scene: saved.room, at: "", who: undefined, saved };
      this.talk.cancel();
    }
    else {
      if (this.next) throw new Error("the room is already changing");
      const who = this.player;
      this.go(change.room, { ...(change.at !== undefined && { at: change.at }), ...(who && { who }) });
    }
    this.controls.write("change", plain(change));
  }

  /** For looking inside: the name that the project has for a script. */
  scriptName(script: AnyScript): string {
    return Object.keys(this.scripts).find((name) => this.scripts[name] === script.constructor) ?? script.constructor.name;
  }

  private change({ scene, at, who, saved }: Change): void {
    const before = new Set(this.nodes.values()), old = this.top;
    this.next = undefined;
    let top: AnyNode;
    const memory = new Map(this.memory);
    if (saved) this.remind(Object.entries(saved.memory));
    try {
      top = buildScene(this, scene, this);
      if (saved) this.put(saved.player, top);
      else if (who) this.arrive(who, top, at);
    } catch (error) {
      if (saved) this.remind(memory);
      // The player stays in the old room, and nothing half finished stays behind.
      for (const node of [...this.nodes.values()]) if (!before.has(node) && !node.parent) node.remove();
      throw error;
    }
    this.top = top;
    old.remove();
    this.current = scene;
    this.startMusic();
    this.startScripts();
    this.finish(0);
    this.emit("room", scene);
  }

  private remind(entries: Iterable<[string, unknown]>): void {
    this.memory.clear();
    for (const [key, value] of entries) this.memory.set(key, value);
  }

  /** Puts the player where a saved game has them. */
  private put({ x, y, facing }: Place, top: AnyNode): void {
    const player = playerIn(top);
    if (!player) throw new Error("a saved game needs a room with a player in it");
    player.worldPosition = { x, y };
    player.script(Walk).facing = facing;
  }

  private arrive(who: Character, top: AnyNode, at: string): void {
    const file = who.file, place = at === "" ? undefined : top.find(at);
    let player = playerIn(top);
    if (!player && file) {
      const { x: _, y: __, ...rest } = file;
      player = buildNode(this, { ...rest, name: who.name }, sortedIn(top) ?? top) as Character;
    }
    if (!player || !place) return;
    player.worldPosition = place.worldPosition;
    for (const script of place.scripts) script.arrive(player);
  }

  /** Someone isn't in an area any more. Says so only if it said before that they were. */
  private left(area: Area, who: Character | Area): void {
    area.fromStart.delete(who);
    if (who instanceof Area) {
      if ((area.areas as Set<Area>).delete(who)) area.emit("areaLeave", who);
    } else if ((area.visitors as Set<Character>).delete(who)) area.emit("leave", who);
  }

  /** A room without music of its own keeps what was playing. */
  private startMusic(): void {
    const node = this.soundNodes.find(({ music, playing }) => music && playing);
    if (node) this.sound.playMusic(node.sound, { volume: node.volume });
  }

  private startScripts(): void {
    const ready = this.starting;
    this.starting = [];
    this.running.push(...ready);
    for (const script of ready) if (!script.node.removed) script.ready();
  }

  private finish(dt: number): void {
    this.core.finish(this.root.id, dt);
    // Who it is about is looked up first. A listener may remove nodes and make new ones, and those can get the same numbers.
    const events = this.core.events.map(({ what, node, other }) => ({ what, node: this.nodes.get(node), other: this.nodes.get(other) }));
    const round = this.round++;
    for (const { what, node } of events) if (what === Happened.end && node instanceof AnimatedSprite && !node.removed) node.emit("end", node.animation);
    for (const { what, node, other } of events) if (what === Happened.leave && node instanceof Area && canVisit(other)) this.left(node, other);
    for (const { what, node, other } of events) {
      // A listener may have removed one of them, or switched the area off. If it is switched on again, it still has to say who is there.
      if (what !== Happened.enter || !(node instanceof Area) || !canVisit(other) || node.removed || other.removed) continue;
      if (!node.active) {
        this.core.takeBack(node.id, other.id);
        continue;
      }
      if (node.since === round || other.since === round) node.fromStart.add(other);
      if (other instanceof Area) {
        (node.areas as Set<Area>).add(other);
        node.emit("areaEnter", other);
      } else {
        (node.visitors as Set<Character>).add(other);
        node.emit("enter", other);
      }
    }
    this.camera?.look(dt, this.player?.worldPosition, this.screen);
    this.drawn = false;
  }

  private readAnimations(set: string, files: Record<string, AnimationFile>): void {
    const numbers = new Map<string, number>();
    for (const [name, file] of Object.entries(object(files, `animations ${set}`) as Record<string, AnimationFile>)) {
      const where = `animations ${set}, ${name}`;
      only(object(file, where), ["sheet", "frames", "framesPerSecond", "repeat", "mirrored"], where);
      const { columns = 1, rows = 1 } = named(this.project.sheets, text(file.sheet, where), "sheet", where);
      const { framesPerSecond = 10, repeat = "loop", mirrored = false } = file;
      if (!(number(framesPerSecond, where) > 0)) throw new FileError(where, "framesPerSecond has to be above 0");
      if (!["loop", "once", "back-and-forth"].includes(repeat)) throw new FileError(where, `repeat can be "loop", "once" or "back-and-forth", not "${repeat}"`);
      const cells = file.frames === undefined ? Array.from({ length: columns * rows }, (_, i) => i) : list(file.frames, where);
      const frames = cells.map((frame) => {
        const own = typeof frame === "object";
        const { cell, seconds } = own ? object(frame, where) : { cell: frame, seconds: 1 / framesPerSecond };
        if (wholeNumber(cell, where, 0) >= columns * rows) throw new FileError(where, `sheet "${file.sheet}" has ${columns * rows} cells, counted from 0, so there is no cell ${String(cell)}`);
        if (!(number(seconds, where) > 0)) throw new FileError(where, "a frame has to take more than 0 seconds");
        return { cell: cell as number, seconds: seconds as number };
      });
      if (frames.length === 0) throw new FileError(where, "it needs at least one frame");
      // Back again, without showing the first and the last frame twice.
      if (repeat === "back-and-forth") frames.push(...frames.slice(1, -1).reverse());
      numbers.set(name, this.core.addAnimation(this.sheets.indexOf(file.sheet), frames, { mirrored: yesNo(mirrored, where), repeat: repeat !== "once" }));
    }
    this.animations.set(set, numbers);
  }
}

function firstOf(node: AnyNode, wanted: (node: AnyNode) => boolean): AnyNode | undefined {
  if (wanted(node)) return node;
  for (const child of node.children) {
    const found = firstOf(child, wanted);
    if (found) return found;
  }
  return undefined;
}

const canVisit = (node: AnyNode | undefined): node is Character | Area => node instanceof Character || node instanceof Area;
const playerIn = (root: AnyNode) => firstOf(root, (node) => node instanceof Character && node.scripts.some((script) => script instanceof Walk && script.player)) as Character | undefined;
const sortedIn = (root: AnyNode) => firstOf(root, (node) => node.sorted);

function checkSheet(file: SheetFile, where: string): void {
  only(object(file, where), ["image", "columns", "rows", "margin", "gap", "feet", "smooth"], where);
  text(file.image, `${where}, image`);
  for (const key of ["columns", "rows"] as const) wholeNumber(file[key] ?? 1, `${where}, ${key}`, 1);
  for (const key of ["margin", "gap"] as const) wholeNumber(file[key] ?? 0, `${where}, ${key}`, 0);
  if (file.smooth !== undefined) yesNo(file.smooth, `${where}, smooth`);
  if (file.feet !== undefined) {
    const [x, y] = list(file.feet, `${where}, feet`);
    number(x, `${where}, feet`);
    number(y, `${where}, feet`);
  }
}
