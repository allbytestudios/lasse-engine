import type { NodeFile } from "./files";
import { Button, Text } from "./interface";
import { Menu } from "./menu";
import type { AnyNode } from "./nodes";
import { Script } from "./script";

/** Something in a line that can be chosen. `file` says what it is and how it looks. */
export interface Part { name: string; file: NodeFile; x: number; on?: boolean; then?(button: Button): void; made?(button: Button): void }
export interface Row { texts: NodeFile[]; parts: Part[] }

/**
 * What the ready-made pages have in common, such as `ControlsPage`: lines of texts and things to choose, which a `Menu` on the same node moves through, other words and looks, and questions in front of it.
 * The node is in the middle of the first line.
 */
export abstract class Page extends Script {
  /** Other words: `["title", "Steering"]`. What stands in { } is filled in. */
  words: string[][] = [];
  /** How the parts look, as in a scene file: `["button", { "frame": { "image": "key" }, "height": 34 }]`. */
  looks: [part: string, look: NodeFile][] = [];
  width = 720;
  gap = 6;
  /** So many lines are seen at once, and the others come when the choice gets there. With 0 all of them. Nodes called `before` and `after` show that there are more, and one called `pointer` goes to the chosen one. */
  rows = 0;

  protected menu!: Menu;
  private ask: AnyNode | undefined;
  #made: AnyNode[] = [];
  // Fields that begin with # aren't settings.
  #lines: { nodes: AnyNode[]; buttons: Button[] }[] = [];
  #top = 0;
  #high = 0;

  /** Its words and looks, as they are without others. */
  protected abstract readonly usual: { words: Readonly<Record<string, string>>; looks: Readonly<Record<string, NodeFile>> };
  protected abstract table(): Row[];

  override ready(): void {
    const { node, world } = this;
    for (const [what, all] of [["words", this.usual.words], ["looks", this.usual.looks]] as const) for (const [name] of this[what]) this.known(what, name, Object.keys(all));
    let menu = node.scripts.find((script): script is Menu => script instanceof Menu);
    if (!menu) world.attach(node, (menu = new Menu()));
    this.menu = menu;
    menu.on("open", () => this.show());
    menu.on("move", () => this.place());
  }

  get isOpen(): boolean { return this.menu.isOpen; }
  open(): boolean { return this.menu.open(); }
  close(): void { this.menu.close(); }

  protected known(what: string, name: unknown, all: readonly string[]): void {
    if (!all.includes(name as string)) throw new Error(`"${this.node.name}", ${what}: there is no ${JSON.stringify(name)}. There is ${all.map((one) => `"${one}"`).join(", ")}`);
  }
  protected look(part: string): NodeFile { return { ...this.usual.looks[part], ...this.looks.find(([name]) => name === part)?.[1] }; }
  protected say(word: string, more: Record<string, string> = {}): string {
    return (this.words.find(([name]) => name === word)?.[1] ?? this.usual.words[word]!).replace(/\{(\w+)\}/g, (all, name: string) => more[name] ?? all);
  }
  protected text(look: string, text: string, x: number, align = "left"): NodeFile { return { align, ...this.look(look), text, x }; }
  /** A line with one button in the middle. */
  protected line(name: string, text: string, then: () => void): Row { return { texts: [], parts: [{ name, file: { kind: "Button", ...this.look("button"), text }, x: 0, then }] }; }

  /** Makes the whole page anew. The choice stays. */
  protected show(): void {
    const { world, menu, node } = this, chosen = menu.chosen?.name;
    // Closing it first ends whatever it waits for.
    this.ask?.script(Menu).close();
    for (const one of this.ask ? [...this.#made, this.ask] : this.#made) if (!one.removed) one.remove();
    this.#made = [];
    const pointer = node.children.find(({ name }) => name === "pointer"), file = pointer?.file;
    this.#lines = this.table().map(({ texts, parts }) => {
      const words = texts.map((text) => world.make({ ...text, kind: "Text" }, node)), buttons = parts.map(({ name, file, x, on = true, then, made }) => {
        const button = world.make({ ...file, name, x, enabled: on }, node) as Button;
        if (then) button.on("tap", () => then(button));
        made?.(button);
        return button;
      });
      this.#made.push(...words, ...buttons);
      return { nodes: [...words, ...buttons], buttons };
    });
    this.#high = Math.max(...this.#lines.flatMap(({ buttons }) => buttons.map(({ height }) => height)));
    menu.lines = this.#lines.filter(({ buttons }) => buttons.length > 0).map(({ buttons }) => buttons.map(({ name }) => name));
    // What was made later is drawn later, and the pointer and the question belong in front.
    if (pointer && file) {
      pointer.remove();
      world.make(file, node);
    }
    this.ask = this.makeQuestion();
    const { buttons } = menu;
    menu.choose(buttons.find(({ name }) => name === chosen) ?? buttons.find(({ enabled }) => enabled)!);
    this.place();
  }

