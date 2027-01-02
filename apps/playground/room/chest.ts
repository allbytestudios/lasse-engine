import { Particles, Script, Sprite, type Character, type Node } from "@lasse-engine/world";

/** Opens once, for someone who stands in front of it and faces it. */
export class Chest extends Script<Node, { opened: Character }> {
  /** Set this for a chest that is open from the start. */
  open = false;

  override ready(): void {
    // The game remembers it while the player is in another room.
    this.open ||= this.world.memory.get(this.key) === true;
    if (this.open) this.showOpen();
    this.offer({ does: "open", can: () => !this.open || "it is open already", then: (who) => this.opens(who) });
  }

  private opens(who: Character): void {
    this.open = true;
    this.world.memory.set(this.key, true);
    this.showOpen();
    const glint = this.node.find("picture", Sprite).effect("glint");
    glint.amount = 1;
    this.tween(glint, { amount: 0 }, 0.6, { curve: "slow-end" });
    this.node.find("sparks", Particles).burst(16);
    this.emit("opened", who);
  }

  private showOpen(): void {
    this.node.find("picture", Sprite).show("chest-open");
  }
}
