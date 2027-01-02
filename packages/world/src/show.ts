import { AssetLibrary, urlOf, type AssetManifest } from "@lasse-engine/assets";
import { AudioPlayer } from "@lasse-engine/audio";
import { Emitter, GameLoop, gamepads, KeyInput, KeyMap, PointerInput, type KeyBindings, type Point } from "@lasse-engine/core";
import { createRenderer, type Renderer, type FramePicture, type RendererOptions } from "@lasse-engine/render";
import { ButtonKeys } from "./button-keys";
import { defaultKeys } from "./default-keys";
import { Hands } from "./hands";
import { framesIn } from "./needs";
import type { CellOf } from "./inspect";
import { catchUp } from "./catch-up";
import { checkRecording, type Checked } from "./check-recording";
import type { Recording } from "./recording";
import { browserPreferences } from "./preferences";
import { soundGroups } from "./sounds";
import { fillSideways } from "./sideways";
import { named } from "./files";
import { TouchPads } from "./touch-pads";
import { TalkBox } from "./talk-box";
import { World, type WorldOptions } from "./world";

export interface GameView {
  readonly world: World;
  /** The clock: pause, single steps, and slower or faster. */
  readonly loop: GameLoop;
  /** For mute and pausing. The player's volumes are in `world.preferences`. */
  readonly audio: AudioPlayer;
  /** Who has the controls, and how a program presses keys. */
  readonly hands: Hands;
  readonly canvas: HTMLCanvasElement;
  /** Whether the pictures of this room are there. While the room changes, the game waits for them in the dark. */
  readonly loaded: boolean;
  /** For tools: how large one cell of a sheet is, once its picture is there. */
  readonly cellOf: CellOf;
  /** What is on the screen now, as the address of a PNG. */
  picture(): string;
  /** Plays a recording with this game as it is now, without showing it: is it still the same, and what isn't? `world.recording` has the one of this game so far. */
  check(recording: Recording): Promise<Checked>;
  destroy(): void;
}

export interface GameOptions extends Omit<WorldOptions, "keys" | "taps" | "points" | "screen" | "canFillScreen"> {
  images: AssetManifest["images"];
  sounds?: AssetManifest["sounds"];
  /** Fonts by name, each with where to download it. A project uses them for its text. */
  fonts?: Record<string, { url: string; /** Forms of letters that the font has, such as `"lnum"` for numbers that are all equally high. */ features?: string }>;
  /** The game's own effects in GLSL, by the names that effects of the kind `own` have as `code` (docs/engine/LOOKS.md). */
  codes?: Record<string, string>;
  screen: RendererOptions;
  /** What the picture is and how to play, for people who can't see it. */
  label: string;
  keys?: KeyBindings<string>;
  /** Keeps what the player chose in this browser, under this name: volumes, keys, touch controls, and the game's own preferences. Without it, all of it lasts until the page is closed. */
  keep?: string;
  /** Whether a right-click on the game opens the browser's own menu. Without this it does, unless `keys` uses `MouseRight`. */
  browserMenu?: boolean;
  /** Goes on while the game can't be seen. Default false. */
  background?: boolean;
  /** Time went by that the game didn't play, in seconds. */
  onLost?(seconds: number): void;
  /** Something went wrong in a step or while drawing. The game stands still then. Without this, the error goes to the console and the next step is tried. */
  onError?(error: unknown): void;
  /** Shows this recording first. When it is over, the player goes on from there. */
  replay?: Recording;
  /** Doesn't show the recording, but plays it as fast as it can before the first picture, so that the player goes on where it ends. An error in it, or more than 8 seconds, is thrown. */
  ahead?: boolean;
}

