import { Emitter, KeyMap, Random, Timers, type Device, type Point } from "@lasse-engine/core";
import { Draw, Core, Happened } from "@lasse-engine/wasm";
import { applySettings, buildNode, buildScene, changeNode } from "./build";
import { Control, type Hold, type Owner } from "./control";
import { Grid, type Square } from "./board";
import { Controls, type Keys, type Points, type Taps } from "./controls";
import { checkDialogues, Dialogues } from "./dialogue";
import { Memory, type Keeper } from "./facts";
import { Delay } from "./events/commands";
import { Events, kindsWith } from "./events/events";
import type { About, CommandKind, ConditionKind, Kinds, TriggerKind } from "./events/parts";
import { readText } from "./events/texts";
import { Stage } from "./events/stage";
import { FileError, list, named, number, object, only, text, wholeNumber, yesNo, type AnimationFile, type ProjectFile, type SheetFile, point as pairOf } from "./files";
import { AnimatedSprite, Area, Backdrop, Camera, Character, Node, Sound, type AnyNode, Sprite } from "./nodes";
import { CueTrack, readCues, type Cued, type CueHeard } from "./cues";
import { defaultKeys, usualFor } from "./default-keys";
import { Script, type AnyScript, type Scripts } from "./script";
import { Button, covers, Drawn, outOf, within, type Piece, type Placed } from "./interface";
import { Ground } from "./ground";
import { Particles } from "./particles";
import { Touch, touchFor, type TouchFile } from "./touch";
import { Fullscreen, Preferences, type Chosen } from "./preferences";
import { defaultScripts } from "./default-scripts";
import { lookOf, plain, type Change as FromOutside, type Plain, type Recording } from "./recording";
import { changesBetween, madeFrom, type Made } from "./made";
import { Expected, Notes, stateOf, type OtherValue } from "./notes";
import type { Difference } from "./check-recording";
import { readSaved, type Place, type Saved } from "./saves";
import { Offers, type Offer } from "./offers";
import { Own } from "./own";
import type { Worn } from "@lasse-engine/render/src/looks";
import { hasAmount, readEffects, SpriteEffect, usualAmount } from "./effects";
import { Sounds } from "./sounds";
import { sheetsIn } from "./needs";
import { States } from "./states";
import { Stories } from "./stories";
import { checkTalk, Talk, type Mark } from "./talk";
import { Tweens } from "./tweens";
import type { NodeFile } from "./files";
import type { Menu } from "./menu";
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
  /** Besides `Walk`, `Menu`, `ControlsPage` and `OptionsPage`, which every game has. One of its own with such a name takes its place. */
  scripts?: Scripts;
  /** Values for the scene it begins with: the settings of the scripts on its first node, such as `{ enemy: "bear" }`. */
  settings?: Readonly<Record<string, Plain>>;
  /** What the events of this game can do besides the engine's own commands, by the name that the files use. Each is a class: see `commandWith`. */
  commands?: Readonly<Record<string, CommandKind>>;
  triggers?: Readonly<Record<string, TriggerKind>>;
  conditions?: Readonly<Record<string, ConditionKind>>;
  keys?: Keys;
  /** Where taps and clicks come from, as places on the screen. */
  taps?: Taps;
  /** Where a mouse points, for boards. */
  points?: Points;
  /** The size of the screen, so that a camera knows how much it shows. */
  screen?: { width: number; height: number };
  /** Decides all chance in the game: the same seed, steps and keys give the same game. Without it, every game is different. */
  seed?: string | number;
  /** What the game remembers from the start, such as from a saved game. Plain data. */
  memory?: Readonly<Record<string, Plain>>;
  /** Goes on with this saved game instead of beginning at `start` with `memory`. */
  saved?: Saved;
  /** Keeps what lasts longer than a saved game: `browserKeeper("my-game")`. Without it, that is forgotten with this world. */
  keeper?: Keeper;
  /** What is on a touch screen for the thumbs. Without it, a game in which someone walks has a stick, and buttons for `use` and `cancel`. `false` is nothing. */
  touch?: TouchFile | false;
  /** What the player chose another time: `world.preferences.chosen`. */
  chosen?: unknown;
  /** Whether the game can fill the screen where it is shown. */
  canFillScreen?: boolean;
  /** A name for this playthrough. A saved game has its own; otherwise it is a new one. */
  playthrough?: string;
  /** Names of the builds that this game comes from, such as `{ engine: "4850d0d", game: "1.2" }`. A recording has them, so that it is known later whether it is played again with the same ones. */
  build?: Readonly<Record<string, string>>;
}

/** What a recording can't bring along itself. */
export type ReplayOptions = Pick<WorldOptions, "project" | "scripts" | "commands" | "triggers" | "conditions" | "keys" | "taps" | "points" | "chosen" | "build">;

interface Change { scene: string; at: string; who: Character | undefined; saved?: Saved; kept?: Record<string, Plain> }

/** A game that is running: its nodes, their scripts, and what they need to know. It draws nothing itself. It says `room` when another room is there,
 * `used` when the player does something that a script offers, `step` after each step, `event` when one begins or ends, `report` when a script reports something to whoever shows the scene, and `differs` when a recording that is played again doesn't give the same game any more. */
