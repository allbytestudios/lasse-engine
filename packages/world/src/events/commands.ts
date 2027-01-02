import { directionOf } from "@lasse-engine/core";
import { AnimatedSprite, Sprite, type AnyNode } from "../nodes";
import type { Steps, Wait } from "../stories";
import { allSo, factsOf } from "./conditions";
import { commandWith, fields, type CommandKind } from "./parts";
import type { Stage } from "./stage";

const { optional } = fields, who = fields.node;
/** A value that is written in a text. */
const valueOf = (written: string) => (written === "true" ? true : written === "false" ? false : written !== "" && Number.isFinite(Number(written)) ? Number(written) : written);

/** In a text, the letters wait for it. */
export class Delay extends commandWith({ seconds: fields.seconds }) {
  static override readonly inText = (value: string) => ({ seconds: Number(value) });
  *run(): Steps { yield this.seconds; }
}
class Alpha extends commandWith({ who, to: fields.number }) {
  *run(stage: Stage): Steps { stage.find(this.who).alpha = this.to; }
}
class Visibility extends commandWith({ who, to: fields.yesNo }) {
  *run(stage: Stage): Steps { stage.find(this.who).visible = this.to; }
}
const fade = (stage: Stage, node: AnyNode, alpha: number, seconds: number): Wait => (then) => stage.tween(node, { alpha }, seconds, { curve: "even", then: () => then() });
class FadeIn extends commandWith({ who, seconds: fields.seconds }) {
  *run(stage: Stage): Steps {
    const node = stage.find(this.who);
    node.visible = true;
    yield fade(stage, node, 1, this.seconds * (1 - node.alpha));
  }
}
class FadeOut extends commandWith({ who, seconds: fields.seconds }) {
  *run(stage: Stage): Steps {
    const node = stage.find(this.who);
    yield fade(stage, node, 0, this.seconds * node.alpha);
  }
}
/** Is there at once. */
class Position extends commandWith({ who, to: fields.place }) {
  *run(stage: Stage): Steps { stage.find(this.who).worldPosition = stage.place(this.who, this.to); }
}
/** Goes there. With `through`, straight and through everything. Someone who can't get there is put there, so that whatever comes next still looks right. */
class MoveTo extends commandWith({ who, to: fields.place, speed: optional(fields.number), through: optional(fields.yesNo) }) {
  *run(stage: Stage): Steps {
    const { who, speed, through = false } = this, actor = stage.actor(who), node = stage.find(who), goal = stage.place(who, this.to);
    // Someone who was sent somewhere else meanwhile, or is gone, isn't put there.
    const arrived = yield (then) => actor.to(goal, { through, then: (arrived, replaced) => then(arrived || replaced === true), ...(speed !== undefined && { speed }) });
    if (arrived !== false) return;
    console.warn(`"${who}" can't walk to x ${goal.x}, y ${goal.y} in ${stage.world.room}, and is put there`);
    node.worldPosition = goal;
  }
}
class Speed extends commandWith({ who, to: fields.number }) {
  *run(stage: Stage): Steps { stage.actor(this.who).speed = this.to; }
}
class Face extends commandWith({ who, to: fields.direction }) {
  static override readonly inText = (to: string) => ({ to });
  *run(stage: Stage): Steps { stage.face(this.who, this.to); }
}
class FaceCharacter extends commandWith({ who, other: who }) {
  *run(stage: Stage): Steps {
    const from = stage.find(this.who).worldPosition, to = stage.find(this.other).worldPosition, direction = directionOf({ x: to.x - from.x, y: to.y - from.y });
    if (direction) stage.face(this.who, direction);
  }
}
/** Plays an animation of someone. It is waited for until it is over, unless it repeats. */
class Animation extends commandWith({ who, play: fields.text }) {
  static override readonly inText = (play: string) => ({ play });
  *run(stage: Stage): Steps {
    const node = stage.find(this.who), search = (one: AnyNode): AnimatedSprite | undefined => (one instanceof AnimatedSprite ? one : one.children.map(search).find(Boolean)), sprite = search(node);
    if (!sprite) throw new Error(`"${this.who}" has no AnimatedSprite`);
    sprite.play(this.play);
    const repeat = stage.world.project.animations?.[sprite.animations]?.[this.play]?.repeat;
    if (repeat === "once") yield (then) => sprite.once("end", () => then());
  }
}
/** Lines that are only in this event. */
class Dialogue extends commandWith({ lines: fields.lines, who: optional(fields.person), beside: optional(who) }) {
  *run(stage: Stage): Steps {
    const { world } = stage, { player } = world, other = this.beside === undefined ? [] : [stage.find(this.beside)];
    yield* stage.silence();
    yield (then) => stage.talk({ lines: this.lines.map((line) => world.dialogues.line(line, this.who)), beside: [...(player ? [player] : []), ...other], then });
  }
}
/** A dialogue of the project. */
class Speak extends commandWith({ dialogue: fields.dialogue, beside: optional(who) }) {
  *run(stage: Stage): Steps {
    const { player } = stage.world, other = this.beside === undefined ? [] : [stage.find(this.beside)];
    yield* stage.silence();
    yield (then) => stage.speak(this.dialogue, { beside: [...(player ? [player] : []), ...other], then }) ?? (then(), () => {});
  }
}
class Sound extends commandWith({ play: fields.sound, volume: optional(fields.number) }) {
  static override readonly inText = (play: string) => ({ play });
  *run({ world }: Stage): Steps { world.sound.play(this.play, { ...(this.volume !== undefined && { volume: this.volume }) }); }
}
/** Other music, or none without `play`. */
class Music extends commandWith({ play: optional(fields.sound), volume: optional(fields.number), fade: optional(fields.seconds) }) {
  static override readonly inText = (play: string) => (play === "" ? {} : { play });
  *run({ world: { sound } }: Stage): Steps {
    const { play, volume, fade } = this;
    if (play === undefined) sound.stopMusic({ ...(fade !== undefined && { fade }) });
    else sound.playMusic(play, { ...(volume !== undefined && { volume }), ...(fade !== undefined && { fade }) });
  }
}
/** At once, in the middle of the event. What belongs to its end is better in the event's own `remember`. */
class RememberNow extends commandWith({ facts: fields.remember }) {
  /** `@remember{met}`, `@remember{story=3}` or `@remember{coins+5}`. */
  static override readonly inText = (value: string) => {
    const [, name, sign, amount = ""] = /^([^+=]*)(?:([+=])(.*))?$/.exec(value)!;
    return { facts: { [name!.trim()]: sign === undefined ? true : sign === "+" ? { add: Number(amount) } : valueOf(amount.trim()) } };
  };
  *run({ world }: Stage): Steps { world.memory.remember(this.facts); }
}
class Together extends commandWith({ steps: fields.commands }) {
  *run(stage: Stage): Steps { yield stage.together(this.steps); }
}
class If extends commandWith({ when: optional(fields.when), conditions: optional(fields.conditions), then: fields.commands, else: optional(fields.commands) }) {
  *run(stage: Stage): Steps {
    const so = allSo([...(this.when ? [factsOf(this.when)] : []), ...(this.conditions ?? [])], stage.world);
    yield* stage.play(so ? this.then : (this.else ?? []));
  }
}
/** Jumps there, `height` up at the highest. */
class Jump extends commandWith({ who, to: fields.place, height: fields.number, seconds: optional(fields.seconds) }) {
  *run(stage: Stage): Steps {
    const node = stage.find(this.who), from = node.worldPosition, to = stage.place(this.who, this.to), { height, seconds = 0.6 } = this;
    yield stage.during(seconds, (part) => {
      if (!node.removed) node.worldPosition = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part - height * 4 * part * (1 - part) };
    });
  }
}
/** Changes numbers of something bit by bit: turning, growing, drifting, fading. */
class Change extends commandWith({ who, to: fields.numbers, seconds: fields.seconds, curve: optional(fields.choice("even", "slow-start", "slow-end", "smooth")) }) {
  *run(stage: Stage): Steps {
    const { to, seconds, curve = "smooth" } = this, node = stage.find(this.who);
    yield (then) => stage.tween(node, to as object, seconds, { curve, then: () => then() });
  }
}
/** Changes how much someone's picture has of an effect, such as white when they are hit. The picture can be anywhere in them. */
class Effect extends commandWith({ who, effect: fields.effect, from: optional(fields.number), to: fields.number, seconds: optional(fields.seconds), curve: optional(fields.choice("even", "slow-start", "slow-end", "smooth")) }) {
  *run(stage: Stage): Steps {
    const { effect, from, to, seconds = 0, curve = "even" } = this, search = (one: AnyNode): Sprite | undefined => (one instanceof Sprite && one.effects.includes(effect) ? one : one.children.map(search).find(Boolean)), sprite = search(stage.find(this.who));
    if (!sprite) throw new Error(`nothing in "${this.who}" has the effect "${effect}"`);
    const worn = sprite.effect(effect);
    if (from !== undefined) worn.amount = from;
    yield (then) => stage.tween(worn, { amount: to }, seconds, { curve, then: () => then() });
  }
}
/** Puts a scene of the project into the room, such as a picture or someone who wasn't there. The next commands find it by its name. */
class Add extends commandWith({ scene: fields.room, in: optional(who), at: optional(fields.place) }) {
  *run(stage: Stage): Steps {
    const made = stage.world.add(this.scene, this.in === undefined ? stage.node : stage.find(this.in));
    if (this.at !== undefined) made.worldPosition = stage.place(made, this.at);
  }
}
class Remove extends commandWith({ who }) {
  *run(stage: Stage): Steps { stage.find(this.who).remove(); }
}
/** Moves the camera to a place or someone, or zooms. To `player` it follows them again. When the event is over, the camera is as before. */
class MoveCamera extends commandWith({ to: optional(fields.place), zoom: optional(fields.number), seconds: optional(fields.seconds) }) {
  *run(stage: Stage): Steps {
    const camera = stage.takeCamera(), { to, seconds = 0 } = this, { center: from, zoom } = camera, size = this.zoom ?? zoom;
    if (!(size > 0)) throw new Error(`the camera can't zoom to ${size}`);
    const place = to === undefined ? undefined : () => stage.place(camera, to);
    if (place) camera.follow = false;
    yield stage.during(seconds, (part) => {
      const soft = part * part * (3 - 2 * part), goal = place?.();
      if (goal) camera.worldPosition = { x: from.x + (goal.x - from.x) * soft, y: from.y + (goal.y - from.y) * soft };
      camera.zoom = zoom + (size - zoom) * soft;
    });
    if (to === "player") camera.follow = true;
  }
}
class ShakeCamera extends commandWith({ seconds: fields.seconds, power: optional(fields.number) }) {
  static override readonly inText = (value: string) => ({ seconds: value === "" ? 0.5 : Number(value) });
  *run(stage: Stage): Steps {
    const camera = stage.takeCamera(), { seconds, power = 6 } = this;
    // Not by chance, so that it doesn't change anything else in the game.
    yield stage.during(seconds, (part) => {
      const now = part * seconds, left = power * (1 - part);
      camera.shift = { x: Math.sin(now * 71) * left, y: Math.cos(now * 53) * left };
    });
  }
}
/** One color over the room, as strong as `to` from 0 to 1. It stays until another one or the next room. */
class Tint extends commandWith({ to: fields.number, color: optional(fields.color), seconds: optional(fields.seconds) }) {
  *run(stage: Stage): Steps {
    const { screen } = stage, { alpha } = screen;
    if (this.color !== undefined) screen.color = this.color;
    yield stage.during(this.seconds ?? 0, (part) => void (screen.alpha = alpha + (this.to - alpha) * part));
  }
}
/** The whole room lights up and comes back. */
class Flash extends commandWith({ seconds: fields.seconds, color: optional(fields.color) }) {
  static override readonly inText = (value: string) => ({ seconds: value === "" ? 0.3 : Number(value) });
  *run(stage: Stage): Steps {
    const { screen } = stage, before = { ...screen };
    screen.color = this.color ?? "#ffffff";
    yield stage.during(this.seconds, (part) => void (screen.alpha = 1 - part));
    Object.assign(screen, before);
  }
}
/** The player goes to another room. It is always the last command, because an event belongs to one room. */
export class Scene extends commandWith({ room: fields.room, at: optional(fields.text) }) {
  *run(stage: Stage): Steps { stage.leadsTo = { room: this.room, at: this.at ?? "" }; }
}

export const commands = {
  delay: Delay, alpha: Alpha, visibility: Visibility, fadeIn: FadeIn, fadeOut: FadeOut, position: Position, moveTo: MoveTo, speed: Speed, face: Face, faceCharacter: FaceCharacter,
  animation: Animation, dialogue: Dialogue, speak: Speak, sound: Sound, music: Music,
  jump: Jump, change: Change, effect: Effect, add: Add, remove: Remove, moveCamera: MoveCamera, shakeCamera: ShakeCamera, tint: Tint, flash: Flash,
  remember: RememberNow, together: Together, if: If, scene: Scene,
} satisfies Record<string, CommandKind>;
