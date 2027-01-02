// Lets PixiJS run without generating code at runtime, so host pages can forbid `unsafe-eval`.
import "pixi.js/unsafe-eval";
import { cellBox, cellSize, type Grid } from "@lasse-engine/core";
import { Copies, ENOUGH } from "./copies";
import { goesOn, type Effect, type Worn } from "./looks";
import { mistakeIn, Painted, paintOf, type OwnCode, type Wearing } from "./painted";
import { leanOf, type Moment } from "./sway";
import { Application, Container, Graphics, NineSliceSprite, Rectangle, RendererType, Sprite, Text, Texture, type WebGLRenderer } from "pixi.js";

export type { Drift, Gusts } from "./gusts";
export type { Effect, Worn } from "./looks";
export type { Moment, Sway } from "./sway";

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

/** A box or words, drawn by themselves and not from a sheet. Places are measured from the middle of what they belong to. A color can have how much is seen as its last two of eight digits. */
export type Piece =
  | { kind: "box"; x: number; y: number; width: number; height: number; color: string; round: number; edge?: string }
  | { kind: "frame"; x: number; y: number; width: number; height: number; image: string; edge?: number; color?: string; over?: boolean }
  | { kind: "shape"; x: number; y: number; corners: number[]; color: string }
  | { kind: "words"; x: number; y: number; text: string; size: number; color: string; outline?: { width: number; color: string }; align: "left" | "center" | "right"; width: number; down?: boolean; font?: string };

/** `detail` is how many times larger it was loaded than its own size. */
export interface FramePicture { picture: HTMLCanvasElement; detail: number }

/** A part of the game world with a camera. */
export interface Layer {
  /** Draws `count` pictures from back to front. Each is ten numbers: sheet, cell, x, y, the scale each way (below 0 for a mirrored one), how far it is turned in degrees, how much can be seen (0 to 1), and a color to multiply with. */
  /** A row with the sheet -1 isn't a picture: its cell is a number that `piecesOf` knows. As long as that gives the same list, nothing is made again. */
  draw(rows: Float64Array, count: number, more?: { piecesOf?(cell: number): readonly Piece[]; /** What the last number of a row means. 0 is never asked. As long as nothing about it changes, it has to give the same list. */ effectsOf?(set: number): readonly Worn[]; moment?: Moment }): void;
  /** Whether it looks different since this was asked last. Drawing the same again costs as much as drawing something new. */
  changed(): boolean;
  /** Gives a sheet its picture, or takes it away. The memory is free once no sheet uses the picture. */
  setPicture(sheet: number, picture: HTMLCanvasElement | undefined): void;
  /** How large one cell of a sheet is in its own size, and its point that is put at a place. Only known while it has its picture. */
  cellOf(sheet: number): { width: number; height: number; feet: { x: number; y: number } } | undefined;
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
  /** `onMissing` hears of a sheet without a picture that should be drawn. `pictureOf` gives the pictures of frames, as soon as they are there. `codes` are the game's own effects, in GLSL. */
  layer(sheets: readonly Sheet[], onMissing?: (sheet: number) => void, pictureOf?: (image: string) => FramePicture | undefined, codes?: Readonly<Record<string, string>>): Layer;
  /** What is on the screen, as a PNG. Only right after `render`. */
  picture(): string;
  /** What is wrong with the code of an effect, or nothing. */
  mistakeIn(code: OwnCode): string | undefined;
  /** One color over the whole screen, to let it go dark. */
  cover(color: string): Drawable & { color: string };
  render(): void;
  destroy(): void;
}

/** How many numbers there are for each picture. */
const ROW = 10;

let without: boolean | undefined;
/** Whether the processor does the work of a graphics card on this computer. Browsers say so by its name. */
function drawsWithoutCard(): boolean {
  if (without !== undefined) return without;
  const context = document.createElement("canvas").getContext("webgl"), names = context?.getExtension("WEBGL_debug_renderer_info");
  without = names ? /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(context!.getParameter(names.UNMASKED_RENDERER_WEBGL))) : false;
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return without;
}

