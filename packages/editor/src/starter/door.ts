import { heldDirection, stepToward, type Direction, type Point } from "@lasse-engine/core";
import { Area, Script, Walk, type AnyNode, type Character, type Node } from "@lasse-engine/world";

/**
 * A script to start from, not a part of the engine: it only uses what every script can use. Leads to another room. It needs an Area called `entry`, where someone walks in. With an Area called `near`, the node `picture` only shows while someone is there,
 * such as a door that opens. Whoever comes back through it stands in front of it.
 */
export class Door extends Script<Node, { through: string }> {
  /** The scene behind it. Without one it stays closed. */
  to = "";
  /** The door in that scene where they come out, with the names that lead to it: `things/door`. */
  at = "";
  /** Which way someone looks who comes out of this door, and how far in front of it they stand. */
  facing: Direction = "down";
  distance = 40;
  /** Two doors can be on the same side of their rooms. Someone who still holds the key they came with would walk straight back, so the door waits until they let go. */
  private holding = false;

  override ready(): void {
    // Offered, so that a program that plays knows of it too. Someone who starts in the door has to step out of it first.
    this.offer({
      does: this.to === "" ? "go through" : `go to ${this.to}`, by: "enter", area: this.node.find("entry", Area),
      can: () => (this.to === "" ? "it leads nowhere yet" : !this.holding || "the key from the way here is still held"),
      then: (who) => {
        this.emit("through", this.to);
        this.world.go(this.to, { at: this.at, who });
      },
    });
    const inside = (name: string): AnyNode | undefined => this.node.children.find((child) => child.name === name);
    const near = inside("near"), picture = inside("picture");
    if (!(near instanceof Area) || !picture) return;
    picture.visible = false;
    near.on("enter", () => (picture.visible = true));
    near.on("leave", () => (picture.visible = near.visitors.size > 0));
  }

  override update(): void {
    this.holding &&= isMoving(heldDirection(this.world.keys));
  }

  override arrive(who: Character): void {
    this.holding = true;
    const { x, y } = this.node.worldPosition, step = stepToward(this.facing), distance = this.distance * this.node.worldScale;
    who.worldPosition = { x: x + step.x * distance, y: y + step.y * distance };
    const walk = walkOf(who);
    if (walk) walk.facing = this.facing;
  }
}

const walkOf = (who: Character) => who.scripts.find((script): script is Walk => script instanceof Walk);
const isMoving = ({ x, y }: Point) => x !== 0 || y !== 0;
