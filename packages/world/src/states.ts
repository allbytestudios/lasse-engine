import { changeNode } from "./build";
import { isSo, type Memory, type When } from "./facts";
import { FileError, list, object, only, type Values } from "./files";
import { AnimatedSprite, Sprite, type AnyNode } from "./nodes";
import type { World } from "./world";

/** How something is while the game remembers certain things: the same properties as the node itself, such as `x`, `visible` or settings of its scripts. */
export interface StateFile { when?: When; [property: string]: unknown }

interface Stateful {
  where: string;
  states: readonly { when: When | undefined; values: Values }[];
  /** What the states change, as it is without them. */
  usual: Values;
  /** Which one it is in, or -1 for none of them. Undefined until it is looked at for the first time. */
  now: number | undefined;
}

const plainOnes = ["x", "y", "scale", "turn", "alpha", "visible", "flipped", "tint", "active", "playing", "volume", "text", "called", "color", "background", "value", "most", "width", "height", "enabled"];

/**
 * People and things whose place or look follows from what the game remembers. Out of a node's `states` the first that fits counts; otherwise it is as in its file.
 * Nothing has to be put back by hand, and it doesn't matter how the game got there.
 */
export class States {
  private readonly all = new Map<AnyNode, Stateful>();

  constructor(private readonly world: World, private readonly memory: Memory) {}

  /** For `build`. The scene that another one is used in counts more than that one. */
  add(node: AnyNode, file: unknown, where: string): void {
    const states = list(file, `${where}, states`).map((state, i) => {
      const at = `${where}, state ${i + 1}`, { when, ...values } = object(state, at);
      only(values, [...plainOnes, "sheet", "cell", "play", "scripts"], at);
      if ("cell" in values && !("sheet" in values)) throw new FileError(at, "a cell needs its sheet next to it");
      return { when: when as When | undefined, values };
    });
    this.all.set(node, { where, states, usual: {}, now: undefined });
  }

  forget(node: AnyNode): void { this.all.delete(node); }

  /** Brings those that are new into their state, before anyone sees them. */
  begin(): void {
    for (const [node, one] of this.all) {
      if (one.now !== undefined) continue;
      this.learn(node, one);
      // Each is tried once, so that a mistake is found now and not when the story gets there.
      for (const i of one.states.keys()) this.change(node, one, i);
      this.change(node, one, this.fitting(one));
    }
  }

  /** Looks again. Someone who stays in the same state isn't touched, wherever they are by now. */
  update(): void {
    for (const [node, one] of this.all) {
      const next = this.fitting(one);
      if (one.now !== undefined && next !== one.now) this.change(node, one, next);
    }
  }

  private fitting({ states }: Stateful): number {
    return states.findIndex(({ when }) => isSo(when, this.memory));
  }

  private change(node: AnyNode, one: Stateful, to: number): void {
    const { usual, states, where } = one, { scripts: _, ...values } = states[to]?.values ?? {}, { scripts: __, ...before } = usual;
    const settings = scriptsIn(usual, where);
    for (const [name, own] of Object.entries(scriptsIn(states[to]?.values ?? {}, where))) settings[name] = { ...settings[name], ...own };
    changeNode(this.world, node, { ...before, ...values, scripts: settings }, to < 0 ? where : `${where}, state ${to + 1}`);
    one.now = to;
  }

  /** Notes how the node is without its states. */
  private learn(node: AnyNode, { states, usual, where }: Stateful): void {
    const settings: Record<string, Values> = {};
    for (const { values } of states) {
      for (const key of Object.keys(values)) {
        if (plainOnes.includes(key) && key in node) usual[key] = (node as unknown as Values)[key];
        else if (key === "sheet" && node instanceof Sprite) [usual.sheet, usual.cell] = [node.sheet, node.cell];
        else if (key === "play" && node instanceof AnimatedSprite) {
          if (node.animation === "") throw new FileError(where, "its states play something, so it needs a `play` of its own for when none of them fits");
          usual.play = node.animation;
        }
      }
      for (const [name, own] of Object.entries(scriptsIn(values, where))) {
        const script = node.scripts.find((one) => this.world.scriptName(one) === name) as Values | undefined;
        for (const key of Object.keys(own)) if (script && key in script) (settings[name] ??= {})[key] = script[key];
      }
    }
    if (Object.keys(settings).length > 0) usual.scripts = settings;
  }
}

const scriptsIn = (values: Values, where: string) => ({ ...(object(values.scripts ?? {}, `${where}, scripts`) as Record<string, Values>) });
