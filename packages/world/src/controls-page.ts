import { deviceOf } from "@lasse-engine/core";
import type { NodeFile } from "./files";
import { Page, pageLooks, type Part, type Row } from "./page";

const SPECIAL: Record<string, string> = {
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Escape: "Esc", ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ControlLeft: "Left Ctrl", ControlRight: "Right Ctrl", AltLeft: "Left Alt", AltRight: "Right Alt",
  MouseLeft: "Left click", MouseMiddle: "Middle click", MouseRight: "Right click", PadSouth: "Lower button", PadEast: "Right button", PadWest: "Left button", PadNorth: "Upper button", PadSelect: "Select", PadStart: "Start",
};
const WAYS: Record<string, string> = { Up: "↑", Down: "↓", Left: "←", Right: "→" };
/** What a key or a button is called for a player, such as `E` for `KeyE`. The buttons of a gamepad have other letters on them from each maker, so they are named by their place. */
export function keyName(code: string): string {
  const [, place, way] = /^(Pad|Stick2?)(Up|Down|Left|Right)$/.exec(code) ?? [];
  if (way) return `${place === "Pad" ? "Cross" : place === "Stick" ? "Stick" : "Right stick"} ${WAYS[way]}`;
  return SPECIAL[code] ?? code.replace(/^(Key|Digit|Pad)(?=.)/, "").replace(/^Numpad/, "Number pad ").replace(/(?<=[a-z])(?=[A-Z])/g, " ");
}

const WORDS = {
  title: "Controls", keyboard: "Keyboard", pad: "Gamepad", add: "+", reset: "As at first", back: "Back", change: "Change", remove: "Remove", cancel: "Cancel", reassign: "Use it here", yes: "Yes",
  ask: "{key} for “{action}”", wait: "Press a key for “{action}”.", waitPad: "Press a button of the gamepad for “{action}”.", other: "That belongs in the other column.",
  taken: "{key} is already for “{other}”.", last: "{key} is the only one for “{other}”, so it has to stay there.", sure: "Everything as it was at first?",
  touch: "To choose keys, use a keyboard or a gamepad.", screen: "Controls on the screen: {is}", on: "on", off: "off", moving: "Move with the {is} thumb", left: "left", right: "right",
};
const looks: Record<string, NodeFile> = { ...pageLooks, key: { height: 30, fontSize: 15 } };
type Column = "keyboard" | "pad";
const columnOf = (code: string): Column => (deviceOf(code) === "pad" ? "pad" : "keyboard");

/**
 * A page on which a player chooses keys, buttons of a gamepad, and how a touch screen works. Open it with `open()`, or give the `Menu` on the same node an `opensWith`.
 * What is chosen goes into `world.keyMap` and `world.touch`, and no action ever stays without a key.
 */
export class ControlsPage extends Page {
  /** What is on the page, in this order: `["use", "Talk / use"]`. An entry with only one text, such as `["Combat"]`, is a heading. Without any, all actions are there by their names. */
  actions: string[][] = [];
  /** Pictures in place of names: `["PadSouth", "buttons", 3]`, with a sheet and its cell. */
  pictures: [code: string, sheet: string, cell?: number][] = [];

  protected readonly usual = { words: WORDS, looks };
  private stop = () => {};
  /** Whether keys or a gamepad were used. Without them there is nothing to choose for them. */
  #hasKeys = false;

  override ready(): void {
    super.ready();
    for (const [name, label] of this.actions) if (label !== undefined) this.known("actions", name, this.world.keyMap.actions);
  }

