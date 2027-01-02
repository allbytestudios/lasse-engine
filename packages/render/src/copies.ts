import { Container, RenderTexture, type Renderer, type Sprite, type Texture, type TextureSource } from "pixi.js";
import { Painted, type OwnCode, type PaintLook, type Wearing } from "./painted";
import type { Moment } from "./sway";

/** From this many pictures that look the same, one is painted and the others are copies. Fewer are painted one by one, which is a little sharper. */
export const ENOUGH = 8;

/** One painted picture that many sprites show, such as a hundred squares that are about to be hit. Painting each would be too much for a phone. */
export class Copies {
  private readonly holder = new Container();
  private readonly painted: Painted;
  private readonly picture = RenderTexture.create({ width: 1, height: 1 });
  private room = 1;
  private look: PaintLook | undefined;

  constructor(readonly code?: OwnCode) { this.painted = new Painted(this.holder, 0, code); }

  /** `scaleX` and `scaleY` are above 0. Says whether it has all its pictures. */
  paint(renderer: Renderer, look: PaintLook, { scaleX, scaleY, tint }: { scaleX: number; scaleY: number; tint: number }, wearing: Wearing, moment: Moment, sharp: number, pictureOf: (image: string) => { texture: Texture; detail: number } | undefined): boolean {
    const { node } = this.painted, room = (this.room = wearing.own?.effect.room ?? 1), width = look.width * scaleX * room, height = look.height * scaleY * room;
    this.look = look;
    // Whole points of the screen, and no more than any graphics card can do.
    const most = Math.min(sharp, 2048 / Math.max(width, height));
    if (this.picture.width !== width || this.picture.height !== height || this.picture.source.resolution !== most) this.picture.resize(width, height, most);
    node.scale.set(scaleX, scaleY);
    node.position.set(width / 2 + (look.anchorX - 0.5) * look.width * scaleX, height / 2 + (look.anchorY - 0.5) * look.height * scaleY);
    node.tint = tint;
    const whole = this.painted.paint(look, wearing, moment, sharp, pictureOf);
    renderer.render({ container: this.holder, target: this.picture, clear: true, clearColor: [0, 0, 0, 0] });
    return whole;
  }

  /** Lets a sprite show it. Its place, turn and lean are up to whoever asks. */
  show(sprite: Sprite, mirroredX: boolean, mirroredY: boolean): void {
    const { look, room, picture } = this;
    sprite.texture = picture;
    sprite.anchor.set((look!.anchorX - 0.5) / room + 0.5, (look!.anchorY - 0.5) / room + 0.5);
    sprite.scale.set(mirroredX ? -1 : 1, mirroredY ? -1 : 1);
    sprite.tint = 0xffffff;
  }

  letGo(source: TextureSource): void { this.painted.letGo(source); }
  destroy(): void {
    this.painted.destroy();
    this.holder.destroy();
    this.picture.destroy(true);
  }
}
