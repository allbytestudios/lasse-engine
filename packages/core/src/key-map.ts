/** The codes of keys and buttons for each thing a player can do. */
export type Codes = Readonly<Record<string, readonly string[]>>;

/** What someone plays with. The mouse goes with the keyboard. */
export type Device = "keyboard" | "pad" | "touch";

export const deviceOf = (code: string): Device => (/^(Pad|Stick)/.test(code) ? "pad" : "keyboard");

/** Which keys and buttons do what. It starts with the usual ones, and a player can choose others while the game runs. */
export class KeyMap {
  private own = new Map<string, readonly string[]>();

  constructor(readonly usual: Codes, chosen: unknown = {}) { this.choose(chosen); }

  get actions(): string[] { return Object.keys(this.usual); }

  /** All keys and buttons for something, such as `["KeyE", "PadDown"]`. */
  codes(action: string): readonly string[] { return this.own.get(action) ?? (Object.hasOwn(this.usual, action) ? this.usual[action]! : []); }

  /** Gives something these keys and buttons, in place of those it had. Others that use the same ones keep them: `usedBy` tells. */
  set(action: string, codes: readonly string[]): void {
    if (!this.actions.includes(action)) throw new Error(`there is no key for "${action}". There is ${this.actions.map((known) => `"${known}"`).join(", ")}`);
    const now = [...new Set(codes)], usual = this.usual[action]!;
    if (now.length === usual.length && now.every((code, i) => code === usual[i])) this.own.delete(action);
    else this.own.set(action, now);
  }

  /** What a key or button does now. */
  usedBy(code: string): string[] { return this.actions.filter((action) => this.codes(action).includes(code)); }

  /** Back to the usual ones. */
  reset(): void { this.own.clear(); }

  /** Only what differs from the usual ones, as plain data to keep. */
  get chosen(): Record<string, string[]> { return Object.fromEntries([...this.own].map(([action, codes]) => [action, [...codes]])); }

  /** Takes what `chosen` gave, in place of all that was chosen. It may come from an older version of the game, so what doesn't fit is left out. */
  choose(chosen: unknown): void {
    this.reset();
    for (const [action, codes] of Object.entries(typeof chosen === "object" && chosen !== null ? chosen : {})) {
      if (this.actions.includes(action) && Array.isArray(codes) && codes.every((code) => typeof code === "string")) this.set(action, codes as string[]);
    }
  }
}
