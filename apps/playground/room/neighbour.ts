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
    const beside = [visitor, this.node], who = "Robin", choices = ["Yes, please", "No, thank you"];
    this.talk({
      who, portrait: "neighbour", beside, choices, lines: ["Good morning! I'm watering the plants while everyone is away.", "Would you like a cup of tea?"],
      then: (choice) => {
        this.talk({ who, portrait: choice === 0 ? "neighbourHappy" : "neighbour", beside, lines: [choice === 0 ? "I'll put the kettle on." : "Maybe later, then."], then: () => this.show(18) });
        this.emit("answered", choices[choice!]!);
      },
    });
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
