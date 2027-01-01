import { isFacing, type Direction } from "@lasse-engine/core";
import { Area, type AnyNode, type Character } from "./nodes";
import type { AnyScript } from "./script";
import { Walk } from "./walk";
import type { World } from "./world";

/** Something that the player can do at a place in the room. */
export interface OfferOptions {
  /** In a word or two, such as "open" or "talk". */
  does: string;
  /** `use`: the player stands in the area, looks at the thing and presses `use`. `enter`: walking into the area is enough. */
  by?: "use" | "enter";
  /** Default: the Area called `reach` in the thing, or the thing itself. */
  area?: Area;
  /** What it is about. Default: the node of the script. */
  thing?: AnyNode;
  /** Whether the player has to look at the thing, or exactly this way. Default true. */
  looking?: boolean | Direction;
  /** Whether it can be done now. A text says why not. It is asked again each time, so it must not change anything. */
  can?(): boolean | string;
  /** For `enter`: also for someone who was in the area from the start, such as when the room begins. */
  atStart?: boolean;
  /** Whether a player can know of it before it happens. Default true. */
  seen?: boolean | (() => boolean);
  then(who: Character): void;
}

export interface Offer extends Readonly<Required<Omit<OfferOptions, "can" | "seen" | "then">>> {
  readonly seen: boolean;
  readonly owner: AnyScript;
  /** True, or why not. */
  now(): true | string;
  /** Whether the player stands right for it. */
  readonly near: boolean;
}

interface Made extends Offer { first: boolean; then(who: Character): void; stop(): void }

/**
 * What can be done in the room. The `use` key, whoever plays by program, and a test all ask here, so they can't have different answers. Of several things that the
 * player could use, it is the nearest one. An event that waits for the same thing comes before it.
 */
export class Offers {
  private all: Made[] = [];

  constructor(private readonly world: World) {}

  /** For the scripts: see `Script.offer`. */
  add(owner: AnyScript, { does, by = "use", thing = owner.node, looking = true, seen = true, atStart = false, area = reachOf(thing), can = () => true, then }: OfferOptions, first = false): () => void {
    if (!area) throw new Error(`"${thing.name}" needs an Area called "reach", so that the player can be near it`);
    const { world } = this, listening = { stop: () => {} }, looks = (player: Character) => {
      const { facing } = player.script(Walk);
      return typeof looking === "string" ? facing === looking : !looking || isFacing(player.worldPosition, facing, thing.worldPosition);
    };
    const isNear = () => {
      const { player } = world;
      return player !== undefined && !area.removed && area.visitors.has(player) && (by === "enter" || looks(player));
    };
    const enter = (who: unknown) => { if (who === world.player && (atStart || area.walkedIn(who as Character)) && world.keysOf === "player" && offer.now() === true) this.take(offer); };
    const offer: Made = {
      owner, does, by, thing, looking, atStart, area, first, then,
      now: () => {
        const answer = can();
        return answer === true ? true : answer === false ? "not now" : answer;
      },
      get seen() { return typeof seen === "function" ? seen() : seen; },
      get near() { return isNear(); },
      stop: () => {
        this.all = this.all.filter((other) => other !== offer);
        listening.stop();
      },
    };
    this.all.push(offer);
    if (by === "enter") listening.stop = area.on("enter", enter);
    return offer.stop;
  }

  /** Everything in this room, whether it can be done now or not. */
  get here(): readonly Offer[] { return this.all.filter(({ thing, area }) => !thing.removed && !area.removed); }

  /** What a player can know of. Where an event is due at a thing, the key only does that, so the rest of the thing isn't in it. */
  get noticed(): readonly Offer[] {
    const here = (this.here as readonly Made[]).filter(({ seen }) => seen);
    return here.filter((offer) => offer.first || offer.by !== "use" || !here.some((other) => other.first && other.by === "use" && other.thing === offer.thing && other.now() === true));
  }

  /** What the `use` key would do now. */
  get next(): Offer | undefined { return this.pick(); }

  /** For the world: the player pressed `use`. Gives whether something came of it. */
  use(): boolean {
    const offer = this.pick();
    if (offer) this.take(offer);
    return offer !== undefined;
  }

  /** For the world: a script is gone. */
  forget(owner: AnyScript): void {
    for (const offer of this.all) if (offer.owner === owner) offer.stop();
  }

  private pick(): Made | undefined {
    const { player } = this.world;
    if (!player || this.world.keysOf !== "player") return undefined;
    const { x, y } = player.worldPosition, far = ({ thing }: Offer) => Math.hypot(thing.worldPosition.x - x, thing.worldPosition.y - y);
    const can = (this.here as readonly Made[]).filter((offer) => offer.by === "use" && offer.near && offer.now() === true);
    return can.sort((a, b) => Number(b.first) - Number(a.first) || far(a) - far(b))[0];
  }

  private take(offer: Made): void {
    const player = this.world.player!;
    this.world.emit("used", offer);
    offer.then(player);
  }
}

export const reachOf = (node: AnyNode): Area | undefined => (node instanceof Area ? node : node.children.find((child): child is Area => child instanceof Area && child.name === "reach"));
