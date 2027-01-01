import { Menu, Script, Text } from "@lasse-engine/world";

/** The menu of this small game. It opens with Escape or X, and the game stands still under it. */
export class Pause extends Script {
  override ready(): void {
    const main = this.node.find("main").script(Menu);
    main.on("choose", ({ name }) => (name === "found" ? this.found() : main.close()));
  }

  private found(): void {
    const list = this.node.find("list").script(Menu), chests = ["room/things/chest", "yard/things/chest"].filter((key) => this.world.memory.get(key));
    list.node.find("about", Text).text = chests.length === 0 ? "Open a chest first." : `${chests.length} of 2 chests`;
    list.fill([...chests.map((key) => ({ text: key.startsWith("room") ? "A shell" : "An old coin" })), { text: "Back", then: () => list.close() }]);
    list.open();
  }
}
