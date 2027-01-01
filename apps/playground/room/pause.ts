import { Menu, Script, Text } from "@lasse-engine/world";

/** The menu of this small game. It opens with Escape or X, and the game stands still under it. */
export class Pause extends Script {
  override ready(): void {
    const main = this.node.find("main").script(Menu);
    main.on("choose", ({ name }) => (name === "found" ? this.found() : name === "keys" ? this.keys() : main.close()));
  }

  private found(): void {
    const list = this.node.find("list").script(Menu), chests = ["room/things/chest", "yard/things/chest"].filter((key) => this.world.memory.get(key));
    list.node.find("about", Text).text = chests.length === 0 ? "Open a chest first." : `${chests.length} of 2 chests`;
    list.fill([...chests.map((key) => ({ text: key.startsWith("room") ? "A shell" : "An old coin" })), { text: "Back", then: () => list.close() }]);
    list.open();
  }

  /** Each line waits for a key and adds it. Another thing that had it loses it. */
  private keys(): void {
    const { keyMap } = this.world, list = this.node.find("list").script(Menu), about = list.node.find("about", Text);
    about.text = "Choose something, and then press a key.";
    const show = () => list.fill([...["up", "down", "left", "right", "use"].map((action) => ({ text: `${action}: ${keyMap.codes(action).at(-1)}`, then: () => {
      about.text = `Press a key for "${action}".`;
      this.nextKey((code) => {
        for (const other of keyMap.usedBy(code)) keyMap.set(other, keyMap.codes(other).filter((one) => one !== code));
        keyMap.set(action, [...keyMap.codes(action), code]);
        about.text = `${code} is for "${action}" now.`;
        show();
      });
    } })), { text: "As before", then: () => { keyMap.reset(); show(); } }, { text: "Back", then: () => list.close() }]);
    show();
    list.open();
  }
}
