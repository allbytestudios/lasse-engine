import type { Hold } from "./control";
import type { NodeFile } from "./files";
import { Button, Slider } from "./interface";
import { Node, type AnyNode } from "./nodes";
import { Script } from "./script";

/** One line of a menu that a script fills. */
export interface Item { text: string; /** Default: its number. */ name?: string; enabled?: boolean; /** What programs and screen readers call it, where the text doesn't say enough, such as `Fire, learned` for a picture. */ called?: string; /** What is on its button besides the text, such as a picture. Measured from its middle. */ children?: NodeFile[]; then?(): void }

/** So long a key is held until the choice moves by itself, and then so long for each. */
const FIRST = 0.35, NEXT = 0.09;
const DIRECTIONS = ["up", "down", "left", "right"] as const;
type Way = (typeof DIRECTIONS)[number];

/**
 * A menu: the buttons in its node, one of which is chosen. The arrows move the choice, `use` presses it, `cancel` closes the menu, and taps work too. While it is open the
 * game under it stands still. A menu can open another one, and then only that one hears the keys.
 *
 * `key` tells of every key that the menu has no use for: an arrow without a way, `cancel` when it doesn't close the menu, and all others.
 */
export class Menu extends Script<Node, { open: void; move: Button; choose: Button; refuse: Button; close: void; key: string }> {
  /** Whether it is open from the start. */
  opened = false;
  /** A key that opens it while the player walks, such as `cancel`. Empty is none. */
  opensWith = "";
  /** How many buttons are beside each other. With 0 the buttons stay where they are, and the arrows go to the nearest one that way. */
  columns = 1;
  /** Rows of different lengths: the names of the buttons in each, from top to bottom. The buttons stay where they are then. */
  lines: string[][] = [];
  /** Where an arrow goes from a button, by their names, in place of the usual way: `[["sell", "right", "pay"], ["sell", "down", ""]]`. With an empty name it goes nowhere, and `key` tells of it. */
  ways: [from: string, way: Way, to: string][] = [];
  /** Whether the arrows pass over buttons that are off. */
  skips = false;
  /** So many rows can be seen at once, and the rest comes when the choice gets there. With 0 all of them. Nodes called `before` and `after` show that there are more, and one called `pointer` goes to the lower right corner of the chosen button while this menu has the keys. */
  rows = 0;
  gap = 8;
  /** Between the rows, if that is different. Below 0 it is `gap`. */
  rowGap = -1;
  /** Whether the game under it stands still. */
  pauses = true;
  /** Whether `cancel` closes it. */
  closes = true;
  /** Whether the buttons of the menu under it can be tapped. This one closes then. */
  passes = false;
  /** What the buttons of `fill` look like, such as `{ "width": 220 }`. */
  look: NodeFile[] = [];

  private hold: Hold | undefined;
  private go: (() => void) | undefined;
  private at = 0;
  private top = 0;
  private readonly calls = new Map<Button, () => void>();
  private repeat: { way: Way; left: number } | undefined;

  /** Its buttons, in order. */
  get buttons(): Button[] { return this.node.children.filter((child): child is Button => child instanceof Button); }
  /** The one that `use` would press. */
  get chosen(): Button | undefined { return this.buttons[Math.min(this.at, this.buttons.length - 1)]; }
  get isOpen(): boolean { return this.hold !== undefined; }
  /** Whether it has the keys now, and not another menu or a conversation that came later. */
  get active(): boolean { return this.hold?.active ?? false; }

  override ready(): void {
    this.node.visible = false;
    if (this.opensWith) this.world.keys.on("press", (key) => { if (key === this.opensWith && !this.node.removed) this.open(); });
    if (this.opened) this.open();
  }

  /** Opens it. Nothing happens while the room changes, or during a conversation or a story. Says whether it is open. */
  open(): boolean {
    if (this.hold) return true;
    if (["loading", "talk", "story"].includes(this.world.keysOf)) return false;
    this.hold = this.takeKeys("menu", (key) => this.press(key));
    this.go = this.world.openMenu(this, this.pauses);
    this.node.visible = true;
    this.repeat = undefined;
    this.at = Math.max(0, Math.min(this.at, this.buttons.length - 1));
    if (!this.chosen?.enabled) this.at = Math.max(0, this.buttons.findIndex((button) => button.enabled));
    this.arrange();
    this.emit("open", undefined);
    return true;
  }

  /** Closes it, and every menu that was opened from it. */
  close(): void {
    if (!this.hold) return;
    this.end();
    if (!this.node.removed) this.node.visible = false;
    this.emit("close", undefined);
  }

  /** Makes its buttons from a list, in place of those it has. The choice stays at the same place. */
  fill(items: readonly Item[]): void {
    for (const button of this.buttons) button.remove();
    this.calls.clear();
    const [look = {}] = this.look;
    items.forEach(({ text, name = String(this.calls.size + 1), enabled = true, called, children, then = () => {} }) => {
      const button = this.world.make({ ...look, kind: "Button", name, text, enabled, ...(called !== undefined && { called }), ...(children && { children }) }, this.node) as Button;
      this.calls.set(button, then);
    });
    // The new buttons would be drawn over it.
    const pointer = this.node.children.find(({ name }) => name === "pointer"), file = pointer?.file;
    if (pointer && file) {
      pointer.remove();
      this.world.make(file, this.node);
    }
    this.at = Math.max(0, Math.min(this.at, items.length - 1));
    this.arrange();
  }

