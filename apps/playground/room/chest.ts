import { isFacing } from "@lasse-engine/core";
import { Area, Script, Sprite, Walk, type Character, type Node } from "@lasse-engine/world";

/** Opens once, for someone who stands in front of it and faces it. */
export class Chest extends Script<Node, { opened: Character }> {
  /** Set this for a chest that is open from the start. */
  open = false;
  private stopListening = () => {};

  override ready(): void {
    // The game remembers it while the player is in another room.
    this.open ||= this.world.memory.get(this.key) === true;
    if (this.open) this.showOpen();
    this.stopListening = this.world.keys.on("press", (key) => key === "use" && this.use());
  }

  override removed(): void {
    this.stopListening();
  }

  private use(): void {
    if (this.open) return;
    for (const visitor of this.node.find("reach", Area).visitors) {
      if (!isFacing(visitor.worldPosition, visitor.script(Walk).facing, this.node.worldPosition)) continue;
      this.open = true;
      this.world.memory.set(this.key, true);
      this.showOpen();
      this.emit("opened", visitor);
      return;
    }
  }

  private showOpen(): void {
    this.node.find("picture", Sprite).show("chest-open");
  }
}