/** Opens a game on a page and starts it. The keys work while the page has the focus. */
export async function showGame(host: HTMLElement, { images, sounds = {}, fonts = {}, codes = {}, screen, label, keys: bindings = defaultKeys, keep, chosen, browserMenu, background = false, onLost, onError, replay, ahead = false, ...options }: GameOptions): Promise<GameView> {
  // Pixel art is kept at its own size, so that its pixels can be enlarged without blurring them.
  const sharp = new Set(Object.values(options.project.sheets).filter(({ smooth }) => !(smooth ?? !screen.pixelArt)).map(({ image }) => image));
  // Only a drawing in lines gets sharper when it is loaded larger.
  const detail = (image: string) => (sharp.has(image) || "url" in (images[image] ?? {}) ? 1 : 2);
  const assets = new AssetLibrary({ images, sounds }, detail), audio = new AudioPlayer(sounds);
  const keys = new KeyInput(window, new KeyMap(bindings));
  if (matchMedia("(pointer: coarse)").matches) keys.device = "touch";
  let pointer: PointerInput | undefined;
  // Taps are only known once there is a picture, which needs the world first.
  const taps = new Emitter<{ tap: Point; point: Point | undefined }>();
  const hands = new Hands(keys.actions, { keys: { isDown: (action) => keys.isDown(action as never), on: (what, listener) => keys.on(what, listener), codes: keys }, taps, points: taps });
  let renderer: Renderer | undefined, pads: TouchPads | undefined, box: TalkBox | undefined, buttons: ButtonKeys | undefined;
  // A game without its font still works, with a usual one.
  const letters = Object.entries(fonts).map(([name, { url, features }]) => new FontFace(name, `url(${JSON.stringify(url)})`, features === undefined ? {} : { featureSettings: features }));
  const noLetters = () => { for (const font of letters) document.fonts.delete(font); };
  try {
    const kept = keep === undefined ? undefined : browserPreferences(keep), known = chosen ?? kept?.read(), canFillScreen = document.fullscreenEnabled === true && "requestFullscreen" in host;
    await Promise.all(letters.map((font) => font.load().then(() => document.fonts.add(font), reportError)));
    const world = await (replay ? World.replay({ ...options, chosen: known, keys: hands.keys, taps: hands.taps, points: hands.points }, replay) : World.open({ ...options, chosen: known, canFillScreen, keys: hands.keys, taps: hands.taps, points: hands.points, screen }));
    if (ahead) await catchUp(world);
    const { preferences, fullscreen, touch: { places } } = world;
    const setVolumes = () => { for (const group of soundGroups) audio.setVolume(group, preferences.volume(group)); };
    setVolumes();
    preferences.on("change", (what) => {
      if (what === "volumes") setVolumes();
      // Whoever watches a recording keeps their own.
      if (!replay) kept?.write(preferences.chosen);
    });
    renderer = await createRenderer(screen);
    for (const [name, effect] of Object.entries(world.effects)) {
      if (effect.kind !== "own") continue;
      const text = named(codes, effect.code, "code", `effect ${name}, code`), mistake = renderer.mistakeIn({ name: effect.code, text, values: effect.values, pictures: Object.keys(effect.pictures) });
      if (mistake !== undefined) throw new Error(`effect ${name}, code "${effect.code}":\n${mistake}`);
    }
    const { canvas } = renderer;
    canvas.setAttribute("role", "img");
    const mouse = (pointer = new PointerInput(canvas, screen.width, screen.height));
    keys.watchMouse(canvas, browserMenu, (event) => {
      const at = mouse.placeOf(event);
      return at !== undefined && world.isTap(at);
    });
    // Pressing the button down was a key already, and what that opened is under the mouse by now.
    pointer.on("tap", (at) => { if (!keys.wasKey) taps.emit("tap", at); });
    pointer.on("point", (at) => taps.emit("point", at));
    canvas.setAttribute("aria-label", label);
    // The canvas has more pixels than it needs, to stay sharp. Its size on the page is the size that was asked for, or less if that doesn't fit. Whatever the page does to that size, the picture keeps its form.
    Object.assign(canvas.style, { display: "block", width: `${screen.width}px`, maxWidth: "100%", height: "auto", objectFit: "contain" });
    const layer = renderer.layer(world.sheets.map((name) => {
      const { image, ...cut } = world.project.sheets[name]!;
      return { ...cut, detail: detail(image) };
    }), (sheet) => {
      // A script shows something that the files of the room don't name.
      const image = imageOf(world.sheets[sheet]!);
      if (!asked.has(image)) void load(image).catch(reportError);
    }, (image) => {
      // A script uses a frame that the files don't name.
      if (!frames.has(image)) void loadFrame(image);
      return frames.get(image);
    }, codes);
    /** Of windows and buttons. They stay, because any room can open a menu. */
    const frames = new Map<string, FramePicture | undefined>();
    const loadFrame = async (image: string) => {
      frames.set(image, undefined);
      try {
        frames.set(image, { picture: await assets.fetch(image), detail: detail(image) });
      } catch (error) {
        reportError(error);
      }
    };
    const asked = new Set<string>();
    let loaded = false, failed: unknown;
    const imageOf = (sheet: string) => world.project.sheets[sheet]!.image;
    const give = (image: string, picture: HTMLCanvasElement | undefined) => {
      for (const [i, sheet] of world.sheets.entries()) if (imageOf(sheet) === image) layer.setPicture(i, picture);
    };
    const load = async (image: string) => {
      asked.add(image);
      const picture = await assets.fetch(image);
      if (asked.has(image) && !closed) give(image, picture);
    };
    /** Gets the pictures that the room needs. */
    const prepare = async () => {
      loaded = false;
      await Promise.all([...new Set([...world.sheetsNeeded].map(imageOf))].map(load));
      loaded = true;
    };
    const letGo = () => {
      const needed = new Set([...[...world.sheetsNeeded].map(imageOf), ...frames.keys()]);
      for (const image of asked) {
        if (needed.has(image)) continue;
        asked.delete(image);
        give(image, undefined);
        assets.release(image);
      }
    };
    let closed = false, leaving = false;
    await Promise.all([prepare(), ...[...new Set([...framesIn(world.project.scenes), ...Object.values(world.effects).flatMap((effect) => (effect.kind === "drift" ? [effect.lightImage, effect.darkImage] : effect.kind === "own" ? Object.values(effect.pictures) : [])).filter((image) => image !== undefined)])].map(loadFrame)]);
    world.on("room", () => {
      leaving = false;
      letGo();
    });
    const drawn = renderer, shade = renderer.cover(screen.background), curtain = renderer.cover(screen.background);
    let broken = false, dark = "";
    canvas.addEventListener("webglcontextrestored", () => (dark = ""));
    /** After a mistake nothing goes on, because the rest of that step is missing. */
    const guarded = <In extends unknown[]>(run: (...given: In) => void) => onError === undefined ? run : (...given: In) => {
      if (broken) return;
      try {
        run(...given);
      } catch (error) {
        broken = true;
        loop.pause();
        onError(error);
      }
    };
    // Asking takes time, so it waits until the browser tells of one.
    let hasPad = gamepads().some((pad) => pad !== null);
    const padComes = () => (hasPad = true);
    window.addEventListener("gamepadconnected", padComes);
    const loop: GameLoop = new GameLoop({
      background, ...(onLost && { onLost }),
      update: guarded((dt: number) => {
        if (hasPad) keys.askPads(gamepads(), document.hasFocus());
        // This happens between the steps, so a slow download changes nothing about the game or a recording of it.
        if (world.fade === 1 && !world.ready && !loaded) {
          if (failed === undefined) return;
          const error = failed;
          failed = undefined;
          loaded = true; // The room is shown without the pictures that are missing.
          reportError(error);
        }
        world.update(dt);
        if (world.ready) leaving = false;
        if (world.ready || leaving) return;
        leaving = true;
        prepare().catch((error: unknown) => (failed = error));
      }),
      render: guarded(() => {
        const { x, y, zoom } = world.view;
        layer.lookAt(x, y, zoom);
        const { rows, count } = world.drawing;
        layer.draw(rows, count, { piecesOf: (node) => world.piecesOf(node), effectsOf: (set) => world.wornIn(set), moment: world.moment });
        shade.color = world.stage.screen.color;
        shade.alpha = world.stage.screen.alpha;
        curtain.alpha = world.fade;
        // Most pictures of a game that waits for the player are the same as the one before.
        const over = `${shade.color} ${shade.alpha} ${curtain.alpha}`, changed = layer.changed();
        if (changed || over !== dark) drawn.render();
        dark = over;
        box?.draw();
        buttons?.draw();
        pads?.draw(hands.holder === "person" && keys.device === "touch" && world.touch.controls);
        audio.setPaused(loop.paused);
        audio.setLoops(world.sound.around.map(({ by, sound, volume, side }) => ({ key: by, name: fileOf(sound), volume, side, group: groupOf(sound), speed: speedOf(sound) })));
      }),
    });
    const fileOf = (sound: string) => world.sound.file(sound).file, groupOf = (sound: string) => world.sound.file(sound).group ?? "effects";
    const speedOf = (sound: string) => world.sound.file(sound).speed ?? 1;
    const playMusic = () => {
      const { music, leaving: fade } = world.sound;
      if (music) audio.playMusic(fileOf(music.sound), music.volume, { fade: music.fade, group: groupOf(music.sound) });
      else audio.stopMusic(fade);
    };
    playMusic();
    world.sound.on("music", playMusic);
    world.sound.on("play", ({ sound, volume, side, wait = 0 }) => audio.play(fileOf(sound), volume, { side, wait, group: groupOf(sound), speed: speedOf(sound) }));
    // Browsers only allow sound once someone has done something. A finger has only done something when it is lifted.
    const unlock = () => audio.unlock();
    const hidden = () => { if (!loop.background) audio.setPaused(document.hidden || loop.paused); };
    for (const what of ["pointerdown", "pointerup", "keydown"] as const) window.addEventListener(what, unlock);
    document.addEventListener("visibilitychange", hidden);
    host.append(canvas);
    box = new TalkBox(canvas, world, (image) => images[image] && urlOf(images[image]), world.project.talk ?? {});
    buttons = new ButtonKeys(canvas, world, (at) => taps.emit("tap", at));
    canvas.addEventListener("pointermove", ({ offsetX, offsetY }) => {
      const size = Math.min(canvas.clientWidth / screen.width, canvas.clientHeight / screen.height);
      const at = { x: (offsetX - canvas.clientWidth / 2) / size + screen.width / 2, y: (offsetY - canvas.clientHeight / 2) / size + screen.height / 2 };
      const button = world.buttonAt(at), on = button ? undefined : world.squareAt(at);
      canvas.style.cursor = button?.enabled || (on && on.grid.canChoose(on.square)) ? "pointer" : "";
    });
    if (places) pads = new TouchPads(host, canvas, screen.width / screen.height, places, keys, world.touch);
    // The picture grows with the screen, and keeps its form.
    const usual = { display: host.style.display, placeContent: host.style.placeContent, background: host.style.background }, ratio = screen.width / screen.height;
    const filled = () => {
      const is = document.fullscreenElement === host;
      Object.assign(host.style, is ? { display: "grid", placeContent: "center", background: screen.background ?? "#000000" } : usual);
      canvas.style.width = is ? `min(100vw, ${ratio * 100}vh)` : `${screen.width}px`;
      if (fullscreen.is !== is && !world.replaying) world.prepare({ do: "fullscreen", is });
    };
    document.addEventListener("fullscreenchange", filled);
    fullscreen.connect((on) => {
      if (world.replaying) return;
      // A browser refuses it without a key, a click or a tap just before, such as with a gamepad. Then nothing changes.
      void (on ? host.requestFullscreen({ navigationUI: "hide" }) : document.exitFullscreen()).catch(() => {});
    });
    // Only with something for the thumbs is it a game for a phone in two hands.
    const upright = places ? fillSideways(host, () => keys.device === "touch" && !world.replaying) : () => {};
    loop.start();
    return {
      world, loop, audio, hands, canvas,
      picture: () => {
        // Only right after drawing is there something to read.
        dark = "";
        loop.advance(0);
        return drawn.picture();
      },
      get loaded() { return loaded; },
      cellOf: (sheet) => layer.cellOf(world.sheets.indexOf(sheet)),
      check: (recording) => checkRecording(options, recording),
      destroy() {
        closed = true;
        loop.stop();
        for (const what of ["pointerdown", "pointerup", "keydown"] as const) window.removeEventListener(what, unlock);
        document.removeEventListener("visibilitychange", hidden);
        document.removeEventListener("fullscreenchange", filled);
        upright();
        if (document.fullscreenElement === host) void document.exitFullscreen().catch(() => {});
        Object.assign(host.style, usual);
        window.removeEventListener("gamepadconnected", padComes);
        audio.destroy();
        keys.destroy();
        pointer?.destroy();
        box?.destroy();
        buttons?.destroy();
        pads?.destroy();
        noLetters();
        drawn.destroy();
      },
    };
  } catch (error) {
    keys.destroy();
    pointer?.destroy();
    audio.destroy();
    renderer?.destroy();
    noLetters();
    throw error;
  }
}
