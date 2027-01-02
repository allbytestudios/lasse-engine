import { Script, Text } from "@lasse-engine/world";

const SPEED = 200, EDGE = 215, GROUND = 75;

/** A fox that runs and jumps. It only asks for actions, so keys, a gamepad and two thumbs all work. */
export class Runner extends Script {
  private up = 0;
  private done = 0;

  override ready(): void {
    this.world.keys.on("press", (action) => { if (action === "jump") this.jump(); });
  }

  override update(dt: number): void {
    const { keys, touch } = this.world, fox = this.node.find("fox");
    fox.x = Math.max(-EDGE, Math.min(EDGE, fox.x + (Number(keys.isDown("right")) - Number(keys.isDown("left"))) * SPEED * dt));
    this.up = Math.max(0, this.up - dt);
    // Half a second up and down again.
    fox.y = GROUND - 320 * this.up * (0.5 - this.up) * 4;
    touch.useful("jump", this.onPatch);
  }

  private get onPatch(): boolean { return Math.abs(this.node.find("fox").x - this.node.find("patch").x) < 60; }

  private jump(): void {
    if (this.up > 0) return;
    this.up = 0.5;
    if (this.onPatch) this.node.find("count", Text).text = `Jumps on the patch: ${++this.done}`;
  }
}