  /** Moves the choice to one of its buttons. */
  choose(button: Button): void {
    const at = this.buttons.indexOf(button);
    if (at < 0) throw new Error(`"${button.name}" isn't a button of the menu "${this.node.name}"`);
    const moved = at !== this.at;
    this.at = at;
    this.arrange();
    if (moved) this.emit("move", button);
  }

  /** Where an arrow goes from a button. Without a way there it is the same button. Rows and columns begin again at their other end. */
  next(from: Button, way: Way): Button {
    const back = way === "up" || way === "left", sideways = way === "left" || way === "right", step = back ? -1 : 1, can = (button: Button) => !this.skips || button.enabled, own = this.ways.find(([name, its]) => name === from.name && its === way)?.[2];
    if (own === "" || (sideways && from instanceof Slider)) return from;
    if (own !== undefined) return this.named(own);
    if (this.columns === 0 && this.lines.length === 0) {
      const { x, y } = from.worldPosition, far = (other: Button) => {
        const dx = other.worldPosition.x - x, dy = other.worldPosition.y - y, along = (sideways ? dx : dy) * step, aside = Math.abs(sideways ? dy : dx);
        return along > 1 && along >= aside * 0.5 ? along + aside * 2 : Infinity;
      };
      return this.buttons.filter((other) => can(other) && far(other) < Infinity).sort((a, b) => far(a) - far(b))[0] ?? from;
    }
    const grid = this.grid(), row = grid.findIndex((line) => line.includes(from)), line = grid[row];
    if (!line) return from;
    const column = line.indexOf(from), count = sideways ? line.length : grid.length;
    for (let i = 1; i < count; i++) {
      if (sideways) {
        const to = line[(column + step * i + count * i) % count]!;
        if (can(to)) return to;
        continue;
      }
      // A row can be shorter than this one.
      const other = grid[(row + step * i + count * i) % count]!, same = other[Math.min(column, other.length - 1)]!, to = can(same) ? same : other.find(can);
      if (to) return to;
    }
    return from;
  }

  /** The buttons as the arrows see them, row by row. */
  private grid(): Button[][] {
    const { buttons, columns, lines } = this;
    if (lines.length === 0) return Array.from({ length: Math.ceil(buttons.length / columns) }, (_, row) => buttons.slice(row * columns, (row + 1) * columns));
    return lines.map((names) => names.map((name) => this.named(name)));
  }

  private named(name: string): Button {
    const { buttons } = this, button = buttons.find((one) => one.name === name);
    if (!button) throw new Error(`the menu "${this.node.name}" has no button "${name}". There is ${buttons.map((one) => `"${one.name}"`).join(", ")}`);
    return button;
  }

  /** For the world: a button of it was pressed, with the keys or a tap. */
  pressed(button: Button, x?: number): void {
    this.choose(button);
    if (!button.enabled) return this.emit("refuse", button);
    button.press(x);
    this.emit("choose", button);
    this.calls.get(button)?.();
  }

  override update(dt: number): void {
    const pointer = this.node.children.find(({ name }) => name === "pointer");
    if (pointer) pointer.visible = this.active && this.chosen !== undefined;
    if (!this.active) return void (this.repeat = undefined);
    const way = DIRECTIONS.find((key) => this.hold!.isDown(key));
    if (!way || way !== this.repeat?.way) return void (this.repeat = way && { way, left: FIRST });
    this.repeat.left -= dt;
    if (this.repeat.left > 0) return;
    this.repeat.left += NEXT;
    this.move(way);
  }

  override removed(): void { this.end(); }

  private end(): void {
    const { hold, go } = this;
    this.hold = this.go = undefined;
    for (const button of this.buttons) button.chosen = false;
    go?.();
    hold?.release();
  }

  private press(key: string): void {
    const { chosen } = this;
    if (key === "cancel" && this.closes) this.close();
    else if (key === "use" && chosen) this.pressed(chosen);
    else if ((DIRECTIONS as readonly string[]).includes(key)) this.move(key as Way);
    else this.emit("key", key);
  }

  private move(way: Way): void {
    const { chosen } = this;
    if (chosen instanceof Slider && (way === "left" || way === "right")) return void (chosen.enabled ? chosen.move(way === "left" ? -1 : 1) : this.emit("refuse", chosen));
    const to = chosen && this.next(chosen, way);
    if (!to || to === chosen) this.emit("key", way);
    else this.choose(to);
  }

  /** Puts the buttons in their places, and shows which one is chosen. */
  private arrange(): void {
    const { buttons, columns, rows, gap, node } = this, below = this.rowGap < 0 ? gap : this.rowGap;
    if (columns > 0 && this.lines.length === 0) {
      const row = Math.floor(this.at / columns), all = Math.ceil(buttons.length / columns), seen = rows > 0 ? rows : all;
      this.top = Math.max(0, Math.min(Math.max(row - seen + 1, Math.min(this.top, row)), all - seen));
      buttons.forEach((button, i) => {
        const at = Math.floor(i / columns) - this.top;
        button.x = (i % columns) * (button.width + gap);
        button.y = at * (button.height + below);
        button.visible = at >= 0 && at < seen;
      });
      const more = (name: string, is: boolean) => { const mark: AnyNode | undefined = node.children.find((child) => child.name === name && !(child instanceof Button)); if (mark) mark.visible = is; };
      more("before", this.top > 0);
      more("after", this.top + seen < all);
    }
    buttons.forEach((button, i) => (button.chosen = this.isOpen && i === this.at));
    const pointer = node.children.find(({ name }) => name === "pointer"), { chosen } = this;
    if (pointer && (pointer.visible = chosen !== undefined && this.isOpen)) [pointer.x, pointer.y] = [chosen!.x + chosen!.width / 2, chosen!.y + chosen!.height / 2];
  }
}