/** Reads the points themselves: some browsers give a canvas of a graphics card upside down or with holes, when asked for its picture. */
function pictureFrom(gl: WebGLRenderingContext): string {
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl, points = new Uint8ClampedArray(width * height * 4), canvas = Object.assign(document.createElement("canvas"), { width, height }), image = new ImageData(width, height), bound = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(points.buffer));
  gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
  // The lowest row comes first. Nothing is behind the game, so there is nothing to see through to.
  for (let y = 0; y < height; y++) image.data.set(points.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function createRenderer(options: RendererOptions): Promise<Renderer> {
  const app = new Application(), slow = drawsWithoutCard();
  await app.init({
    width: options.width,
    height: options.height,
    background: options.background,
    // Without a graphics card the processor works out each point, and four times as many would leave no time for the game.
    antialias: !slow,
    resolution: slow ? 1 : Math.max(2, window.devicePixelRatio),
    preference: "webgl",
    autoStart: false,
    sharedTicker: false,
  });
  // Some browsers have no WebGL. They draw the same pictures, without what needs code of a graphics card.
  const gl = app.renderer.type === RendererType.WEBGL ? (app.renderer as WebGLRenderer).gl : undefined;
  const textures = new Map<HTMLCanvasElement, Texture>();
  const cutOut = new Set<Texture>();
  /** Lets go of what the painted pictures of each layer use. */
  const closing = new Set<() => void>();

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
    return { picture, cells, detail, width, height, anchorX: feet ? feet[0] / width : 0.5, anchorY: feet ? feet[1] / height : 0.5 };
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

    mistakeIn: (code) => (gl ? mistakeIn(gl, code) : undefined),

    picture: () => (gl ? pictureFrom(gl) : app.canvas.toDataURL("image/png")),

    layer(sheets, onMissing, pictureOf, codes = {}) {
      const frameOf = (image: string) => {
        const found = pictureOf?.(image);
        return found && { texture: textureOf(found.picture), detail: found.detail };
      };
      const looks = sheets.map(cellsOf);
      // Pictures and pieces lie in one pile, and `zIndex` is their row.
      const world = app.stage.addChild(new Container({ sortableChildren: true }));
      let zoomed = 1;
      /** By their number, and how many with that number came before in the same frame: a backdrop can show one several times. */
      const drawnPieces = new Map<string, Pieces>();
      // Sprites are used again for whatever is drawn next, so none are made while a game is running.
      const sprites: Sprite[] = [];
      /** What is drawn instead of a sprite where light goes over it, by row. */
      const painted = new Map<number, Painted>();
      /** For many that look the same. They are used again for the next picture, whatever that has. */
      const copies: Copies[] = [];
      const numbers = new Map<Effect, number>();
      const numberOf = (effect: Effect) => numbers.get(effect) ?? (numbers.set(effect, numbers.size), numbers.size - 1);
      /** The code of each effect of the game. The same one for the same effect, so that nothing is made again. */
      const own = new Map<Effect, OwnCode>();
      const codeOf = ({ own: worn }: Wearing) => {
        if (!worn) return undefined;
        const { effect } = worn, known = own.get(effect);
        if (known) return known;
        const text = codes[effect.code];
        if (text === undefined) throw new Error(`there is no code "${effect.code}" for an effect. There is ${Object.keys(codes).map((name) => `"${name}"`).join(", ") || "none"}`);
        const made = { name: effect.code, text, values: effect.values, pictures: Object.keys(effect.pictures) };
        own.set(effect, made);
        return made;
      };
      const copyFor = (group: number, code: OwnCode | undefined) => {
        if (copies[group] && copies[group].code !== code) copies.splice(group, 1)[0]!.destroy();
        else if (copies[group]) return copies[group];
        const made = new Copies(code);
        copies.splice(group, 0, made);
        return made;
      };
      const close = () => {
        for (const one of [...painted.values(), ...copies.splice(0)]) one.destroy();
        painted.clear();
        closing.delete(close);
      };
      closing.add(close);
      let before = new Float64Array(), different = true, seen = "";
      /** Which pictures were on the screen, and where the camera looks: its middle, and how far it sees from there. */
      let shownBefore: boolean[] = [], lastMoment = "", wornBefore: (readonly Worn[] | undefined)[] = [];
      const sees = { x: 0, y: 0, width: Infinity, height: Infinity };
      /** Whether any part of a picture could be on the screen, whichever way it is turned. */
      const isSeen = (look: NonNullable<ReturnType<typeof cellsOf>>, x: number, y: number, scaleX: number, scaleY: number, lean: number, room: number) => {
        const { width, height, anchorX, anchorY } = look, high = Math.abs(scaleY) * height * Math.max(anchorY, 1 - anchorY, 1), wide = Math.abs(scaleX) * width * Math.max(anchorX, 1 - anchorX), far = Math.hypot(wide + lean * high, high) * room;
        return Math.abs(x - sees.x) <= sees.width + far && Math.abs(y - sees.y) <= sees.height + far;
      };
      return {
        changed() {
          const now = different;
          different = false;
          return now;
        },
        draw(rows, count, { piecesOf, effectsOf, moment = { game: 0, always: 0 } } = {}) {
          const size = count * ROW, clock = `${moment.game} ${moment.always}`, moves = lastMoment !== clock;
          if (before.length !== size) different = true;
          lastMoment = clock;
          const shownNow: boolean[] = [], wornNow: (readonly Worn[] | undefined)[] = [];
          while (sprites.length < count) sprites.push(world.addChild(new Sprite({ zIndex: sprites.length })));
          /** What has to be painted, by how it looks. */
          const waiting = new Map<string, { i: number; look: NonNullable<ReturnType<typeof cellsOf>>; wearing: Wearing; lean: number }[]>();
          const put = (node: Container, at: number, { height, anchorY }: { height: number; anchorY: number }, lean: number) => {
            // What has no feet of its own stands on its lower edge.
            const foot = lean !== 0 && !sheets[rows[at]!]!.feet ? lean * height * (1 - anchorY) * Math.abs(rows[at + 5]!) : 0;
            node.position.set(rows[at + 2]! + foot, rows[at + 3]!);
            node.skew.x = -Math.atan(lean);
            node.angle = rows[at + 6]!;
            node.alpha = rows[at + 7]!;
          };
          const blendOf = (worn: readonly Worn[] | undefined) => (worn?.some(({ effect }) => effect.kind === "light") ? "add" : "normal");
          const used = new Map<number, number>(), now = new Set<Pieces>();
          for (const [i, sprite] of sprites.entries()) {
            const at = i * ROW, look = i < count ? looks[rows[at]!] : undefined;
            if (i < count && rows[at] === -1) {
              const cell = rows[at + 1]!, copy = used.get(cell) ?? 0, key = `${cell} ${copy}`;
              used.set(cell, copy + 1);
              let made = drawnPieces.get(key);
              if (!made) drawnPieces.set(key, (made = new Pieces(world, frameOf)));
              now.add(made);
              if (made.show(piecesOf?.(cell) ?? [], i, app.renderer.resolution * rows[at + 5]! * zoomed)) different = true;
              made.node.position.set(rows[at + 2]!, rows[at + 3]!);
              made.node.scale.set(rows[at + 5]!);
              made.node.angle = rows[at + 6]!;
              made.node.alpha = rows[at + 7]!;
              made.node.blendMode = blendOf(rows[at + 9] === 0 ? undefined : effectsOf?.(rows[at + 9]!));
            } else if (i < count && !look) onMissing?.(rows[at]!);
            const set = look ? rows[at + 9]! : 0, x = rows[at + 2]!, y = rows[at + 3]!;
            let lean = 0, most = 0;
            const worn = set === 0 ? undefined : effectsOf?.(set), wearing = worn && paintOf(worn);
            if (worn) for (const { effect } of worn) {
              if (effect.kind !== "sway") continue;
              lean += leanOf(effect, x, y, moment);
              most += effect.strength[1];
            }
            // What the camera can't see costs nothing more, also when it moves.
            const isHere = look !== undefined && isSeen(look, x, y, rows[at + 4]!, rows[at + 5]!, most, wearing?.own?.effect.room ?? 1);
            const isPainted = isHere && gl !== undefined && wearing !== undefined, paint = painted.get(i);
            if (sprite.visible !== isHere) sprite.visible = isHere;
            if (paint) paint.node.visible = false;
            shownNow.push(isHere);
            wornNow.push(worn);
            if (!different && i < count && (isHere || shownBefore[i] || rows[at] === -1)) {
              if (isHere !== (shownBefore[i] ?? false) || worn !== wornBefore[i] || (moves && worn?.some(({ effect, amount }) => amount > 0 && goesOn(effect)))) different = true;
              for (let j = at; j < at + ROW && !different; j++) different = before[j] !== rows[j];
            }
            if (!look || !isHere) continue;
            sprite.blendMode = blendOf(worn);
            if (isPainted) {
              // Light that goes over a picture depends on its place, so each of those is different.
              const alone = wearing.gusts || wearing.drift || (wearing.own && /\bplace\b/.test(codes[wearing.own.effect.code] ?? "")), key = alone ? `${i}` : `${rows[at]} ${rows[at + 1]} ${Math.abs(rows[at + 4]!)} ${Math.abs(rows[at + 5]!)} ${rows[at + 8]} ${worn!.map(({ effect, amount }) => `${numberOf(effect)}:${amount}`).join(" ")} same`;
              const same = waiting.get(key);
              if (same) same.push({ i, look, wearing, lean });
              else waiting.set(key, [{ i, look, wearing, lean }]);
              continue;
            }
            sprite.texture = look.cells[rows[at + 1]!]!;
            sprite.anchor.set(look.anchorX, look.anchorY);
            sprite.scale.set(rows[at + 4]! / look.detail, rows[at + 5]! / look.detail);
            sprite.tint = rows[at + 8]!;
            put(sprite, at, look, lean);
            // What should have vanished can't stay.
            if (wearing?.dissolve) sprite.alpha *= 1 - wearing.dissolve.amount;
          }
          const sharp = app.renderer.resolution * zoomed;
          let group = 0;
          for (const same of waiting.values()) {
            const [{ i: first, look, wearing }] = same as [(typeof same)[0]], { width, height, anchorX, anchorY } = look, row = first * ROW, shown = { texture: look.cells[rows[row + 1]!]!, width, height, anchorX, anchorY };
            // What has no size isn't there.
            const isMany = same.length >= ENOUGH && rows[row + 4] !== 0 && rows[row + 5] !== 0, copy = isMany ? copyFor(group++, codeOf(wearing)) : undefined;
            // It is drawn again until its other pictures are there.
            if (copy && !copy.paint(app.renderer, shown, { scaleX: Math.abs(rows[row + 4]!), scaleY: Math.abs(rows[row + 5]!), tint: rows[row + 8]! }, wearing, moment, sharp, frameOf)) different = true;
            const code = codeOf(wearing);
            for (const { i, lean } of same) {
              const at = i * ROW, sprite = sprites[i]!;
              if (copy) {
                copy.show(sprite, rows[at + 4]! < 0, rows[at + 5]! < 0);
                put(sprite, at, look, lean);
                continue;
              }
              let paint = painted.get(i);
              if (paint && paint.code !== code) {
                paint.destroy();
                paint = undefined;
              }
              if (!paint) painted.set(i, (paint = new Painted(world, i, code)));
              const { node } = paint;
              sprite.visible = false;
              node.visible = true;
              node.blendMode = sprite.blendMode;
              node.scale.set(rows[at + 4]!, rows[at + 5]!);
              node.tint = rows[at + 8]!;
              put(node, at, look, lean);
              if (!paint.paint(shown, wearing, moment, sharp, frameOf)) different = true;
            }
          }
          shownBefore = shownNow;
          wornBefore = wornNow;
          // A copy, because the same list is filled again for the next picture.
          if (different) before = rows.slice(0, size);
          for (const [key, one] of drawnPieces) {
            if (now.has(one)) continue;
            one.node.destroy({ children: true });
            drawnPieces.delete(key);
          }
        },
        setPicture(sheet, picture) {
          const before = looks[sheet];
          if (before?.picture === picture) return;
          different = true;
          looks[sheet] = cellsOf({ ...sheets[sheet]!, picture });
          if (!before) return;
          for (const sprite of sprites) if (before.cells.includes(sprite.texture)) sprite.texture = Texture.EMPTY;
          for (const paint of [...painted.values(), ...copies]) paint.letGo(textureOf(before.picture).source);
          for (const cell of before.cells) {
            cutOut.delete(cell);
            cell.destroy();
          }
          if (looks.some((look) => look?.picture === before.picture)) return;
          textures.get(before.picture)?.destroy(true);
          textures.delete(before.picture);
        },
        cellOf(sheet) {
          const look = looks[sheet];
          return look && { width: look.width, height: look.height, feet: { x: look.anchorX * look.width, y: look.anchorY * look.height } };
        },
        lookAt(x, y, zoom) {
          zoomed = zoom;
          if (seen !== (seen = `${x} ${y} ${zoom}`)) different = true;
          Object.assign(sees, { x, y, width: options.width / 2 / zoom, height: options.height / 2 / zoom });
          world.scale.set(zoom);
          world.position.set(options.width / 2 - x * zoom, options.height / 2 - y * zoom);
        },
        destroy: () => {
          close();
          world.destroy({ children: true });
        },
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
      for (const close of closing) close();
      app.destroy({ removeView: true }, { children: true });
      for (const texture of cutOut) texture.destroy();
      for (const texture of textures.values()) texture.destroy(true);
    },
  };
}

/** The boxes and words of one node. Only what is different is made again. */
class Pieces {
  readonly node: Container;
  private readonly boxes = new Graphics();
  private readonly frames = new Container();
  private readonly over = new Container();
  private readonly words: Text[] = [];
  private shown: readonly Piece[] | undefined;

  constructor(parent: Container, private readonly frameOf: (image: string) => { texture: Texture; detail: number } | undefined) {
    this.node = parent.addChild(new Container());
    this.node.addChild(this.frames, this.boxes, this.over);
  }

  /** `detail` is how many pixels of the screen one unit has, so that letters are sharp at any size. Says whether anything is different now. */
  show(pieces: readonly Piece[], row: number, detail: number): boolean {
    if (this.node.zIndex !== row) this.node.zIndex = row;
    // Not for every small step of a zoom, because each makes the letters again.
    const sharp = Math.min(8, Math.max(1, Math.ceil(detail)));
    let changed = false;
    for (const one of this.words) if (one.resolution !== sharp) {
      one.resolution = sharp;
      changed = true;
    }
    if (pieces === this.shown) return changed;
    this.shown = pieces;
    this.boxes.clear();
    for (const frame of [...this.frames.removeChildren(), ...this.over.removeChildren()]) frame.destroy();
    let count = 0;
    for (const piece of pieces) {
      const { x, y, color } = piece;
      if (piece.kind === "box") {
        const { width, height, round, edge } = piece;
        this.boxes.roundRect(x - width / 2, y - height / 2, width, height, round).fill(color!);
        if (edge !== undefined) this.boxes.stroke({ color: edge, width: 2, alignment: 1 });
        continue;
      }
      if (piece.kind === "shape") {
        this.boxes.poly(piece.corners.map((value, i) => value + (i % 2 === 0 ? x : y))).fill(color!);
        continue;
      }
      if (piece.kind === "frame") {
        const { image, width, height, edge = 0 } = piece, found = this.frameOf(image);
        // It is tried again for the next picture, until it is there.
        if (!found) this.shown = undefined;
        else {
          const { texture, detail } = found, side = edge * detail, frame = new NineSliceSprite({ texture, leftWidth: side, rightWidth: side, topHeight: side, bottomHeight: side, width: width * detail, height: height * detail, tint: color ?? "#ffffff" });
          frame.scale.set(1 / detail);
          frame.position.set(x - width / 2, y - height / 2);
          (piece.over ? this.over : this.frames).addChild(frame);
        }
        continue;
      }
      const { text, size, align, width, font, down, outline } = piece;
      const one = (this.words[count++] ??= this.node.addChild(new Text({ resolution: sharp })));
      const style = { fontFamily: `${font === undefined ? "" : `${JSON.stringify(font)}, `}system-ui, sans-serif`, fontWeight: font === undefined ? ("600" as const) : ("normal" as const), fontSize: size, fill: color!, stroke: { width: 2 * (outline?.width ?? 0), color: outline?.color ?? "#000000", join: "round" as const }, align, lineHeight: size * 1.25, wordWrap: width > 0, ...(width > 0 && { wordWrapWidth: width }) };
      if (one.text !== text) one.text = text;
      Object.assign(one.style, style);
      one.anchor.set(align === "left" ? 0 : align === "right" ? 1 : 0.5, down ? 0 : 0.5);
      one.position.set(x, y);
    }
    for (const one of this.words.splice(count)) one.destroy();
    return true;
  }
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
