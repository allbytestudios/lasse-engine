import { directionOf } from "@lasse-engine/core";
import { Script, Sprite, type Character, type Node } from "@lasse-engine/world";

/** Someone to talk to. They turn to whoever stands in front of them, and ask something. */
export class Neighbour extends Script<Node, { answered: string }> {
  override ready(): void { this.offer({ does: "talk", then: (who) => this.ask(who) }); }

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
