import { expect, describe, it } from "vitest";
import type { NodeFile } from "./files";
import { Button } from "./interface";
import { Menu } from "./menu";
import { Play } from "./play";
import { Script } from "./script";

class Clock extends Script { steps = 0; seconds = 0; override ready() { this.every(0.1, () => this.seconds++); } override update() { this.steps++; } }
/** A game that fills its menu, opens another one from it and talks. */
class Bag extends Script {
  used: string[] = [];
  override ready() {
    const menu = this.node.script(Menu), sure = this.node.find("sure").script(Menu);
    menu.on("open", () => menu.fill([..."ABCDE"].map((text) => ({ text, enabled: text !== "B", then: () => { this.used.push(text); if (text === "C") sure.open(); if (text === "D") this.talk({ lines: ["Nothing."] }); } }))));
    menu.on("refuse", ({ text }) => this.used.push(`not ${text}`));
  }
}
const buttons = (...names: string[]): NodeFile[] => names.map((name) => ({ kind: "Button", name, text: name, width: 100, height: 20 }));
const bag: NodeFile = { name: "bag", x: 10, y: 10, scripts: { Menu: { opensWith: "cancel", rows: 3, look: [{ width: 100, height: 20 }] }, Bag: {} }, children: [
  { kind: "Box", name: "back", width: 120, height: 200, round: 0 }, { kind: "Text", name: "after", text: "more" },
  { name: "sure", x: 200, scripts: { Menu: {} }, children: buttons("Yes", "No") }] };
const open = (children: NodeFile[]) => Play.start({ project: { sheets: {}, scenes: { start: { children } } }, scripts: { Menu, Clock, Bag }, start: "start", screen: { width: 800, height: 600 }, actions: ["up", "down", "left", "right", "use", "cancel"] });