export class World extends Emitter<{ room: string; used: Offer; step: number; event: { name: string; what: "begins" | "ends" }; report: { name: string; value: unknown }; cue: CueHeard & { node: AnimatedSprite }; differs: number }> {
  private top!: AnyNode;
  private current: string;
  private next: Change | undefined;
  private dark = 0;
  /** How often the areas have looked who is in them. */
  round = 0;
  readonly screen: { width: number; height: number };
  /** What the game remembers from room to room, such as which chests are open. The project's `facts` say how long each of them lasts. */
  readonly memory: Memory;
  /** For the scenes: how things are follows from what the game remembers. */
  readonly states: States;
  /** What the player can do in this room. */
  readonly offers = new Offers(this);
  /** What the game adds to what a program can see and do. */
  readonly own = new Own();
  /** What happens in the rooms, from the files of the project. */
  readonly events: Events;
  /** All commands, triggers and conditions that events can use. `describe(world.kinds)` says what can be written in a file. */
  readonly kinds: Kinds;
  private place!: Stage;
  private run: string;
  private readonly keeper: Keeper | undefined;
  readonly project: ProjectFile;
  readonly scripts: Scripts;
  /** All chance in the game comes from here, so that a game can be repeated. `random.seed` says with which seed. */
  readonly random: Random;
  /** For the scripts: see `Script.after`. */
  readonly timers = new Timers();
  /** For the scripts: see `Script.tween`. */
  readonly tweens = new Tweens();
  /** For boards: who is on which. */
  readonly standsOn = new WeakMap<AnyNode, Grid>();
  /** What there is to hear, and how to play a sound. */
  readonly sound: Sounds;
  /** The conversation that is going on. A script starts one with `Script.talk`. */
  readonly talk: Talk;
  /** What is happening step by step. A script starts it with `Script.story`. */
  readonly stories = new Stories((seconds, call) => this.timers.after(seconds, call), () => this.control.take("story"));
  /** What people say, from the files of the project. */
  readonly dialogues: Dialogues;
  private count = 0;
  private readonly controls: Controls;
  private readonly control: Control;
  private readonly holds = new Map<AnyScript, Set<Hold>>();
  private readonly begun: Pick<Recording, "start" | "seed" | "memory" | "playthrough" | "place" | "settings" | "keys" | "touch" | "preferences" | "volumes" | "fullscreen" | "places" | "actions">;
  private readonly marks: Recording["marks"] = [];
  private seconds = 0;
  private inStep = false;
  private drawn = false;
  private different: Difference | undefined;
  private otherLast: readonly OtherValue[] | undefined;
  private readonly notes = new Notes();
  private readonly expected: { marks: ReadonlyMap<number, number>; notes: Expected } | undefined;
  private readonly build: WorldOptions["build"];
  /** Which keys are held down, and a `press` when one goes down. A press waits for the next step, so it always belongs to one. */
  readonly keys: Keys;
  /** Which keys and buttons do what. A script can change it while the game runs. */
  readonly keyMap: KeyMap;
  /** How the controls on a touch screen look. */
  readonly touch: Touch;
  /** What belongs to the player and not to a saved game: volumes, controls, and what the project lists as its `preferences`. */
  readonly preferences: Preferences;
  /** Whether the game fills the screen, and a way to ask for it. */
  readonly fullscreen: Fullscreen;
  /** What the player used last, to show the right pictures of keys or buttons. */
  get device(): Device { return this.controls.device; }
  /** Whether a script waits for the next key: see `Script.nextKey`. */
  get asksForKey(): boolean { return this.asked !== undefined; }
  private asked: { owner: AnyScript; then(code: string): void } | undefined;
  /** Says `tap` with the place in the room that was tapped or clicked. Not while the room changes, or during a conversation or a story. */
  readonly taps = new Emitter<{ tap: Point }>();
  /** What the scene was started with. */
  private settings: Record<string, Plain>;
  private readonly cameras = new Set<Camera>();
  private readonly grids = new Set<Grid>();
  private readonly particles = new Set<Particles>();
  private readonly grounds = new Set<Ground>();
  /** For the nodes: who stands on the ground. */
  readonly standing = new Set<AnyNode>();
  /** Where the mouse counts as being, and the square that is there. */
  private pointer: Point | undefined;
  /** Where it was in the last step, to know that it moved. */
  private seen: Point | undefined;
  private pointed: { grid: Grid; square: Square } | undefined;
  private readonly placed = new WeakMap<AnyNode, string>();
  /** The names of the sheets. Their place in this list is their number in the core. */
  readonly sheets: readonly string[];
  private readonly layerNames: readonly string[];
  private readonly animations = new Map<string, Map<string, number>>();
  /** Animations with cues, by their numbers in the core. */
  private readonly cues = new Map<number, Cued>();
  /** For the nodes: those whose animation has cues. */
  readonly cued = new Map<AnimatedSprite, CueTrack>();
  /** The frames of each animation as they play, and how many of them the file names. */
  private readonly measures = new Map<number, { frames: { seconds: number }[]; count: number; repeats: boolean }>();
  private readonly nodes = new Map<number, AnyNode>();
  /** For whoever draws the game: the effects of the project, and which of them go together on a picture. The last column of a drawing says which set. */
  readonly effects: ReturnType<typeof readEffects>;
  readonly effectSets: (readonly string[])[] = [[]];
  private readonly sharedSets = new Map<string, number>([["[]", 0]]);
  private readonly worn: (readonly Worn[] | undefined)[] = [];
  /** What pictures have amounts of their own. Each of them has a set for itself, which another one can have later. */
  private readonly amounts = new Map<Sprite, { set: number; own: Map<string, SpriteEffect> }>();
  private readonly freeSets: number[] = [];
  private flowed = 0;
  private menus: { menu: Menu; pauses: boolean }[] = [];
  private running: AnyScript[] = [];
  private starting: AnyScript[] = [];

