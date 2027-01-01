// Lets PixiJS run without generating code at runtime, so host pages can forbid `unsafe-eval`.
import "pixi.js/unsafe-eval";
import { cellBox, cellSize, type Grid } from "@lasse-engine/core";
import { Application, Container, Graphics, Rectangle, Sprite, Text, Texture } from "pixi.js";

/** Something on screen. `x` and `y` are its center. */
export interface Drawable {
  x: number;
  y: number;
  alpha: number;
  visible: boolean;
  setScale(scale: number): void;
  destroy(): void;
}

export interface Label extends Drawable {
  text: string;
  color: string;
}

export interface Line {
  /** Redraws the line between two points. */
  set(x1: number, y1: number, x2: number, y2: number): void;
  destroy(): void;
}

/** A picture with a grid of cells, all of the same size. */
export interface Sheet extends Grid {
  /** Without one it isn't drawn. See `Layer.setPicture`. */
  picture?: HTMLCanvasElement | undefined;
  /** The point of a cell that is put at `x` and `y`, from its top left corner. Default is the middle. */
  feet?: [number, number];
  /** How many times larger the picture was loaded than its own size. All other numbers here are in its own size. Default 1. */
  detail?: number;
  /** Whether enlarged pixels flow into each other. Default is the opposite of the renderer's `pixelArt`. */
  smooth?: boolean;
}

/** A part of the game world with a camera. */
export interface Layer {
  /** Draws `count` pictures from back to front. Each is nine numbers: sheet, cell, x, y, the scale each way (below 0 for a mirrored one), how far it is turned in degrees, how much can be seen (0 to 1), and a color to multiply with. */
  draw(rows: Float64Array, count: number): void;
  /** Gives a sheet its picture, or takes it away. The memory is free once no sheet uses the picture. */
  setPicture(sheet: number, picture: HTMLCanvasElement | undefined): void;
  /** Puts this place in the middle of the screen, enlarged `zoom` times. */
  lookAt(x: number, y: number, zoom: number): void;
  destroy(): void;
}

export interface RendererOptions {
  width: number;
  height: number;
  background: string;
  /** Keeps the edges of enlarged pixels sharp, for pixel art. */
  pixelArt?: boolean;
}

/** 2D drawing in fixed game coordinates, scaled to fit the page. Later items draw on top of earlier ones. */
export interface Renderer {
  readonly canvas: HTMLCanvasElement;
  image(picture: HTMLCanvasElement, x: number, y: number, width: number, height: number): Drawable;
  label(text: string, x: number, y: number, style: { size: number; color: string }): Label;
  line(style: { width: number; color: string }): Line;
  /** `onMissing` hears of a sheet without a picture that should be drawn. */
  layer(sheets: readonly Sheet[], onMissing?: (sheet: number) => void): Layer;
  /** One color over the whole screen, to let it go dark. */
  cover(color: string): Drawable & { color: string };
  render(): void;
  destroy(): void;
}