describe("a menu", () => {
  it("opens, moves, scrolls, refuses and closes with the keys, while the game under it stands still", async () => {
    const play = await open([{ name: "clock", scripts: { Clock: {} } }, bag]), { world } = play, clock = world.root.find("clock").script(Clock), menu = world.root.find("bag").script(Menu), used = world.root.find("bag").script(Bag).used;
    play.wait(0.5);
    expect([world.keysOf, world.root.find("bag").visible]).toEqual(["player", false]);
    play.press("cancel");
    const before = [clock.steps, clock.seconds, world.time];
    play.wait(1);
    expect([clock.steps, clock.seconds, world.time]).toEqual(before);
    expect([world.keysOf, menu.chosen!.text, menu.buttons.map((button) => button.visible)]).toEqual(["menu", "A", [true, true, true, false, false]]);
    play.press("down"); play.press("use");
    expect([used, menu.isOpen]).toEqual([["not B"], true]);
    play.press("down"); play.press("down");
    expect([menu.chosen!.text, menu.buttons.map((button) => button.visible), world.root.find("bag/after").visible]).toEqual(["D", [false, true, true, true, false], true]);
    play.press("down");
    expect(world.root.find("bag/after").visible).toBe(false);
    play.press("down");
    expect(menu.chosen!.text).toBe("A");
    play.press("cancel");
    expect([menu.isOpen, world.keysOf, menu.buttons.some((button) => button.chosen)]).toEqual([false, "player", false]);
    play.wait(0.2);
    expect(clock.steps).toBeGreaterThan(before[0]!);
  });

  it("says in words what is only a picture", async () => {
    const play = await open([bag]), menu = play.world.root.find("bag").script(Menu);
    play.press("cancel");
    menu.fill([{ text: "", name: "fire", called: "Fire, learned" }, { text: "Ice" }]);
    expect(play.look().menu!.items.map(({ button }) => button)).toEqual(["Fire, learned", "Ice"]);
  });

  it("repeats a key that is held", async () => {
    const play = await open([{ name: "menu", scripts: { Menu: { opened: true } }, children: buttons(..."abcdefghijkl") }]), menu = play.world.root.find("menu").script(Menu);
    play.hold("down", 0.3);
    expect(menu.chosen!.text).toBe("b");
    play.wait(0.1);
    play.hold("down", 0.7);
    expect("efgh").toContain(menu.chosen!.text);
  });

  it("gives the keys to the one on top, and takes the others along when it closes", async () => {
    const play = await open([bag]), { world } = play, menu = world.root.find("bag").script(Menu), sure = world.root.find("bag/sure").script(Menu);
    play.press("cancel"); play.press("down"); play.press("down"); play.press("use");
    expect([world.menu, play.look().menu]).toEqual([sure, { menu: "bag/sure", items: [{ button: "Yes", name: "Yes", on: true, chosen: true }, { button: "No", name: "No", on: true, chosen: false }] }]);
    // What is under it doesn't hear a tap.
    expect(() => play.tapOn("A")).toThrow('the menu "sure" is open');
    play.tapOn("No");
    expect(sure.chosen!.text).toBe("No");
    menu.close();
    expect([sure.isOpen, world.keysOf]).toEqual([false, "player"]);
    play.press("cancel");
    menu.node.remove();
    expect(world.keysOf).toBe("player");
  });

  it("waits for a conversation that begins in it, can't open during one, and lets the game be saved", async () => {
    const hero: NodeFile = { name: "other", scripts: {} };
    const play = await open([bag, hero]), { world } = play, menu = world.root.find("bag").script(Menu);
    play.press("cancel"); play.press("down"); play.press("down"); play.press("down"); play.press("use");
    expect([world.keysOf, menu.active, menu.isOpen]).toEqual(["talk", false, true]);
    for (let i = 0; i < 5 && world.talk.open; i++) play.press("use");
    expect([world.keysOf, menu.chosen!.text]).toEqual(["menu", "D"]);
    play.press("cancel");
    menu.talk({ lines: ["Hm."] });
    expect(menu.open()).toBe(false);
  });

  it("goes in rows and columns, and to the nearest one when the buttons have their own places", async () => {
    const at = (name: string, x: number, y: number): NodeFile => ({ kind: "Button", name, text: name, x, y });
    const play = await open([{ name: "grid", scripts: { Menu: { opened: true, columns: 3 } }, children: buttons(..."abcdefgh") }]), grid = play.world.root.find("grid").script(Menu);
    const go = (menu: Menu, from: string, ...ways: ("up" | "down" | "left" | "right")[]) => ways.reduce((button, way) => menu.next(button, way), menu.node.find(from, Button)).name;
    expect([go(grid, "a", "left"), go(grid, "a", "down", "down", "down"), go(grid, "c", "up"), go(grid, "h", "right")]).toEqual(["c", "a", "h", "g"]);
    const main = await open([{ name: "main", scripts: { Menu: { opened: true, skips: true, lines: [["a"], ["b", "c"], ["d"], ["e", "f"]] } }, children: buttons(..."abcdef").map((button) => ({ ...button, enabled: !"d".includes(button.name!) })) }]), lines = main.world.root.find("main").script(Menu);
    expect([go(lines, "c", "down"), go(lines, "b", "down", "down"), go(lines, "a", "up"), go(lines, "e", "left"), go(lines, "a", "right"), lines.node.find("f", Button).x]).toEqual(["f", "a", "e", "f", "a", 0]);
    const free = await open([{ name: "free", scripts: { Menu: { opened: true, columns: 0 } }, children: [at("top", 0, 0), at("left", -100, 80), at("right", 100, 80), at("low", 0, 200)] }]), menu = free.world.root.find("free").script(Menu);
    expect([go(menu, "left", "right"), go(menu, "low", "up", "up"), go(menu, "top", "up"), menu.node.find("low", Button).y]).toEqual(["right", "top", "top", 200]);
  });

  it("has a pointer that goes to the chosen button, is drawn over the lines, and is only where the keys are", async () => {
    const filled: NodeFile = { ...bag, children: [{ name: "pointer" }, ...bag.children!] }, play = await open([filled]), node = play.world.root.find("bag"), pointer = () => node.find("pointer");
    play.press("cancel");
    play.press("down");
    expect([pointer().x, pointer().y, pointer().visible, node.children.at(-1)!.name]).toEqual([50, 38, true, "pointer"]);
    play.press("down");
    play.press("use");
    play.wait(0.1);
    expect(pointer().visible).toBe(false);
    play.press("cancel");
    play.wait(0.1);
    expect([pointer().visible, node.children.filter(({ name }) => name === "pointer").length]).toEqual([true, 1]);
  });

  it("has ways of its own, tells of keys it has no use for, and lets taps through to the menu under it", async () => {
    const play = await open([{ name: "shop", scripts: { Menu: { opened: true, closes: false, lines: [["Buy", "Sell"], ["Pay"]], ways: [["Buy", "down", ""], ["Sell", "right", "Pay"], ["Pay", "left", ""]] } }, children: [
      { kind: "Button", name: "Buy", text: "Buy", x: 0, y: -100 }, { kind: "Button", name: "Sell", text: "Sell", x: 200, y: -100 }, { kind: "Button", name: "Pay", text: "Pay", x: 300, y: 100 },
      { name: "list", scripts: { Menu: { passes: true } }, children: buttons("Tea", "Salt") },
    ] }]), shop = play.world.root.find("shop").script(Menu), list = play.world.root.find("shop/list").script(Menu), heard: string[] = [];
    shop.on("key", (key) => heard.push(key));
    shop.on("choose", ({ name }) => heard.push(name));
    list.on("key", (key) => heard.push(`list ${key}`));
    play.press("down"); play.press("cancel");
    expect([heard, shop.chosen!.name, shop.isOpen]).toEqual([["down", "cancel"], "Buy", true]);
    play.press("right"); play.press("right");
    expect(shop.chosen!.name).toBe("Pay");
    play.press("left");
    list.open();
    play.press("right");
    expect(heard.splice(0)).toEqual(["down", "cancel", "left", "list right"]);
    play.tapOn("Salt");
    expect([list.chosen!.name, list.isOpen, heard.length]).toEqual(["Salt", true, 0]);
    play.tapOn("Sell");
    expect([list.isOpen, shop.chosen!.name, heard]).toEqual([false, "Sell", ["Sell"]]);
    list.passes = false;
    list.open();
    expect(() => play.tapOn("Pay")).toThrow('the menu "list" is open');
  });
});
