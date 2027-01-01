import type { Controls } from "./controls";

/** Who the keys belong to. `player`: the player walks and uses things. `loading`: nobody, because the room is changing. Otherwise a story, a conversation, or a name that a script chose. */
export type Owner = "player" | "loading" | "story" | "talk" | (string & {});

interface Holder { name: Owner; press(action: string): void }

/** The keys, for a script that has taken them with `Script.takeKeys`. */
export interface Hold {
  /** Whether the keys are for it now. They aren't while something that came later has them, such as a conversation during a fight. */
  readonly active: boolean;
  isDown(action: string): boolean;
  /** Gives them back to whoever had them before. Once is enough. */
  release(): void;
}

/**
 * The one place that decides who the keys belong to. There is always exactly one owner: whoever took them last, and the player when nobody else has them.
 * Nobody has to switch anything off or on again, so a lock can't be forgotten.
 */
export class Control {
  private holders: Holder[] = [];
  /** Another number means that the keys have changed hands since. */
  private turn = 0;

  /** `first` hears a press before the scripts do, and says whether something came of it. Then they don't hear it. */
  constructor(private readonly controls: Controls, private readonly isLoading: () => boolean, private readonly first: (action: string) => boolean) {}

  /** Whether only menus are between the player and the keys, so that nothing is going on that has to end first. */
  get isCalm(): boolean { return !this.isLoading() && this.holders.every(({ name }) => name === "menu"); }

  get owner(): Owner { return this.isLoading() ? "loading" : (this.holders.at(-1)?.name ?? "player"); }

  /** Takes the keys. A story that begins during a conversation waits below it, because the conversation has to end first. Gives a function that gives them back. */
  take(name: Owner, press: (action: string) => void = () => {}): () => void {
    const holder: Holder = { name, press }, below = name === "story" && this.holders.at(-1)?.name === "talk";
    this.holders.splice(below ? -1 : this.holders.length, 0, holder);
    this.turn++;
    return () => {
      if (!this.holders.includes(holder)) return;
      this.holders = this.holders.filter((other) => other !== holder);
      this.turn++;
    };
  }

  /** For a script: see `Script.takeKeys`. */
  hold(name: string, press?: (action: string) => void): Hold {
    if (["player", "loading", "story", "talk", ""].includes(name)) throw new Error(`the keys can't be taken as "${name}", because the engine uses that name`);
    const release = this.take(name, press), holder = this.holders.at(-1)!;
    const isActive = () => !this.isLoading() && this.holders.at(-1) === holder;
    return { get active() { return isActive(); }, isDown: (action) => isActive() && this.controls.isDown(action), release };
  }

  /** For the world: what was pressed in this step. Once the keys change hands, the rest of it is for nobody: it was meant for what was there before. */
  press(actions: readonly string[]): void {
    const { turn } = this;
    for (const action of actions) {
      if (this.isLoading() || this.turn !== turn) return;
      const top = this.holders.at(-1);
      if (top) {
        top.press(action);
        continue;
      }
      if (!this.first(action) && this.turn === turn) this.controls.emit("press", action);
    }
  }

  /** For the world: what scripts hear while the player has the keys. As soon as one of them does something with a press, such as starting a conversation, the others don't hear it. */
  onPress(listener: (action: string) => void): () => void {
    return this.controls.on("press", (action) => { if (this.owner === "player") listener(action); });
  }
}