export async function createRenderer(options: RendererOptions): Promise<Renderer> {
  const app = new Application();
  await app.init({
    width: options.width,
    height: options.height,
    background: options.background,
    antialias: true,
    resolution: Math.max(2, window.devicePixelRatio),
    preference: "webgl",
    autoStart: false,
    sharedTicker: false,
  });
  const textures = new Map<HTMLCanvasElement, Texture>();
  const cutOut = new Set<Texture>();

  function textureOf(picture: HTMLCanvasElement): Texture {
    let texture = textures.get(picture);
    if (!texture) {
      texture = Texture.from(picture);
      if (options.pixelArt) texture.source.scaleMode = "nearest";
      textures.set(picture, texture);
    }
    return texture;
  }

  function cellsOf({ picture, feet, detail = 1, smooth, ...grid }: Sheet) {
    if (!picture) return undefined;
    const { source } = textureOf(picture);
    if (smooth !== undefined) source.scaleMode = smooth ? "linear" : "nearest";
    const size = { width: source.width / detail, height: source.height / detail };
    const { width, height } = cellSize(size, grid);
    const cells = Array.from({ length: (grid.columns ?? 1) * (grid.rows ?? 1) }, (_, i) => {
      const box = cellBox(size, grid, i);
      return new Texture({ source, frame: new Rectangle(box.x * detail, box.y * detail, box.width * detail, box.height * detail) });
    });
    for (const cell of cells) cutOut.add(cell);
    return { picture, cells, detail, anchorX: feet ? feet[0] / width : 0.5, anchorY: feet ? feet[1] / height : 0.5 };
  }

  function add<T extends Container>(node: T, x: number, y: number): T {
    node.position.set(x, y);
    app.stage.addChild(node);
    return node;
  }

  return {
    canvas: app.canvas,

    image(picture, x, y, width, height) {
      const texture = textureOf(picture);
      // The sprite sits in a container so `setScale(1)` means the requested size.
      const sprite = new Sprite({ texture, anchor: 0.5, width, height });
      const holder = new Container();
      holder.addChild(sprite);
      return drawable(add(holder, x, y));
    },

    label(text, x, y, style) {
      const node = new Text({
        text,
        anchor: 0.5,
        style: { fontFamily: "system-ui, sans-serif", fontWeight: "700", fontSize: style.size, fill: style.color },
      });
      add(node, x, y);
      return Object.defineProperties(drawable(node), {
        text: { get: () => node.text, set: (value: string) => void (node.text = value) },
        color: { set: (value: string) => void (node.style.fill = value) },
      }) as Label;
    },

    line(style) {
      const node = add(new Graphics(), 0, 0);
      return {
        set(x1, y1, x2, y2) {
          node.clear().moveTo(x1, y1).lineTo(x2, y2).stroke({ width: style.width, color: style.color, cap: "round" });
        },
        destroy: () => node.destroy(),
      };
    },

    layer(sheets, onMissing) {
      const looks = sheets.map(cellsOf);
      const world = app.stage.addChild(new Container());
      // Sprites are used again for whatever is drawn next, so none are made while a game is running.
      const sprites: Sprite[] = [];
      return {
        draw(rows, count) {
          while (sprites.length < count) sprites.push(world.addChild(new Sprite()));
          for (const [i, sprite] of sprites.entries()) {
            const at = i * 9, look = i < count ? looks[rows[at]!] : undefined;
            sprite.visible = look !== undefined;
            if (i < count && !look) onMissing?.(rows[at]!);
            if (!look) continue;
            const { cells, detail, anchorX, anchorY } = look;
            sprite.texture = cells[rows[at + 1]!]!;
            sprite.anchor.set(anchorX, anchorY);
            sprite.position.set(rows[at + 2]!, rows[at + 3]!);
            sprite.scale.set(rows[at + 4]! / detail, rows[at + 5]! / detail);
            sprite.angle = rows[at + 6]!;
            sprite.alpha = rows[at + 7]!;
            sprite.tint = rows[at + 8]!;
          }
        },
        setPicture(sheet, picture) {
          const before = looks[sheet];
          if (before?.picture === picture) return;
          looks[sheet] = cellsOf({ ...sheets[sheet]!, picture });
          if (!before) return;
          for (const sprite of sprites) if (before.cells.includes(sprite.texture)) sprite.texture = Texture.EMPTY;
          for (const cell of before.cells) {
            cutOut.delete(cell);
            cell.destroy();
          }
          if (looks.some((look) => look?.picture === before.picture)) return;
          textures.get(before.picture)?.destroy(true);
          textures.delete(before.picture);
        },
        lookAt(x, y, zoom) {
          world.scale.set(zoom);
          world.position.set(options.width / 2 - x * zoom, options.height / 2 - y * zoom);
        },
        destroy: () => world.destroy({ children: true }),
      };
    },

    cover: (color) => {
      const sheet = app.stage.addChild(new Graphics().rect(0, 0, options.width, options.height).fill("#ffffff")), made = drawable(sheet);
      const colored = Object.defineProperty(made, "color", { get: () => color, set: (value: string) => { if (value !== color) sheet.tint = color = value; } }) as Drawable & { color: string };
      sheet.tint = color;
      colored.alpha = 0;
      return colored;
    },

    render: () => app.render(),
    destroy: () => {
      app.destroy({ removeView: true }, { children: true });
      for (const texture of cutOut) texture.destroy();
      for (const texture of textures.values()) texture.destroy(true);
    },
  };
}

function drawable(node: Container): Drawable {
  return {
    get x() { return node.x; },
    set x(value) { node.x = value; },
    get y() { return node.y; },
    set y(value) { node.y = value; },
    get alpha() { return node.alpha; },
    set alpha(value) { node.alpha = value; },
    get visible() { return node.visible; },
    set visible(value) { node.visible = value; },
    setScale: (scale) => void node.scale.set(scale),
    destroy: () => node.destroy({ children: true }),
  };
}
