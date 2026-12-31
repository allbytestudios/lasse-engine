// Plays one animation. The engine's own core does the timing, so it looks here as it does in a game.
import { cellBox, cellSize, GameLoop, stepToward } from "@lasse-engine/core";
import { element } from "@lasse-engine/studio/src/ui";
import { AnimatedSprite, World, type SheetFile } from "@lasse-engine/world";
import type { Picture } from "./pictures";
import { cellOf, framesOf, playOrder, splitName, type Project } from "./project";

/** The distance between the lines on the floor, in pixels of the picture. */
const TILE = 16;

export class Preview {
  readonly canvas = element("canvas", "jq-preview-canvas");
  /** 1 is the real speed. */
  speed = 1;
  /** Shows the frame before this one faintly behind it. */
  before = false;
  /** How far the floor moves in a second. 0 keeps it still. */
  floorSpeed = 0;
  private shown: { project: Project; set: string; name: string; sheet: SheetFile; picture: Picture; order: number[] } | undefined;
  private body: AnimatedSprite | undefined;
  private world: World | undefined;
  private wantsToPlay = true;
  private floor = 0;
  private turn = 0;
  private last = "";
  private readonly loop = new GameLoop({ update: (dt) => this.update(dt), render: () => this.draw() });

  /** `onChange` is called when another frame shows, or when it starts or stops. */
  constructor(private readonly onChange: () => void) {
    this.canvas.setAttribute("role", "img");
    this.loop.start();
  }

  /** Shows an animation, or how it is now. The frame that was showing stays. */
  async show(project: Project, set: string, name: string, picture: Picture): Promise<void> {
    const animation = project.files.animations![set]![name]!;
    const same = this.shown?.set === set && this.shown.name === name;
    const turn = ++this.turn;
    const world = await World.open({
      project: {
        sheets: project.files.sheets, animations: { [set]: { [name]: animation } },
        scenes: { stage: { children: [{ kind: "AnimatedSprite", name: "body", animations: set, play: name }] } },
      },
      start: "stage",
    });
    if (turn !== this.turn) return; // it was changed again in the meantime
    const frame = this.frame;
    this.world = world;
    this.body = world.root.find("body", AnimatedSprite);
    this.shown = { project, set, name, sheet: project.files.sheets[animation.sheet]!, picture, order: playOrder(framesOf(project, animation).length, animation.repeat) };
    if (same) this.body.frame = this.shown.order.indexOf(Math.max(0, Math.min(frame, framesOf(project, animation).length - 1)));
    else this.wantsToPlay = true;
    this.canvas.setAttribute("aria-label", `Preview of ${name}`);
    this.last = "";
    this.tell();
  }

  /** Which of the animation's frames shows, counted from 0. */
  get frame(): number {
    return this.shown?.order[this.body!.frame] ?? 0;
  }

  get playing(): boolean {
    return this.wantsToPlay && (this.body?.playing ?? false);
  }

  play(): void {
    if (this.shown && !this.body!.playing) this.body!.play(this.shown.name);
    this.wantsToPlay = true;
    this.tell();
  }

  pause(): void {
    this.wantsToPlay = false;
    this.tell();
  }

  /** Pauses, and shows a frame. */
  goTo(frame: number): void {
    if (!this.shown) return;
    this.body!.frame = this.shown.order.indexOf(frame);
    this.pause();
  }

  /** Pauses, and goes one picture on or back in the order in which they play. */
  step(by: 1 | -1): void {
    if (!this.shown) return;
    const { length } = this.shown.order;
    this.body!.frame = (this.body!.frame + by + length) % length;
    this.pause();
  }

  destroy(): void {
    this.turn++;
    this.loop.stop();
  }

  private update(dt: number): void {
    if (!this.playing) return;
    this.world!.update(dt * this.speed);
    this.floor += this.floorSpeed * dt * this.speed;
    this.tell();
  }

  private tell(): void {
    const now = `${this.frame} ${this.playing}`;
    if (now === this.last) return;
    this.last = now;
    this.onChange();
  }

  private draw(): void {
    const { canvas, shown } = this;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!shown || width === 0) return;
    const ratio = devicePixelRatio;
    const pixels = [Math.round(width * ratio), Math.round(height * ratio)] as const;
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) [canvas.width, canvas.height] = pixels;
    const context = canvas.getContext("2d")!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const { sheet, picture: { image }, project, set, name, order } = shown;
    const animation = project.files.animations![set]![name]!;
    const size = cellSize(image, sheet);
    const [feetX, feetY] = sheet.feet ?? [size.width / 2, size.height / 2];
    const fits = Math.min(width / (size.width * 1.4), height / (size.height * 1.3), 12);
    const zoom = fits >= 1 ? Math.floor(fits) : fits;
    // The frame is in the middle of the view, and the feet stay at one place whatever the frame shows.
    const x = Math.round(width / 2 + (animation.mirrored ? -1 : 1) * (feetX - size.width / 2) * zoom), y = Math.round(height / 2 + (feetY - size.height / 2) * zoom);

    const step = stepToward(splitName(name).direction ?? "right");
    context.strokeStyle = this.floorSpeed > 0 ? "#2b3f6b" : "#1b2948";
    context.lineWidth = 1;
    context.beginPath();
    const tile = TILE * Math.max(1, Math.ceil(10 / (TILE * zoom))) * zoom;
    const offset = (at: number, moved: number) => (((at - moved * zoom) % tile) + tile) % tile;
    for (let line = offset(x, this.floor * step.x); line < width; line += tile) context.rect(Math.round(line) + 0.5, -1, 0, height + 2);
    for (let line = offset(y, this.floor * step.y); line < height; line += tile) context.rect(-1, Math.round(line) + 0.5, width + 2, 0);
    context.stroke();

    context.translate(x, y);
    context.scale(animation.mirrored ? -zoom : zoom, zoom);
    context.imageSmoothingEnabled = sheet.smooth ?? true;
    const frames = framesOf(project, animation);
    const paint = (at: number, alpha: number) => {
      const box = cellBox(image, sheet, cellOf(frames[order[(at + order.length) % order.length]!]!));
      context.globalAlpha = alpha;
      context.drawImage(image, box.x, box.y, box.width, box.height, -feetX, -feetY, box.width, box.height);
      context.globalAlpha = 1;
    };
    if (this.before && order.length > 1) paint(this.body!.frame - 1, 0.3);
    paint(this.body!.frame, 1);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = "#ff6b6b";
    context.fillRect(x - 7, y, 15, 1);
  }
}