  override update(): void {
    if (!this.#hasKeys && this.isOpen && this.world.device !== "touch") this.show();
  }

  protected override answered(): void { this.stop(); }
  private get listed(): string[][] { return this.actions.length > 0 ? this.actions : this.world.keyMap.actions.map((name) => [name, name.charAt(0).toUpperCase() + name.slice(1)]); }
  private labelOf(action: string): string { return this.listed.find(([name, label]) => name === action && label !== undefined)?.[1] ?? action; }
  private codes(action: string, column: Column): string[] { return this.world.keyMap.codes(action).filter((code) => columnOf(code) === column); }

  protected override table(): Row[] {
    this.#hasKeys ||= this.world.device !== "touch";
    const { width, world: { touch } } = this, left = -width / 2, columns = { keyboard: left + width * 0.3, pad: left + width * 0.66 }, wide = { keyboard: width * 0.35, pad: width * 0.34 };
    const rows: Row[] = [{ texts: [this.text("title", this.say("title"), 0, "center")], parts: [] }], changes = (name: string, text: string, then: () => void) => rows.push(this.line(name, text, () => { then(); this.show(); }));
    if (this.#hasKeys) {
      rows.push({ texts: [this.text("group", this.say("keyboard"), columns.keyboard), this.text("group", this.say("pad"), columns.pad)], parts: [] });
      for (const [name = "", label] of this.listed) {
        if (label === undefined) rows.push({ texts: [this.text("group", name, left)], parts: [] });
        else rows.push({ texts: [this.text("label", label, left)], parts: (["keyboard", "pad"] as const).flatMap((column) => this.cells(name, column, columns[column], wide[column])) });
      }
    } else rows.push({ texts: [this.text("label", this.say("touch"), 0, "center")], parts: [] });
    if (touch.places) {
      changes("screen", this.say("screen", { is: this.say(touch.controls ? "on" : "off") }), () => (touch.controls = !touch.controls));
      if (touch.places.move.length > 0) changes("moving", this.say("moving", { is: this.say(touch.swapped ? "right" : "left") }), () => (touch.swapped = !touch.swapped));
    }
    rows.push(this.line("reset", this.say("reset"), () => this.question(this.say("sure"), [[this.say("yes"), true, () => { this.world.keyMap.reset(); touch.choose({}); this.show(); }]])));
    rows.push(this.line("back", this.say("back"), () => this.close()));
    return rows;
  }

  /** The keys of an action in one column, and a place for another one. */
  private cells(action: string, column: Column, from: number, room: number): Part[] {
    const codes = this.codes(action, column), look = this.look("key"), size = Number(look.fontSize), high = Number(look.height);
    const pictureOf = (code: string) => this.pictures.find(([known]) => known === code), textOf = (code: string) => (pictureOf(code) ? "" : keyName(code)), wide = (text: string, part: number) => Math.max(high * 0.85, (text.length * 0.62 + 1) * size * part);
    const all = (part: number) => [...codes.map(textOf), this.say("add")].reduce((sum, text) => sum + wide(text, part) + this.gap, 0);
    // With more keys than fit, all letters are smaller, and a key with one letter stays wide enough. Only when that isn't enough, everything is narrower.
    let part = 1;
    while (part > 0.5 && all(part) > room) part -= 0.05;
    const narrow = Math.min(1, room / all(part));
    let x = from;
    const cell = (name: string, text: string, called: string, on: boolean, then: () => void, children?: NodeFile[]): Part => {
      const width = wide(text, part) * narrow, made = { name, file: { ...look, fontSize: size * part, kind: "Button", text, called: `${this.labelOf(action)}: ${called}`, width, ...(children && { children }) }, x: x + width / 2, on, then };
      x += width + this.gap * narrow;
      return made;
    };
    return [...codes.map((code) => {
      const [, sheet, number = 0] = pictureOf(code) ?? [];
      return cell(`${action} ${code}`, textOf(code), keyName(code), !code.startsWith("Mouse"), () => this.about(action, code), sheet === undefined ? undefined : [{ kind: "Sprite", name: "picture", sheet, cell: number }]);
    }), cell(`${action} + ${column}`, this.say("add"), `${this.say("add")} (${this.say(column)})`, true, () => this.wait(action, column))];
  }

  private about(action: string, code: string): void {
    const column = columnOf(code);
    this.question(this.say("ask", { key: keyName(code), action: this.labelOf(action) }), [
      [this.say("change"), true, () => this.wait(action, column, code)],
      [this.say("remove"), this.codes(action, column).length > 1, () => this.put(action, this.world.keyMap.codes(action).filter((one) => one !== code))],
    ]);
  }

  /** Waits for a key for an action, in place of `old` if there is one. Escape and a tap on Cancel leave everything as it is, and so does waiting for long, for someone who only has a gamepad. */
  private wait(action: string, column: Column, old?: string, note = ""): void {
    const said = this.say(column === "pad" ? "waitPad" : "wait", { action: this.labelOf(action) });
    this.question(note ? `${note} ${said}` : said, []);
    const late = this.after(8, () => this.closeQuestion()), key = this.nextKey((code) => {
      late();
      if (code === "Escape") this.closeQuestion();
      else if (columnOf(code) !== column) this.wait(action, column, old, this.say("other"));
      else this.choose(action, code, old);
    });
    this.stop = () => { late(); key(); };
  }

  private choose(action: string, code: string, old: string | undefined): void {
    const { keyMap } = this.world, column = columnOf(code), mine = keyMap.codes(action);
    this.closeQuestion();
    if (mine.includes(code)) return;
    const others = keyMap.usedBy(code), put = () => this.put(action, old === undefined ? [...mine, code] : mine.map((one) => (one === old ? code : one)), code);
    if (others.length === 0) return put();
    const only = others.filter((other) => this.codes(other, column).length === 1), more = { key: keyName(code), action: this.labelOf(action) };
    const stays = only.length > 0 && old === undefined;
    this.question(this.say(stays ? "last" : "taken", { ...more, other: (stays ? only : others).map((other) => this.labelOf(other)).join(", ") }), [[this.say("reassign"), !stays, () => {
      // Who loses the last one gets the old one for it.
      for (const other of others) keyMap.set(other, keyMap.codes(other).flatMap((one) => (one !== code ? [one] : only.includes(other) ? [old!] : [])));
      put();
    }]]);
  }

  private put(action: string, codes: readonly string[], now?: string): void {
    this.world.keyMap.set(action, codes);
    this.show();
    this.goTo(`${action} ${now ?? codes.find((code) => !code.startsWith("Mouse"))}`);
  }
}