  private constructor(readonly core: Core, options: WorldOptions, private readonly replay?: Recording) {
    super();
    this.project = options.project;
    this.scripts = { ...defaultScripts, ...options.scripts };
    this.build = options.build;
    this.expected = replay && { marks: new Map(replay.marks), notes: new Expected(replay.notes) };
    this.screen = options.screen ?? { width: 0, height: 0 };
    this.random = new Random(options.seed ?? crypto.randomUUID());
    const saved = options.saved && readSaved(options.saved, this.project), start = saved?.room ?? options.start, place = saved?.player ?? replay?.place;
    this.memory = new Memory(this.project);
    this.states = new States(this, this.memory);
    this.keeper = options.keeper;
    this.run = saved?.playthrough ?? options.playthrough ?? crypto.randomUUID();
    const { memory, keeper, run } = this;
    memory.begin(memory.fitting(keeper?.read("session"), "session"), memory.fitting(keeper?.read("playthrough", run), "playthrough"), saved ? memory.fitting(saved.memory, "save") : plain(options.memory ?? {}));
    this.settings = plain(options.settings ?? {});
    const { settings } = this;
    const { keys = noKeys } = options;
    this.keyMap = keys.codes?.map ?? new KeyMap(replay?.actions ?? usualFor(keys.actions));
    const places = replay ? replay.places : options.touch, { usual } = this.keyMap, isUsual = JSON.stringify(usual) === JSON.stringify(defaultKeys);
    const { scenes } = this.project, walks = (node: NodeFile): boolean => (node.scripts?.Walk !== undefined && node.scripts.Walk.player !== false) || (Array.isArray(node.children) && node.children.some(walks));
    this.touch = new Touch(touchFor(places, this.keyMap.actions, Object.values(scenes).some(walks), (action) => usual[action] ?? []));
    this.preferences = new Preferences(this.project.preferences ?? {}, this.keyMap, this.touch);
    this.preferences.choose(replay ? { volumes: (options.chosen as Chosen | undefined)?.volumes ?? replay.volumes, keys: replay.keys ?? {}, touch: replay.touch ?? {}, own: replay.preferences } : options.chosen);
    this.fullscreen = new Fullscreen(replay ? (replay.fullscreen ?? false) : (options.canFillScreen ?? false));
    const { keys: chosen = {}, touch: fingers, own, volumes } = this.preferences.chosen;
    this.begun = { start, ...(Object.keys(chosen).length > 0 && { keys: chosen }), ...(fingers && { touch: fingers }), ...(own && { preferences: own }), ...(volumes && Object.keys(volumes).length > 0 && { volumes: plain(volumes) }), ...(this.fullscreen.can && { fullscreen: true }), ...(places !== undefined && { places }), ...(!isUsual && { actions: plain(usual) as Record<string, string[]> }), ...(Object.keys(settings).length > 0 && { settings: plain(settings) }), seed: this.random.seed, playthrough: run, memory: plain(Object.fromEntries(memory)) as Recording["memory"], ...(place && { place: plain(place) }) };
    this.controls = new Controls(keys, options.taps, options.points, replay?.entries);
    const { controls } = this;
    controls.begin(0);
    this.control = new Control(controls, () => this.next !== undefined, (action) => {
      this.place.emit("press", action);
      return action === "use" && this.keysOf === "player" && this.offers.use();
    });
    const { control } = this;
    // Scripts only see them while they belong to the player.
    this.keys = { isDown: (action) => control.owner === "player" && controls.isDown(action), on: (_, listener) => control.onPress(listener as (action: string) => void) };
    this.layerNames = list(this.project.layers ?? ["walls", "people"], "layers").map((name) => text(name, "layers"));
    if (this.layerNames.length > 32) throw new FileError("layers", "there can be at most 32");
    this.sheets = Object.keys(object(this.project.sheets, "sheets"));
    for (const name of this.sheets) checkSheet(this.project.sheets[name]!, `sheet ${name}`);
    for (const [set, animations] of Object.entries(this.project.animations ?? {})) this.readAnimations(set, animations);
    this.sound = new Sounds(this);
    this.effects = readEffects(this.project.effects ?? {});
    checkTalk(this.project);
    this.talk = new Talk(this.project.talk ?? {}, (sound) => this.sound.play(sound), () => control.take("talk", (action) => this.talk.press(action)));
    this.kinds = kindsWith(options);
    const about: About = { project: this.project, facts: memory.facts, kinds: this.kinds };
    checkDialogues(this.project, about);
    this.dialogues = new Dialogues(this.project, this.memory, this.random, this.talk, (written, who) => this.readLine(written, who, about), (now) => this.place.emit("dialogue", now));
    this.events = new Events(this, about);
    this.current = start;
    this.top = buildScene(this, start, this);
    applySettings(this, this.top, settings, `settings of ${start}`);
    this.states.begin();
    if (place) this.put(place, this.top);
    this.setStage();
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
  static async replay({ project, scripts, commands, triggers, conditions, keys, taps, points, chosen, build }: ReplayOptions, recording: Recording): Promise<World> {
    // Nothing else: a saved game or what the browser keeps would make it another game, and the recording would be kept over it.
    const given = { project, scripts, commands, triggers, conditions, keys, taps, points, chosen, build }, options = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) as unknown as ReplayOptions;
    const { start, seed, screen, memory, playthrough, settings } = recording;
    return new World(await Core.open(), { ...options, start, seed, screen, memory, ...(settings && { settings }), ...(playthrough !== undefined && { playthrough }) }, plain(recording));
  }

  /** Whether it still follows a recording. */
  get replaying(): boolean { return this.controls.replaying; }
  /** The first step after which the game was noticed to be another one than in the recording. It is checked once a second and at the end. */
  get differs(): number | undefined { return this.different?.step; }
  /** What was different then. `checkRecording` plays a whole recording and says more. */
  get difference(): Difference | undefined { return this.different; }
  /** What the game knows that is different after the last step of the recording. Undefined before that, and when the recording doesn't say it. */
  get otherAtEnd(): readonly OtherValue[] | undefined { return this.otherLast; }
  /** What this game was made from. */
  get made(): Made { return madeFrom(this.project, this.scripts, this.build); }
  static madeFrom({ project, scripts, build }: Pick<WorldOptions, "project" | "scripts" | "build">): Made { return madeFrom(project, { ...defaultScripts, ...scripts }, build); }

  /** Everything since the start, to play it again exactly. Things that were changed from outside without `prepare` are missing in it. */
  get recording(): Recording {
    const { count, marks, controls: { entries } } = this;
    const last = marks.at(-1)?.[0] !== count && !entries.some(([step]) => step > count);
    return plain({ recording: 1, ...this.begun, screen: { width: this.screen.width, height: this.screen.height }, steps: count, entries, marks: last ? [...marks, [count, this.looks()]] : marks, notes: this.notes.upTo(last ? { step: count, state: this.knows() } : undefined), made: this.made });
  }

  /** Who the keys belong to now. Scripts take them with `takeKeys`, `talk` and `story`, and there is always one owner. */
  get keysOf(): Owner { return this.control.owner; }
  /** The name of this playthrough, which all its saved games share. */
  get playthrough(): string { return this.run; }

  /** Whether a room is there. It is false while the room changes. */
  get ready(): boolean { return !this.next; }

  /** Sets something from outside, between two steps, such as a tool or a test does. Scripts change things themselves instead. */
  prepare(change: FromOutside): void {
    if (this.inStep) throw new Error("prepare is for tools and tests. A script can change the game directly");
    if (this.replaying) throw new Error("this game follows a recording, so nothing can be changed yet");
    this.carryOut(change);
  }

