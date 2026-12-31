import { directionOf, isFacing } from "@lasse-engine/core";
import { Area, Script, Sprite, Walk, type Character, type Node } from "@lasse-engine/world";

/** Someone to talk to. They turn to whoever stands in front of them, and ask something. */
export class Neighbour extends Script<Node, { answered: string }> {
  private stopListening = () => {};

  override ready(): void {
    this.stopListening = this.world.keys.on("press", (key) => key === "use" && this.use());
  }

  override removed(): void {
    this.stopListening();
  }

  private use(): void {
    // Someone nearer may have heard it first.
    if (this.world.talk.open) return;
    const { worldPosition } = this.node;
    const visitor = [...this.node.find("reach", Area).visitors].find((who) => isFacing(who.worldPosition, who.script(Walk).facing, worldPosition));
    if (visitor) this.ask(visitor);
  }

  private ask(visitor: Character): void {
    this.lookAt(visitor);
    // What Robin says is in the project file.
    this.speak("robin", { beside: [visitor, this.node], does: (what) => this.emit("answered", what), then: () => this.show(18) });
  }

  private lookAt({ worldPosition: { x, y } }: Node): void {
    const { worldPosition: here } = this.node, way = directionOf({ x: x - here.x, y: y - here.y }) ?? "down";
    if (way === "up" || way === "down") this.show(way === "up" ? 24 : 18);
    else this.show(30, way.toLowerCase().endsWith("left"));
  }

  private show(cell: number, flipped = false): void {
    const picture = this.node.find("picture", Sprite);
    picture.show("person", cell);
    picture.flipped = flipped;
  }
}
