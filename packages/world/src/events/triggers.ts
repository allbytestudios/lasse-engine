import { isFacing } from "@lasse-engine/core";
import { Area, type AnyNode } from "../nodes";
import { Walk } from "../walk";
import { fields, Trigger, triggerWith, type TriggerKind } from "./parts";
import type { Stage } from "./stage";

/** The player comes into the room, also by loading a saved game. It is known before the room can be seen. */
class Enter extends Trigger {
  listen(_: Stage, start: () => boolean) { start(); }
}

/** The conditions of the event become so while the player is in the room, or are so already when they come in. */
class Reached extends Trigger {
  listen(stage: Stage, start: () => boolean) {
    start();
    stage.on("changed", start);
  }
}

/** The player walks into an area, or is in it when the room begins. */
class WalkInto extends triggerWith({ area: fields.node }) {
  listen(stage: Stage, start: () => boolean) {
    const area = stage.find(this.area);
    if (!(area instanceof Area)) throw new Error(`"${this.area}" is a ${area.kind}, not an Area, so nobody can walk into it`);
    area.on("enter", (who) => { if (who === stage.world.player) start(); });
  }
}

/** The player stands near something, looks at it and presses a key. This comes before the scripts of the room. */
abstract class Near extends Trigger {
  protected abstract readonly what: string;
  protected abstract readonly looking: boolean;
  listen(stage: Stage, start: () => boolean) {
    const node = stage.find(this.what), reach = reachOf(node);
    if (!reach) throw new Error(`"${this.what}" needs an Area called "reach", so that the player can be near it`);
    stage.on("press", (action) => {
      const { player } = stage.world;
      if (action !== "use" || !player || node.removed || !reach.visitors.has(player)) return;
      if (!this.looking || isFacing(player.worldPosition, player.script(Walk).facing, node.worldPosition)) start();
    });
  }
}
const reachOf = (node: AnyNode) => (node instanceof Area ? node : node.children.find((child) => child instanceof Area && child.name === "reach") as Area | undefined);

class Use extends Near {
  static override readonly fields = { thing: fields.node, facing: fields.optional(fields.yesNo) };
  declare readonly thing: string;
  /** Whether they have to look at it. Default true. */
  declare readonly facing: boolean | undefined;
  protected get what() { return this.thing; }
  protected get looking() { return this.facing ?? true; }
}
class Talk extends Near {
  static override readonly fields = { who: fields.node };
  declare readonly who: string;
  protected get what() { return this.who; }
  protected get looking() { return true; }
}

/** A dialogue starts or ends, or something in it `does` this, such as an answer. */
class Dialogue extends triggerWith({ dialogue: fields.dialogue, moment: fields.optional(fields.choice("starts", "ends")), does: fields.optional(fields.text) }) {
  listen(stage: Stage, start: () => boolean) {
    const { dialogue, does, moment = "starts" } = this;
    stage.on("dialogue", (now) => { if (now.dialogue === dialogue && (does === undefined ? now.what === moment : now.what === "does" && now.does === does)) start(); });
  }
}

/** Only when a script asks for it: `world.events.call("name")`. */
export class Called extends Trigger {
  listen() {}
}

export const triggers = { enter: Enter, reached: Reached, walkInto: WalkInto, use: Use, talk: Talk, dialogue: Dialogue, called: Called } satisfies Record<string, TriggerKind>;
