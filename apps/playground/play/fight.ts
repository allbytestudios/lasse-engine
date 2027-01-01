import { heldDirection } from "@lasse-engine/core";
import { Script, Sprite } from "@lasse-engine/world";
import { damageOf } from "./rules";

/** Loses health when someone taps it. */
export class Enemy extends Script {
  health = 20;
  armor = 0;
  private full = 1;

  override ready(): void {
    this.full = this.health;
    this.show();
    this.world.taps.on("tap", ({ x, y }) => {
      const me = this.node.worldPosition;
      if (Math.hypot(x - me.x, y - me.y) < 45) this.hit(7);
    });
  }

  private hit(strength: number): void {
    if (this.health === 0) return;
    this.health = Math.max(0, this.health - damageOf(strength, this.armor));
    console.log(`The bear has ${this.health} health left.`);
    this.show();
    if (this.health === 0) this.report("finished", "the fox has won");
  }

  private show(): void {
    this.node.find("bar", Sprite).stretchX = (8 * this.health) / this.full;
  }
}

/** Runs where the keys point. */
export class Runner extends Script {
  speed = 150;

  override update(dt: number): void {
    const { x, y } = heldDirection(this.world.keys as never);
    this.node.x += x * this.speed * dt;
    this.node.y += y * this.speed * dt;
  }
}
