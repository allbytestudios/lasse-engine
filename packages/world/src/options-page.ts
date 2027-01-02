import type { NodeFile } from "./files";
import { Check, Slider } from "./interface";
import { Page, pageLooks, type Row } from "./page";
import type { SoundGroup } from "./sounds";

const looks: Record<string, NodeFile> = { ...pageLooks, slider: { width: 200, height: 22, fontSize: 15 }, check: { width: 26, height: 26 } };
const KINDS = ["volume", "fullscreen", "check", "button"];

/**
 * A page for the player's preferences. `lines` says what is on it:
 * `["volume", "music", "Music volume"]`, `["fullscreen", "Fullscreen"]`, `["check", "fastFights", "Faster fights"]` for one of the game's own, `["button", "controls", "Controls"]`, which the `Menu` on this
 * node tells of with `choose`, and `["Sound"]`, which is a heading. Fullscreen is only there where it is possible.
 */
export class OptionsPage extends Page {
  lines: string[][] = [];
  /** What one step of a volume is. */
  step = 0.05;
  /** A sound that is heard when a volume has changed. */
  sound = "";
  override width = 460;

  protected readonly usual = { words: { title: "Options", back: "Back", cancel: "Cancel" }, looks };
  /** What is on the page, each with what it should show. */
  private readonly shown = new Map<Slider | Check, () => number | boolean>();
  readonly #offs: (() => void)[] = [];

  override ready(): void {
    super.ready();
    for (const line of this.lines) {
      if (line.length === 1) continue;
      this.known("lines", line[0], KINDS);
      if (line[0] === "check" && typeof this.world.preferences.get(line[1]!) !== "boolean") throw new Error(`"${this.node.name}", lines: "${line[1]}" can't be checked, because it isn't true or false`);
      if (line[0] === "volume") this.world.preferences.volume(line[1] as SoundGroup);
    }
    // They may change elsewhere, and a browser leaves fullscreen by itself.
    this.#offs.push(this.world.preferences.on("change", () => this.follow()), this.world.fullscreen.on("change", () => this.follow()));
  }
  override removed(): void { for (const off of this.#offs) off(); }

  private follow(): void {
    for (const [one, is] of this.shown) {
      if (one.removed) this.shown.delete(one);
      else if (one instanceof Slider) one.value = is() as number;
      else one.checked = is() as boolean;
    }
  }

  protected override table(): Row[] {
    const { width, world: { preferences, fullscreen } } = this, left = -width / 2, slider = this.look("slider"), check = this.look("check");
    const box = (name: string, label: string, is: () => boolean, set: (on: boolean) => void): Row => ({ texts: [this.text("label", label, left)], parts: [{
      name, file: { ...check, kind: "Check", text: label, checked: is() }, x: width / 2 - Number(check.width) / 2, made: (button) => {
        const made = button as Check;
        this.shown.set(made, is);
        // It shows how things are, and not what was asked for.
        made.on("change", () => { set(made.checked); made.checked = is(); });
      },
    }] });
    const rows: Row[] = [{ texts: [this.text("title", this.say("title"), 0, "center")], parts: [] }];
    for (const [kind = "", name = "", label = name] of this.lines) {
      if (name === "") rows.push({ texts: [this.text("group", kind, left)], parts: [] });
      else if (kind === "volume") {
        const group = name as SoundGroup, room = Number(slider.fontSize) * 3.2;
        rows.push({ texts: [this.text("label", label, left)], parts: [{
          name, file: { ...slider, kind: "Slider", text: label, from: 0, to: 1, step: this.step, value: preferences.volume(group), shows: "percent" }, x: width / 2 - room - Number(slider.width) / 2, made: (button) => {
            const made = button as Slider;
            this.shown.set(made, () => preferences.volume(group));
            made.on("change", () => {
              preferences.setVolume(group, made.value);
              if (this.sound) this.world.sound.play(this.sound);
            });
          },
        }] });
      } else if (kind === "fullscreen") {
        if (fullscreen.can) rows.push(box("fullscreen", name, () => fullscreen.is, (on) => fullscreen.set(on)));
      } else if (kind === "check") rows.push(box(name, label, () => preferences.get<boolean>(name), (on) => preferences.set(name, on)));
      else rows.push(this.line(name, label, () => {}));
    }
    rows.push(this.line("back", this.say("back"), () => this.close()));
    return rows;
  }
}
