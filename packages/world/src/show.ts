import { AssetLibrary, urlOf, type AssetManifest } from "@lasse-engine/assets";
import { AudioPlayer } from "@lasse-engine/audio";
import { GameLoop, KeyInput, type KeyBindings } from "@lasse-engine/core";
import { createRenderer, type RendererOptions } from "@lasse-engine/render";
import { defaultKeys } from "./default-keys";
import type { Recording } from "./recording";
import { TalkBox } from "./talk-box";
import { World, type WorldOptions } from "./world";

export interface GameView {
  readonly world: World;
  /** The clock: pause, single steps, and slower or faster. */
  readonly loop: GameLoop;
  /** For volumes and mute: `audio.setVolume("music", 0.5)`. The sorts are in `soundGroups`. */
  readonly audio: AudioPlayer;
  /** Whether the pictures of this room are there. While the room changes, the game waits for them in the dark. */
  readonly loaded: boolean;
  destroy(): void;
}

export interface GameOptions extends Omit<WorldOptions, "keys" | "screen"> {
  images: AssetManifest["images"];
  sounds?: AssetManifest["sounds"];
  /** Fonts by name, each with where to download it. A project uses them for its text. */
  fonts?: Record<string, { url: string }>;
  screen: RendererOptions;
  /** What the picture is and how to play, for people who can't see it. */
  label: string;
  keys?: KeyBindings<string>;
  /** Whether a right-click on the game opens the browser's own menu. Without this it does, unless `keys` uses `MouseRight`. */
  browserMenu?: boolean;
  /** Goes on while the game can't be seen. Default false. */
  background?: boolean;
  /** Time went by that the game didn't play, in seconds. */
  onLost?(seconds: number): void;
  /** Shows this recording first. When it is over, the player goes on from there. */
  replay?: Recording;
}

/** Opens a game on a page and starts it. The keys work while the page has the focus. */
export async function showGame(host: HTMLElement, { images, sounds = {}, fonts = {}, screen, label, keys: bindings = defaultKeys, browserMenu, background = false, onLost, replay, ...options }: GameOptions): Promise<GameView> {
  // Pixel art is kept at its own size, so that its pixels can be enlarged without blurring them.
  const sharp = new Set(Object.values(options.project.sheets).filter(({ smooth }) => !(smooth ?? !screen.pixelArt)).map(({ image }) => image));
  // Only a drawing in lines gets sharper when it is loaded larger.
  const detail = (image: string) => (sharp.has(image) || "url" in (images[image] ?? {}) ? 1 : 2);
  const assets = new AssetLibrary({ images, sounds }, detail), audio = new AudioPlayer(sounds);
  const keys = new KeyInput(window, bindings);
  let renderer, box: TalkBox | undefined;
  // A game without its font still works, with a usual one.
  const letters = Object.entries(fonts).map(([name, { url }]) => new FontFace(name, `url(${JSON.stringify(url)})`));
  const noLetters = () => { for (const font of letters) document.fonts.delete(font); };
  try {
    await Promise.all(letters.map((font) => font.load().then(() => document.fonts.add(font), reportError)));
    const world = await (replay ? World.replay({ ...options, keys }, replay) : World.open({ ...options, keys, screen }));
    renderer = await createRenderer(screen);
    const { canvas } = renderer;
    canvas.setAttribute("role", "img");
    keys.watchMouse(canvas, browserMenu);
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
    });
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
      const needed = new Set([...world.sheetsNeeded].map(imageOf));
      for (const image of asked) {
        if (needed.has(image)) continue;
        asked.delete(image);
        give(image, undefined);
        assets.release(image);
      }
    };
    let closed = false, leaving = false;
    await prepare();
    world.on("room", () => {
      leaving = false;
      letGo();
    });
    const drawn = renderer, shade = renderer.cover(screen.background), curtain = renderer.cover(screen.background);
    const loop = new GameLoop({
      background, ...(onLost && { onLost }),
      update: (dt) => {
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
      },
      render: () => {
        const { camera } = world;
        if (camera) layer.lookAt(camera.center.x, camera.center.y, camera.zoom);
        const { rows, count } = world.drawing;
        layer.draw(rows, count);
        shade.color = world.stage.screen.color;
        shade.alpha = world.stage.screen.alpha;
        curtain.alpha = world.fade;
        drawn.render();
        box?.draw();
        audio.setPaused(loop.paused);
        audio.setLoops(world.sound.around.map(({ by, sound, volume, side }) => ({ key: by, name: fileOf(sound), volume, side, group: groupOf(sound), speed: speedOf(sound) })));
      },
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
    world.sound.on("play", ({ sound, volume, side }) => audio.play(fileOf(sound), volume, { side, group: groupOf(sound), speed: speedOf(sound) }));
    // Browsers only allow sound once someone has done something.
    const unlock = () => audio.unlock();
    const hidden = () => { if (!loop.background) audio.setPaused(document.hidden || loop.paused); };
    for (const what of ["pointerdown", "keydown"] as const) window.addEventListener(what, unlock);
    document.addEventListener("visibilitychange", hidden);
    host.append(canvas);
    box = new TalkBox(canvas, world, (image) => images[image] && urlOf(images[image]), world.project.talk ?? {});
    loop.start();
    return {
      world, loop, audio,
      get loaded() { return loaded; },
      destroy() {
        closed = true;
        loop.stop();
        for (const what of ["pointerdown", "keydown"] as const) window.removeEventListener(what, unlock);
        document.removeEventListener("visibilitychange", hidden);
        audio.destroy();
        keys.destroy();
        box?.destroy();
        noLetters();
        drawn.destroy();
      },
    };
  } catch (error) {
    keys.destroy();
    audio.destroy();
    renderer?.destroy();
    noLetters();
    throw error;
  }
}