  /** Moves the choice to a thing on the page, if it is there. */
  protected goTo(name: string): void {
    const button = this.menu.buttons.find((one) => one.name === name);
    if (button) this.menu.choose(button);
    this.place();
  }

  /** Puts the lines that can be seen in their places. */
  private place(): void {
    const { rows, node, menu: { chosen } } = this, lines = this.#lines, high = this.#high + this.gap, seen = rows > 0 ? Math.min(rows, lines.length) : lines.length;
    const at = Math.max(0, lines.findIndex(({ buttons }) => buttons.includes(chosen!)));
    // Going up to the first line with something to choose also shows the title above it, and a heading comes with the line below it.
    const above = !lines.slice(0, at).some(({ buttons }) => buttons.length > 0) ? 0 : lines[at - 1]!.buttons.length === 0 ? at - 1 : at;
    this.#top = Math.max(0, Math.min(Math.max(at - seen + 1, Math.min(this.#top, above)), lines.length - seen));
    lines.forEach(({ nodes }, i) => {
      for (const one of nodes) {
        one.y = (i - this.#top) * high;
        one.visible = i >= this.#top && i < this.#top + seen;
      }
    });
    const named = (name: string) => node.children.find((child) => child.name === name), pointer = named("pointer");
    for (const [name, is] of [["before", this.#top > 0], ["after", this.#top + seen < lines.length]] as const) {
      const mark = named(name);
      if (mark) mark.visible = is;
    }
    if (pointer && chosen) [pointer.x, pointer.y] = [chosen.x + chosen.width / 2, chosen.y + chosen.height / 2];
    if (this.ask) this.ask.y = ((seen - 1) / 2) * high;
  }

  // ---- Questions, in front of the page ----

  private makeQuestion(): AnyNode {
    const answer = this.look("answer"), window = this.look("window"), high = Number(window.height);
    const made = this.world.make({ name: "ask", scripts: { Menu: { gap: 8, look: [answer] } }, children: [
      { ...window, kind: "Box", name: "window" },
      { ...this.look("question"), kind: "Text", name: "question", text: "", y: -high / 2 + 20, width: Number(window.width) - 40, down: true },
    ] }, this.node);
    // Its first button is in its middle, so that is where the lower half of the window begins.
    made.script(Menu).on("close", () => this.answered());
    return made;
  }

  /** A question was closed, with an answer or without one. */
  protected answered(): void {}

  protected question(text: string, answers: [text: string, on: boolean, then: () => void][]): void {
    const menu = this.ask!.script(Menu);
    this.ask!.find("question", Text).text = text;
    menu.fill([...answers.map(([text, enabled, then]) => ({ text, enabled, then: () => { menu.close(); then(); } })), { text: this.say("cancel"), name: "cancel", then: () => menu.close() }]);
    menu.open();
    menu.choose(menu.buttons.find(({ enabled }) => enabled)!);
  }
  protected closeQuestion(): void { this.ask?.script(Menu).close(); }
}

/** How the ready-made pages look without anything else. */
export const pageLooks = {
  button: { width: 260, height: 30, fontSize: 15 }, label: { fontSize: 16 }, group: { fontSize: 15, color: "#ffd166" }, title: { fontSize: 24 },
  window: { width: 400, height: 230, background: "#1c2436" }, question: { fontSize: 17 }, answer: { width: 200, height: 32, fontSize: 16 },
} satisfies Record<string, NodeFile>;
