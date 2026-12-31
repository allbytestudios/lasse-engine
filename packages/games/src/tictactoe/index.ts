import { AssetLibrary } from "@lasse-engine/assets";
import { AudioPlayer } from "@lasse-engine/audio";
import { GameLoop, PointerInput, SceneManager } from "@lasse-engine/core";
import { createRenderer } from "@lasse-engine/render";
import { COLORS, createStockAssets } from "./engine/assets";
import * as finished from "./functions";
import { HEIGHT, TicTacToeScene, WIDTH, type GameFunctions } from "./engine/scene";

export type { GameFunctions } from "./engine/scene";
export * from "./types";

export interface RunningGame {
  /** Holds the picture and sound still, and ignores input. */
  setPaused(paused: boolean): void;
  destroy(): void;
}

/** Starts tic-tac-toe inside `parent`, using the finished functions unless others are given. */
export async function startTicTacToe(
  parent: HTMLElement,
  functions: GameFunctions = finished,
): Promise<RunningGame> {
  const assets = await AssetLibrary.load(createStockAssets());
  const renderer = await createRenderer({ width: WIDTH, height: HEIGHT, background: COLORS.background });
  const { canvas } = renderer;
  canvas.style.cssText = `display:block;width:100%;height:auto;aspect-ratio:${WIDTH}/${HEIGHT};touch-action:manipulation`;
  parent.append(canvas);

  const audio = new AudioPlayer(assets.sounds);
  const input = new PointerInput(canvas, WIDTH, HEIGHT);
  const scenes = new SceneManager();
  const loop = new GameLoop({ update: (dt) => scenes.update(dt), render: () => renderer.render() });
  let paused = false;
  input.on("tap", (point) => {
    if (!paused) scenes.tap(point);
  });
  scenes.show(new TicTacToeScene(functions, renderer, assets, audio));
  loop.start();

  return {
    setPaused(value) {
      paused = value;
      audio.setPaused(value);
      if (value) loop.stop();
      else loop.start();
    },
    destroy() {
      loop.stop();
      input.destroy();
      scenes.show(undefined);
      audio.destroy();
      renderer.destroy();
    },
  };
}
