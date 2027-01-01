import { isSo } from "../facts";
import type { World } from "../world";
import { conditionWith, fields, type Condition, type ConditionKind } from "./parts";

/** What the game remembers. In an event, `when` is the short way to write it. */
export class Facts extends conditionWith({ when: fields.when }) {
  isSo({ memory }: World) { return isSo(this.when, memory); }
}
/** Someone is in the room and can be seen. */
class Present extends conditionWith({ who: fields.node }) {
  isSo({ stage }: World) {
    try {
      const node = stage.find(this.who);
      return node.visible && node.alpha > 0;
    } catch {
      return false;
    }
  }
}
class Any extends conditionWith({ of: fields.conditions }) {
  isSo(world: World) { return this.of.some((one) => one.isSo(world)); }
}
class Not extends conditionWith({ of: fields.conditions }) {
  isSo(world: World) { return !allSo(this.of, world); }
}

export const allSo = (conditions: readonly Condition[], world: World): boolean => conditions.every((one) => one.isSo(world));
export const factsOf = (when: Facts["when"]): Condition => Object.assign(new Facts(), { when });
export const conditions = { facts: Facts, present: Present, any: Any, not: Not } satisfies Record<string, ConditionKind>;