  /** Whether the game can be saved now. It can't while the room changes, or in the middle of a conversation, a story or a fight, because those can't go on from the middle. */
  get canSave(): boolean { return this.control.isCalm && this.player !== undefined; }

  /**
   * The room, where the player stands, and everything in `memory`. The rest of the room begins anew, so whatever should stay has to be in `memory`.
   * `World.open` with `saved`, or `prepare({ do: "load", saved })`, goes on from there.
   */
  save(): Saved {
    const { player } = this;
    if (!this.canSave || !player) throw new Error("the game can't be saved now. world.canSave says when it can");
    return plain({ saved: 1, room: this.current, player: { ...player.worldPosition, facing: player.script(Walk).facing }, memory: this.memory.part("save") as Saved["memory"], playthrough: this.run });
  }

  /** Where the events of this room happen. */
  get stage(): Stage { return this.place; }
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
      const made = buildScene(this, scene, parent);
      this.states.begin();
      return made;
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
    this.flowed += dt;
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
    const { asked, controls: { caught } } = this;
    if (caught !== undefined && asked) {
      this.askForKey();
      asked.then(caught);
    }
    this.control.press(pressed);
    this.tap();
    this.point();
    // Under a menu everything stands still, apart from what is in an open menu.
    const open = this.menus.map(({ menu }) => menu.node), still = this.menus.some(({ pauses }) => pauses);
    if (!still) {
      this.timers.advance(dt);
      this.tweens.advance(dt);
    } else {
      const isOpen = (owner: unknown) => owner instanceof Script && open.some((node) => isIn(owner.node, node));
      this.timers.hurry(dt, isOpen);
      this.tweens.advance(dt, isOpen);
    }
    // A script may remove nodes that come later.
    for (const script of [...this.running]) if (!script.node.removed && (!still || open.some((node) => isIn(script.node, node)))) script.update(dt);
    for (const one of [...this.particles]) if (!one.removed && (!still || open.some((node) => isIn(one, node)))) one.advance(dt);
    // During a story or a fight this waits, so that nobody is pulled out of it.
    if (this.memory.changed && this.keysOf === "player") {
      this.memory.changed = false;
      this.states.update();
      this.place.emit("changed", undefined);
    }
    this.finish(still ? 0 : dt, still ? open : []);
  }

  /** Text, bars and buttons as they are drawn now, from back to front. */
  get interface(): Placed[] {
    const { rows, count } = this.drawing, found: Placed[] = [];
    for (let at = 0; at < count * Draw.size; at += Draw.size) {
      if (rows[at + Draw.sheet]! >= 0) continue;
      const node = this.nodes.get(rows[at + Draw.cell]!);
      if (node instanceof Drawn) found.push({ node, x: rows[at + Draw.x]!, y: rows[at + Draw.y]!, scale: rows[at + Draw.scaleY]!, turn: rows[at + Draw.turn]! });
    }
    return found;
  }

  /** What to draw for a row that isn't a picture. */
  piecesOf(node: number): readonly Piece[] {
    const found = this.nodes.get(node);
    return found instanceof Drawn ? found.pieces : [];
  }

  /** The topmost button at a place on the screen, also one that can't be tapped now. */
  buttonAt(at: Point): Button | undefined {
    const place = this.fromScreen(at);
    return this.interface.filter((one) => covers(one, place)).at(-1)?.node as Button | undefined;
  }

  private fromScreen(at: Point): Point {
    const { x, y, zoom } = this.view, { width, height } = this.screen;
    return { x: x + (at.x - width / 2) / zoom, y: y + (at.y - height / 2) / zoom };
  }

  /** A tap goes to the button that is there, or else to the scripts, also to one that has taken the keys, such as a fight. */
  private tap(): void {
    for (const at of this.controls.tapped) {
      if (["loading", "talk", "story"].includes(this.keysOf)) return;
      const button = this.buttonAt(at), { menu } = this;
      if (menu) {
        const its = button && this.hears(button) ? this.menuOf(button) : undefined;
        if (!its) continue;
        // It is in a menu under this one, which makes room for it.
        for (let top = this.menu; top && top !== its; top = this.menu) top.close();
        if (its.active) its.pressed(button!, this.placeOn(button!, at));
      } else if (button) {
        if (button.enabled) button.press(this.placeOn(button, at));
      } else {
        const on = this.squareOn(at);
        if (on) on.grid.tapped(on.square);
        else this.taps.emit("tap", this.fromScreen(at));
      }
    }
  }

  /** Whether a click there is for a button, a menu or a square that can be chosen, and not for what the left mouse button does as a key. Beside an open menu it is for nothing. */
  isTap(at: Point): boolean {
    if (["loading", "talk", "story"].includes(this.keysOf)) return false;
    if (this.menu || this.buttonAt(at)) return true;
    const on = this.squareAt(at);
    return on !== undefined && on.grid.canChoose(on.square);
  }

  /** How far to the right of its middle a button was tapped. */
  private placeOn(button: Button, at: Point): number | undefined {
    const placed = this.interface.find(({ node }) => node.id === button.id);
    return placed && within(placed, this.fromScreen(at)).x;
  }

  /** The square of the topmost board at a place on the screen. */
  private squareOn(at: Point): { grid: Grid; square: Square } | undefined {
    if (this.grids.size === 0) return undefined;
    const place = this.fromScreen(at);
    return this.interface.flatMap((one) => {
      const grid: AnyNode = one.node, square = grid instanceof Grid ? grid.squareAt(within(one, place)) : undefined;
      return grid instanceof Grid && square ? [{ grid, square }] : [];
    }).at(-1);
  }
  /** Whether boards hear the mouse and taps now. */
  private get boardsHear(): boolean { return !["loading", "talk", "story"].includes(this.keysOf) && !this.menu; }

  /** The square at a place on the screen that could be tapped there now. */
  squareAt(at: Point): { grid: Grid; square: Square } | undefined { return this.boardsHear && !this.buttonAt(at) ? this.squareOn(at) : undefined; }

  /** Where a square is on the screen, if it could be tapped there now. */
  spotOn(grid: Grid, square: Square): Point | undefined {
    const placed = this.interface.find(({ node }) => node.id === grid.id), { view: { x, y, zoom }, screen: { width, height } } = this;
    if (!placed) return undefined;
    const place = outOf(placed, grid.placeOf(square)), at = { x: (place.x - x) * zoom + width / 2, y: (place.y - y) * zoom + height / 2 };
    return at.x >= 0 && at.y >= 0 && at.x <= width && at.y <= height && this.squareAt(at)?.grid === grid ? at : undefined;
  }
  /** All boards that can be seen now. */
  get boards(): Grid[] { return this.grids.size === 0 ? [] : this.interface.flatMap(({ node }: { node: AnyNode }) => (node instanceof Grid ? [node] : [])); }

  /** Tells boards of the square under the mouse, and chooses the line of a menu that it moves to. A recording only has the moves that change something. */
  private point(): void {
    const { controls } = this, under = (at: Point | undefined) => at && this.squareAt(at), over = (at: Point | undefined) => at && this.lineAt(at), same = (a: typeof this.pointed, b: typeof this.pointed) => a?.grid === b?.grid && a?.square.join() === b?.square.join();
    let moved = false;
    if (controls.replaying) {
      for (const [step, , at] of controls.take("point")) {
        moved = true;
        const [x, y] = at as [number?, number?];
        this.pointer = x === undefined ? undefined : { x, y: y! };
        controls.entries.push([step, "point", at as []]);
      }
    } else {
      const has = controls.pointer !== this.seen;
      this.seen = controls.pointer;
      if ((has && over(controls.pointer)) || (this.grids.size > 0 && !same(under(controls.pointer), under(this.pointer)))) {
        moved = true;
        this.pointer = controls.pointer;
        controls.write("point", this.pointer ? [this.pointer.x, this.pointer.y] : []);
      }
    }
    // Only when the mouse moves. Otherwise a list that scrolls under it would jump back.
    const line = moved ? over(this.pointer) : undefined;
    if (line) this.menu?.choose(line);
    const before = this.pointed, now = this.grids.size > 0 ? under(this.pointer) : undefined;
    if (same(before, now)) return;
    this.pointed = now;
    if (before && before.grid !== now?.grid && !before.grid.removed) before.grid.pointAt(undefined);
    now?.grid.pointAt(now.square);
  }

  /** The button of the open menu at a place on the screen, if it isn't chosen and could be. */
  private lineAt(at: Point): Button | undefined {
    const { menu } = this, button = menu && this.buttonAt(at);
    return button && button !== menu.chosen && button.parent === menu.node && (button.enabled || !menu.skips) ? button : undefined;
  }

  /** The menu that has the keys now. */
  get menu(): Menu | undefined { return this.menus.filter(({ menu }) => menu.active).at(-1)?.menu; }
  /** Whether a tap on a button would be for it now: not during a conversation, and under a menu only for the buttons of that menu, and of those under it that it `passes` taps to. */
  hears(button: Button): boolean {
    if (["loading", "talk", "story"].includes(this.keysOf)) return false;
    return this.menu ? this.menuOf(button) !== undefined : true;
  }
  /** The open menu that a button is in, if taps get there. */
  private menuOf(button: Button): Menu | undefined {
    const { menu } = this;
    for (let i = this.menus.findIndex((one) => one.menu === menu); i >= 0; i--) {
      const one = this.menus[i]!.menu;
      if (button.parent === one.node) return one;
      if (!one.passes) return undefined;
    }
    return undefined;
  }
  /** For a menu that opens. Gives a function for when it closes. */
  openMenu(menu: Menu, pauses: boolean): () => void {
    const before = this.menus.length, one = { menu, pauses };
    this.menus.push(one);
    return () => {
      // Those that were opened from it can't stay without it.
      const later = this.menus.slice(before);
      this.menus = this.menus.filter((other) => other !== one);
      for (const { menu: other } of later.reverse()) if (other !== menu) other.close();
    };
  }

  /** Makes one node from what a scene file says about it, and puts it in `parent`. */
  make(file: NodeFile, parent: AnyNode): AnyNode { return buildNode(this, file, parent); }

  /** What is in the middle of the screen, and how much larger it is. Without a camera that is the point 0, 0. */
  get view(): { x: number; y: number; zoom: number } {
    const { camera } = this;
    return camera ? { ...camera.center, zoom: camera.zoom } : { x: 0, y: 0, zoom: 1 };
  }

  /** What the camera sees after the last step, from back to front. It is only worked out when someone asks. */
  get drawing(): { rows: Float64Array; count: number } {
    if (!this.drawn) {
      const { screen: { width, height }, view: { x, y, zoom } } = this;
      this.core.draw(this.root.id, x, y, width / zoom, height / zoom);
      this.drawn = true;
    }
    return this.core.drawing;
  }

  /** For the nodes: a picture has these effects from now on. Those that it had before keep their amounts. */
  wear(sprite: Sprite, names: readonly string[]): void {
    const kinds = names.map((name) => named(this.effects, name, "effect", "effects").kind);
    for (const kind of new Set(kinds.filter((one) => one !== "sway"))) if (kinds.filter((one) => one === kind).length > 1) throw new Error(`a picture can have only one effect of the kind "${kind}", not ${names.filter((_, i) => kinds[i] === kind).map((name) => `"${name}"`).join(" and ")}`);
    if (sprite.removed) return;
    const before = this.amounts.get(sprite);
    if (before) {
      for (const [name, one] of before.own) if (!names.includes(name)) {
        this.tweens.cancel(one);
        before.own.delete(name);
      }
      if (before.own.size > 0) {
        this.effectSets[before.set] = [...names];
        this.worn[before.set] = undefined;
        return;
      }
      this.loseAmounts(sprite);
    }
    const key = JSON.stringify(names), set = this.sharedSets.get(key) ?? this.effectSets.push([...names]) - 1;
    this.sharedSets.set(key, set);
    sprite.wears(set);
  }
  /** For the nodes: see `Sprite.effect`. */
  effectOf(sprite: Sprite, name: string): SpriteEffect {
    if (sprite.removed) throw new Error(`"${sprite.name}" was removed`);
    const effect = named(this.effects, name, "effect", "effects"), { effects } = sprite;
    if (!effects.includes(name)) throw new Error(`"${sprite.name}" doesn't have the effect "${name}". It has ${effects.map((one) => `"${one}"`).join(", ") || "none"}`);
    if (!hasAmount(effect)) throw new Error(`"${name}" is of the kind "${effect.kind}", which has no amount`);
    let mine = this.amounts.get(sprite);
    if (!mine) {
      const set = this.freeSets.pop() ?? this.effectSets.length;
      this.effectSets[set] = [...effects];
      this.worn[set] = undefined;
      this.amounts.set(sprite, (mine = { set, own: new Map() }));
      sprite.wears(set);
    }
    const { own, set } = mine;
    let one = own.get(name);
    if (!one) own.set(name, (one = new SpriteEffect(name, usualAmount(effect), () => { if (this.amounts.get(sprite)?.own.get(name) === one) this.worn[set] = undefined; })));
    return one;
  }
  /** For tools: what a picture has, in words. */
  wornBy(sprite: Sprite): string { return sprite.effects.map((name) => (hasAmount(this.effects[name]!) ? `${name} ${Math.round((this.amounts.get(sprite)?.own.get(name)?.amount ?? usualAmount(this.effects[name]!)) * 100) / 100}` : name)).join(", "); }
  private loseAmounts(sprite: Sprite): void {
    const mine = this.amounts.get(sprite);
    if (!mine) return;
    for (const one of mine.own.values()) this.tweens.cancel(one);
    this.amounts.delete(sprite);
    this.freeSets.push(mine.set);
  }
  /** For whoever draws the game: the effects of a set, and how much of each. The same list, until something about it changes. */
  wornIn(set: number): readonly Worn[] {
    const mine = () => [...this.amounts.values()].find((one) => one.set === set)?.own;
    return (this.worn[set] ??= ((own) => this.effectSets[set]!.map((name) => ({ effect: this.effects[name]!, amount: own?.get(name)?.amount ?? usualAmount(this.effects[name]!) })))(mine()));
  }
  /** For whoever draws the game: how long effects have been going on, also without the time under a menu. */
  get moment(): { game: number; always: number } { return { game: this.time, always: this.flowed }; }

  /** The sheets that this room can show, or while the room changes, the next one. Whoever draws the game needs their pictures. */
  get sheetsNeeded(): Set<string> {
    const { next, project } = this, found = sheetsIn(project, { scene: next?.scene ?? this.current });
    for (const scene of this.events.addedIn(next?.scene ?? this.current)) sheetsIn(project, { scene }, found);
    // Whoever comes along from another room, and what scripts have added.
    if (next?.who?.file) sheetsIn(project, next.who.file, found);
    if (!next) for (const { file } of this.nodes.values()) if (file) sheetsIn(project, file, found);
    return found;
  }

  /** For the sounds: all nodes that are one. */
  get soundNodes(): Sound[] {
    return [...this.nodes.values()].filter((node) => node instanceof Sound);
  }

  /** The camera that moves the picture: the one that is in the fewest scenes inside each other, so a room's own camera comes before one of a scene that is placed in it. */
  get camera(): Camera | undefined {
    let best: Camera | undefined, least = Infinity;
    for (const camera of this.cameras) {
      let node: AnyNode = camera, depth = this.placed.has(node) ? 1 : 0;
      while (node.parent) {
        node = node.parent;
        if (this.placed.has(node)) depth++;
      }
      // While the room changes, the cameras of both are there.
      if (node === this.top && depth < least) [best, least] = [camera, depth];
    }
    return best;
  }

  /** For building scenes: this node is a whole scene that was placed in another one. */
  markPlaced(node: AnyNode, scene: string): void { this.placed.set(node, scene); }
  /** Which scene a node is, if it was placed here as one. */
  sceneOf(node: AnyNode): string | undefined { return this.placed.get(node); }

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
      this.offers.forget(script);
      this.own.forget(script);
      if (this.asked?.owner === script) this.askForKey();
      for (const hold of this.holds.get(script) ?? []) hold.release();
      this.holds.delete(script);
    }
    for (const script of started) {
      script.removed();
      script.clear();
    }
  }

  /** For the scripts: see `Script.takeKeys`. */
  takeKeys(owner: AnyScript, name: string, press?: (action: string) => void): Hold {
    if (owner.node.removed) throw new Error(`"${owner.node.name}" was removed, so it can't take the keys`);
    const hold = this.control.hold(name, press), all = this.holds.get(owner) ?? new Set();
    this.holds.set(owner, all.add(hold));
    return hold;
  }

  /** For the scripts: see `Script.nextKey`. Without anything, nobody waits any more. */
  askForKey(owner?: AnyScript, then: (code: string) => void = () => {}): () => void {
    if (owner?.node.removed) throw new Error(`"${owner.node.name}" was removed, so it can't wait for a key`);
    const asked = (this.asked = owner && { owner, then });
    this.controls.asking = asked !== undefined;
    return () => { if (asked && this.asked === asked) this.askForKey(); };
  }

  forget(node: AnyNode): void {
    this.nodes.delete(node.id);
    if (node instanceof AnimatedSprite) this.cued.delete(node);
    if (node instanceof Sprite) this.loseAmounts(node);
    if (node instanceof Camera) this.cameras.delete(node);
    if (node instanceof Grid) this.grids.delete(node);
    if (node instanceof Particles) this.particles.delete(node);
    this.standing.delete(node);
    // Without it, everything has its own size again.
    if (node instanceof Ground && this.grounds.delete(node)) for (const one of this.standing) one.stands(1, 0);
    for (const grid of this.grids) grid.lost(node);
    this.states.forget(node);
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
    if (node instanceof Camera) this.cameras.add(node);
    if (node instanceof Grid) this.grids.add(node);
    if (node instanceof Particles) this.particles.add(node);
    if (node instanceof Ground) this.grounds.add(node);
    if (node instanceof Character) this.standing.add(node);
  }

  private afterStep(): void {
    this.emit("step", this.count);
    const { count, replay, controls } = this;
    this.memory.keep(this.keeper, this.run);
    if (count > 0 && count % MARK === 0) {
      this.marks.push([count, this.looks()]);
      this.notes.add(count, this.knows());
    }
    if (!controls.replaying) return;
    this.compare(count);
    for (const [, , change] of controls.take("change")) this.carryOut(change as FromOutside);
    if (count >= replay!.steps) controls.replaying = false;
  }

  /** Whether the game is still the one of the recording. */
  private compare(step: number): void {
    const { replay, expected } = this, mark = expected!.marks.get(step), looks = mark !== undefined && mark !== this.looks();
    const other = expected!.notes.compare(step, () => this.knows());
    if (step === replay!.steps) this.otherLast = other;
    if (this.different || (!looks && !other?.length)) return;
    // A setting that a changed script has now, or hasn't any more, is no other game yet.
    const changed = new Set(replay!.made ? changesBetween(replay!.made, this.made) : []);
    const values = (other ?? []).filter((one) => ("expected" in one && "came" in one) || !changed.has(`scripts/${/, (\w+)\.\w+$/.exec(one.what)?.[1]}`));
    if (!looks && values.length === 0) return;
    this.different = { step, looks, values };
    this.emit("differs", step);
  }

  /** What a recording notes about the inside of the game. */
  private knows() { return stateOf(this, this.nodes.values()); }

  private looks(): number {
    const { line, text, choices, chosen } = this.talk.now ?? {};
    const said = (line ? JSON.stringify([line, text, choices, chosen]) : "") + this.interface.map(({ node }) => node.says).join("");
    return lookOf(this.current + said, this.drawing, [...this.nodes.values()].filter((node) => node instanceof Character), this.random);
  }

  private carryOut(change: FromOutside): void {
    if (change.do === "set") changeNode(this, change.node === "" ? this.root : this.root.find(change.node), change.values, change.node || this.root.name);
    else if (change.do === "remember") this.memory.set(change.key, plain(change.value));
    else if (change.do === "prefer") this.preferences.set(change.name, change.value);
    else if (change.do === "fullscreen") this.fullscreen.tell(change.is);
    else if (change.do === "settings") {
      // They also count when this scene begins anew.
      if (this.current === this.begun.start) applySettings(this, this.top, change.values, `settings of ${this.current}`);
      this.settings = { ...this.settings, ...plain(change.values) };
    }
    else if (change.do === "load") {
      const saved = plain(readSaved(change.saved, this.project));
      // Even in the middle of something: whoever loads a game leaves this one.
      const other = saved.playthrough !== undefined && saved.playthrough !== this.run;
      // It goes into the recording, which can't look it up again later.
      const kept = other ? (change.kept ?? this.memory.fitting(this.keeper?.read("playthrough", saved.playthrough!), "playthrough")) : undefined;
      if (kept) change = { ...change, kept };
      this.next = { scene: saved.room, at: "", who: undefined, saved, ...(kept && { kept }) };
      this.talk.cancel();
    }
    else {
      if (this.next) throw new Error("the room is already changing");
      const who = this.player;
      this.go(change.room, { ...(change.at !== undefined && { at: change.at }), ...(who && { who }) });
    }
    this.drawn = false;
    this.controls.write("change", plain(change));
  }

  /** For looking inside: the name that the project has for a script. */
  scriptName(script: AnyScript): string {
    return Object.keys(this.scripts).find((name) => this.scripts[name] === script.constructor) ?? script.constructor.name;
  }

  private change({ scene, at, who, saved, kept }: Change): void {
    const before = new Set(this.nodes.values()), old = this.top;
    this.next = undefined;
    let top: AnyNode;
    const { memory, run } = this, known = Object.fromEntries(memory);
    try {
      if (saved) {
        memory.begin(memory.part("session"), kept ?? memory.part("playthrough"), memory.fitting(saved.memory, "save"));
        this.run = saved.playthrough ?? run;
      }
      top = buildScene(this, scene, this);
      if (scene === this.begun.start) applySettings(this, top, this.settings, `settings of ${scene}`);
      this.states.begin();
      if (saved) this.put(saved.player, top);
      else if (who) this.arrive(who, top, at);
      this.states.begin();
    } catch (error) {
      memory.begin(known);
      this.run = run;
      // The player stays in the old room, and nothing half finished stays behind.
      for (const node of [...this.nodes.values()]) if (!before.has(node) && !node.parent) node.remove();
      throw error;
    }
    this.top = top;
    old.remove();
    this.tweens.forget();
    this.touch.begin();
    this.current = scene;
    this.setStage();
    this.startMusic();
    this.startScripts();
    this.finish(0);
    this.emit("room", scene);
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

  /** The commands in a text run on the stage, next to the conversation. Only a delay holds the letters up. */
  private readLine(written: string, who: string | undefined, about: About): { text: string; marks: Mark[] } {
    const { text, commands } = readText(written, "a line", about, this.memory);
    return { text, marks: commands.map(({ at, command }) => (command instanceof Delay ? { at, pause: command.seconds } : { at, run: (owner) => {
      const { stage } = this, named = who === undefined ? undefined : firstOf(this.top, ({ name }) => name === who);
      // Whoever is called that in the room, or else whoever's script started it.
      stage.speaker = named ?? (owner instanceof Script && owner !== stage ? owner.node : undefined);
      stage.aside(command);
    } })) };
  }

  /** The events of this room can happen from now on. The stage is the last of all scripts to begin, so an event that starts at once finds everyone ready. */
  private setStage(): void {
    this.place = new Stage();
    this.attach(this.top, this.place);
  }

  private startScripts(): void {
    const ready = this.starting;
    this.starting = [];
    this.running.push(...ready);
    for (const script of ready) if (!script.node.removed) script.ready();
  }

  /** `going` are nodes in which animations go on, also when nothing else does. */
  /** The ground of this room, if it has depth. */
  get ground(): Ground | undefined { return [...this.grounds][0]; }
  /** How fast someone walks where they stand, where 1 is their own speed. */
  paceOf(node: AnyNode): number { return this.standing.has(node) ? this.ground?.at(node.worldPosition).pace ?? 1 : 1; }
  /** Everyone who stands on the ground looks as large as that says. What is in them comes along. */
  private settle(): void {
    const { ground, standing } = this;
    if (!ground) return;
    for (const node of standing) {
      let above = node.parent;
      while (above && !standing.has(above)) above = above.parent;
      if (above) continue;
      const at = node.worldPosition;
      node.stands(ground.at(at).size, ground.leanAt(at));
    }
  }

  private finish(dt: number, going: readonly AnyNode[] = []): void {
    this.settle();
    const playing = [...this.cued].filter(([sprite]) => sprite.playing);
    this.core.finish(this.root.id, dt);
    if (going.length > 0) for (const node of this.nodes.values()) if (node instanceof AnimatedSprite && going.some((menu) => isIn(node, menu))) this.core.animateOne(node.id, this.seconds);
    // Who it is about is looked up first. A listener may remove nodes and make new ones, and those can get the same numbers.
    const events = this.core.events.map(({ what, node, other }) => ({ what, node: this.nodes.get(node), other: this.nodes.get(other) })).map((event) => ({ ...event, ended: event.node instanceof AnimatedSprite ? event.node.animation : "" }));
    const round = this.round++;
    for (const [sprite, track] of playing) this.cue(sprite, track, going.some((menu) => isIn(sprite, menu)) ? this.seconds : dt);
    // Not when a cue has started another one meanwhile.
    for (const { what, node, ended } of events) if (what === Happened.end && node instanceof AnimatedSprite && !node.removed && node.animation === ended && !node.playing) node.emit("end", ended);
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

  private readCues(animation: number, given: unknown, where: string): void {
    const { frames, count, repeats } = this.measures.get(animation)!, cues = readCues(given, frames, count, this.project, where);
    if (cues.length > 0) this.cues.set(animation, { cues, length: this.lengthOf(animation), repeats });
    else this.cues.delete(animation);
  }
  private lengthOf(animation: number): number { return this.measures.get(animation)!.frames.reduce((sum, { seconds }) => sum + seconds, 0); }

  /** For tools: other cues for an animation, also while it plays. Those that lie ahead still come in this round. It changes nothing in the project's files. */
  setCues(set: string, name: string, cues: NonNullable<AnimationFile["cues"]>): void {
    this.readCues(this.animation(set, name), cues, `animations ${set}, ${name}`);
    for (const node of this.nodes.values()) {
      if (!(node instanceof AnimatedSprite) || node.animations !== set || node.animation !== name) continue;
      this.startCues(node, set, name);
      this.cued.get(node)?.jump(node.seconds, node.speed);
    }
  }

  /** For the nodes: an animation begins. */
  startCues(sprite: AnimatedSprite, set: string, name: string): void {
    const of = this.cues.get(this.animation(set, name));
    if (of) this.cued.set(sprite, new CueTrack(name, of));
    else this.cued.delete(sprite);
  }

  /** What the animation of one has come to in this step. */
  private cue(sprite: AnimatedSprite, track: CueTrack, dt: number): void {
    if (sprite.removed) return;
    for (const { cue: { name, frame, sound, volume }, wait } of track.advance(dt, sprite.speed, sprite.seconds)) {
      // A listener may have removed it or started another animation. Then the rest doesn't come.
      if (sprite.removed || this.cued.get(sprite) !== track) return;
      if (sound !== undefined) this.sound.play(sound, { volume, wait, ...(!inBackdrop(sprite) && { from: sprite }) });
      if (name === undefined) continue;
      const heard = { name, frame, animation: track.animation };
      this.emit("cue", { ...heard, node: sprite });
      sprite.emit("cue", heard);
    }
  }

  private readAnimations(set: string, files: Record<string, AnimationFile>): void {
    const numbers = new Map<string, number>();
    for (const [name, file] of Object.entries(object(files, `animations ${set}`) as Record<string, AnimationFile>)) {
      const where = `animations ${set}, ${name}`;
      only(object(file, where), ["sheet", "frames", "framesPerSecond", "repeat", "mirrored", "cues"], where);
      const { columns = 1, rows = 1 } = named(this.project.sheets, text(file.sheet, where), "sheet", where);
      const { framesPerSecond = 10, repeat = "loop", mirrored = false } = file;
      if (!(number(framesPerSecond, where) > 0)) throw new FileError(where, "framesPerSecond has to be above 0");
      if (!["loop", "once", "back-and-forth"].includes(repeat)) throw new FileError(where, `repeat can be "loop", "once" or "back-and-forth", not "${repeat}"`);
      const cells = file.frames === undefined ? Array.from({ length: columns * rows }, (_, i) => i) : list(file.frames, where);
      const frames = cells.map((frame) => {
        const own = typeof frame === "object";
        if (own) only(object(frame, where), ["cell", "seconds", "offset"], `${where}, a frame`);
        const { cell, seconds = 1 / framesPerSecond, offset } = own ? object(frame, where) : { cell: frame };
        if (offset !== undefined) pairOf(offset, `${where}, offset`);
        if (wholeNumber(cell, where, 0) >= columns * rows) throw new FileError(where, `sheet "${file.sheet}" has ${columns * rows} cells, counted from 0, so there is no cell ${String(cell)}`);
        if (!(number(seconds, where) > 0)) throw new FileError(where, "a frame has to take more than 0 seconds");
        return { cell: cell as number, seconds: seconds as number, ...(offset !== undefined && { offset: offset as [number, number] }) };
      });
      if (frames.length === 0) throw new FileError(where, "it needs at least one frame");
      const count = frames.length;
      // Back again, without showing the first and the last frame twice.
      if (repeat === "back-and-forth") frames.push(...frames.slice(1, -1).reverse());
      const made = this.core.addAnimation(this.sheets.indexOf(file.sheet), frames, { mirrored: yesNo(mirrored, where), repeat: repeat !== "once" });
      numbers.set(name, made);
      this.measures.set(made, { frames, count, repeats: repeat !== "once" });
      if (file.cues !== undefined) this.readCues(made, file.cues, where);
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
/** What is in a backdrop isn't where it is drawn, so its sounds are heard from everywhere. */
function inBackdrop(node: AnyNode): boolean {
  for (let at: AnyNode | null | undefined = node; at; at = at.parent) if (at instanceof Backdrop) return true;
  return false;
}
/** Whether a node is another one, or somewhere in it. */
function isIn(node: AnyNode, outer: AnyNode): boolean {
  for (let at: AnyNode | null | undefined = node; at; at = at.parent) if (at === outer) return true;
  return false;
}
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
