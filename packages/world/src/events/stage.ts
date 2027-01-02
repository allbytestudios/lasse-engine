import type { Direction, Point } from "@lasse-engine/core";
import type { AnyNode, Node } from "../nodes";
import { Script } from "../script";
import { Camera } from "../nodes";
import type { OfferOptions } from "../offers";
import type { Steps, Wait } from "../stories";
import type { WalkOptions } from "../walk";
import type { Command } from "./parts";

/** Someone who can take part in an event. `Walk` is one. A script of a game's own is one too, if it has these. */
export interface Actor {
  facing: Direction;
  /** Distance per second. */
  speed: number;
  /** Goes to a place in the world. `then` hears whether they got there, and whether they were sent somewhere else meanwhile. */
  to(place: Point, options?: WalkOptions): () => void;
  face(direction: Direction): void;
  /** Whether they keep looking where they look at the end of an event. Otherwise they turn back to where they looked before it. */
  readonly stays?: boolean;
}
const isActor = (script: object): script is Actor => "facing" in script && "speed" in script && ["to", "face"].every((name) => typeof (script as Record<string, unknown>)[name] === "function");

/** For things that no script moves: they glide straight to where they should be. */
class Glide implements Actor {
  readonly stays = false;
  facing: Direction = "down";
  speed = 100;
  constructor(private readonly node: AnyNode, private readonly stage: Stage) {}
  face(direction: Direction): void { this.facing = direction; }
  to(place: Point, { speed = this.speed, then }: WalkOptions = {}): () => void {
    const { node, stage } = this, from = node.worldPosition, goal = stage.inside(node, place);
    return stage.tween(node, goal, Math.hypot(place.x - from.x, place.y - from.y) / speed, { curve: "even", then });
  }
}

/**
 * Where the events of a room happen: what commands and triggers use. The world puts one on each room, so whatever it has started ends with the room.
 * It says `press` before the scripts of the room hear it, `changed` when something else is remembered, and `dialogue` when one starts, ends or does something.
 */
export class Stage extends Script<Node, { press: string; changed: undefined; dialogue: { dialogue: string; what: "starts" | "ends" | "does"; does?: string } }> {
  /** Where the event leads, if it changes the room. That happens when it is over. */
  leadsTo: { room: string; at: string } | undefined;
  private readonly gliding = new Map<AnyNode, Actor>();
  /** Where everyone in this event looked before it. */
  private readonly before = new Map<Actor, Direction>();
  /** Whoever says the line whose commands run now. */
  speaker: AnyNode | undefined;
  /** A color over the whole room, such as at night or for a flash. Conversations are in front of it. */
  readonly screen = { color: "#000000", alpha: 0 };
  /** How the camera was before the event moved it. */
  private camera: { camera: Camera; follow: boolean; zoom: number; x: number; y: number } | undefined;
  private readonly going = new Set<(dt: number) => void>();
  private beside = 0;
  private waiting: (() => void) | undefined;

  override ready(): void { this.world.events.listen(this); }
  /** What sets off an event comes before the same thing's own use. */
  override offer(options: OfferOptions, first = false): () => void { return this.world.offers.add(this, options, first); }
  override update(dt: number): void { for (const go of [...this.going]) go(dt); }

  /** Calls `show` in every update for so many seconds, with how much of it is over, from 0 to 1. */
  during(seconds: number, show: (part: number) => void): Wait {
    return (then) => {
      let passed = 0;
      if (seconds === 0) return void (show(1), then());
      const go = (dt: number) => {
        const part = Math.min(1, (passed += dt) / seconds);
        if (part === 1) this.going.delete(go);
        show(part);
        if (part === 1) then();
      };
      this.going.add(go);
      return () => void this.going.delete(go);
    };
  }

  until(isSo: () => boolean): Wait {
    return (then) => {
      if (isSo()) return void then();
      const go = () => {
        if (!isSo()) return;
        this.going.delete(go);
        then();
      };
      this.going.add(go);
      return () => void this.going.delete(go);
    };
  }

  /** The camera, for an event that moves it. Afterwards it is as before. */
  takeCamera(): Camera {
    const { camera } = this.world;
    if (!camera) throw new Error(`${this.world.room} has no Camera`);
    this.camera ??= { camera, follow: camera.follow, zoom: camera.zoom, x: camera.x, y: camera.y };
    return camera;
  }

  /** Someone or something in the room. */
  find(name: string): AnyNode {
    const search = (node: AnyNode): AnyNode | undefined => {
      for (const child of node.children) {
        const found = child.name === name ? child : search(child);
        if (found) return found;
      }
      return undefined;
    };
    const found = name === "player" ? this.world.player : name === "speaker" ? this.speaker : search(this.node);
    if (!found) throw new Error(`there is no "${name}" in ${this.world.room}`);
    return found;
  }

  /** Someone who can walk and look around. After the event everyone but the player looks the way they did before. */
  actor(name: string): Actor {
    const node = this.find(name), own: Actor = (node.scripts as readonly object[]).find(isActor) ?? this.gliding.get(node) ?? new Glide(node, this);
    if (own instanceof Glide) this.gliding.set(node, own);
    if (node !== this.world.player && !own.stays && !this.before.has(own)) this.before.set(own, own.facing);
    return own;
  }

  /** Turns someone. */
  face(name: string, direction: Direction): void {
    this.actor(name).face(direction);
  }

  /** A place of a file as one in the world: `[x, y]` is measured in whatever `who` is in. */
  place(who: string | AnyNode, place: Point | string): Point {
    if (typeof place === "string") return this.find(place).worldPosition;
    const { parent } = typeof who === "string" ? this.find(who) : who;
    if (!parent) return place;
    const { x, y } = parent.worldPosition, size = parent.worldScale, turn = (parent.worldTurn * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
    return { x: x + (place.x * cos - place.y * sin) * size, y: y + (place.x * sin + place.y * cos) * size };
  }

  /** The other way around: a place in the world, measured in what a node is in. */
  inside(node: AnyNode, place: Point): Point {
    const { x, y } = node;
    node.worldPosition = place;
    const at = { x: node.x, y: node.y };
    [node.x, node.y] = [x, y];
    return at;
  }

  /** One after the other, each as it says whether the next one waits for it. */
  *play(commands: readonly Command[]): Steps {
    for (const command of commands) {
      if (command.sync) yield* command.run(this);
      else this.aside(command);
    }
  }

  /** All at once, until the last one is over. */
  together(commands: readonly Command[]): Wait {
    return commands.map((command) => (then: () => void) => this.story(() => command.run(this), { free: true, then }));
  }

  /** Until nobody is talking, so that the next one can. */
  *silence(): Steps {
    yield this.until(() => !this.world.talk.open);
  }

  /** Until everything is over that an event didn't wait for. */
  *rest(): Steps {
    if (this.beside > 0) yield (then) => void (this.waiting = then);
  }

  /** For the events: a new one begins, or the last one is over. */
  clean(): void {
    for (const [actor, direction] of this.before) actor.face(direction);
    this.before.clear();
    this.leadsTo = undefined;
    if (!this.camera) return;
    const { camera, ...before } = this.camera;
    if (!camera.removed) Object.assign(camera, before, { shift: { x: 0, y: 0 } });
    this.camera = undefined;
  }

  /** Without waiting for it. */
  aside(command: Command): void {
    this.beside++;
    this.story(() => command.run(this), { free: true, then: () => {
      if (--this.beside > 0) return;
      const { waiting } = this;
      this.waiting = undefined;
      waiting?.();
    } });
  }
}
