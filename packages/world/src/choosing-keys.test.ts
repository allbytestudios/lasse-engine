import { expect, it } from "vitest";
import { AnimatedSprite, Hands, Menu, Play, readRecording, Script, World, type NodeFile, type ProjectFile } from ".";

const heard: string[] = [];
/** A screen for choosing keys: each line waits for a key, and takes it away from what had it. */
class Keys extends Script {
  override ready() {
    const menu = this.node.script(Menu);
    menu.on("choose", ({ name }) => this.nextKey((code) => {
      heard.push(`${name} ${code}`);
      if (code === "Escape") return;
      for (const other of this.world.keyMap.usedBy(code)) this.world.keyMap.set(other, this.world.keyMap.codes(other).filter((one) => one !== code));
      this.world.keyMap.set(name, [code]);
    }));
  }
}
class Waits extends Script {
  times = 0;
  override ready() { this.every(0.1, () => this.times++); this.tween(this.node, { x: 100 }, 1, { curve: "even" }); }
}
const line = (name: string): NodeFile => ({ kind: "Button", name, text: name, width: 100, height: 20 });
const spin: NodeFile = { kind: "AnimatedSprite", name: "spin", animations: "coin", play: "spin" };
const project: ProjectFile = { sheets: { coin: { image: "coin", columns: 4 } }, animations: { coin: { spin: { sheet: "coin", framesPerSecond: 10 } } }, scenes: { start: { children: [
  { name: "under", scripts: { Waits: {} }, children: [spin] },
  { name: "menu", scripts: { Menu: { opensWith: "cancel" }, Keys: {} }, children: [line("up"), line("use"), line("down"), { name: "own", scripts: { Waits: {} }, children: [spin] }] },
] } } };
const scripts = { Menu, Keys, Waits };
const start = (more: object = {}) => { heard.length = 0; return Play.start({ project, scripts, start: "start", seed: 1, ...more }); };

it("lets a player choose a key, which does nothing else meanwhile, and plays it again the same way", async () => {
  const play = await start({ chosen: { keys: { cancel: ["KeyC", "Escape"] } } }), { world } = play, menu = world.root.find("menu").script(Menu);
  play.pressCode("KeyC");
  play.press("use");
  expect([world.asksForKey, play.look().asksForKey]).toEqual([true, true]);
  play.press("down");
  expect(menu.chosen!.name).toBe("up");
  play.pressCode("KeyE");
  expect([heard, world.asksForKey, menu.isOpen, world.keyMap.codes("up"), world.keyMap.codes("use")]).toEqual([["up KeyE"], false, true, ["KeyE"], ["Enter", "Space", "PadSouth"]]);
  play.pressCode("PadSouth");
  play.pressCode("Escape");
  expect([heard.at(-1), menu.isOpen, world.device]).toEqual(["up Escape", true, "keyboard"]);
  play.pressCode("PadDown");
  expect([menu.chosen!.name, world.device]).toEqual(["use", "pad"]);
  const { recording } = world, first = [...heard];
  heard.length = 0;
  expect(recording.keys).toEqual({ cancel: ["KeyC", "Escape"] });
  const again = await World.replay({ project, scripts }, readRecording(JSON.stringify(recording)));
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, heard, again.keyMap.chosen, again.device]).toEqual([undefined, first, world.keyMap.chosen, "pad"]);
});

it("stops waiting with its node, or when it is cancelled", async () => {
  const play = await start(), { world } = play, script = world.root.find("menu").script(Keys);
  script.nextKey(() => heard.push("first"))();
  expect(world.asksForKey).toBe(false);
  const cancel = script.nextKey(() => heard.push("first"));
  world.root.find("under").script(Waits).nextKey(() => heard.push("second"));
  cancel();
  expect(world.asksForKey).toBe(true);
  world.root.find("under").remove();
  expect(world.asksForKey).toBe(false);
  play.pressCode("KeyK");
  expect(heard).toEqual([]);
});

it("lets a program give a key by its name only while the game waits for one", async () => {
  const hands = new Hands(["use"]), world = await World.open({ project, scripts, start: "start", keys: hands.keys });
  expect(() => hands.code("KeyK")).toThrow("isn't waiting");
  world.root.find("under").script(Waits).nextKey((code) => heard.push(code));
  hands.code("KeyK");
  world.update(1 / 60);
  expect([heard.at(-1), world.asksForKey]).toEqual(["KeyK", false]);
});

it("chooses the line of a menu that the mouse moves to, and plays that again", async () => {
  const play = await start(), { world } = play, menu = world.root.find("menu").script(Menu), moves: string[] = [];
  menu.on("move", ({ name }) => moves.push(name));
  // The lines are 28 apart, and the first is in the middle of the screen.
  play.point(400, 356);
  play.press("cancel");
  play.wait(0.1);
  expect(menu.chosen!.name).toBe("up");
  play.point(402, 356);
  expect(menu.chosen!.name).toBe("down");
  // The mouse stays where it is, and the keys go on.
  play.press("up");
  play.wait(0.1);
  expect(menu.chosen!.name).toBe("use");
  play.point(403, 356);
  play.point(700, 10);
  expect([menu.chosen!.name, moves]).toEqual(["down", ["down", "use", "down"]]);
  const again = await World.replay({ project, scripts }, play.world.recording);
  while (again.replaying) again.update(1 / 60);
  expect([again.differs, again.root.find("menu").script(Menu).chosen!.name]).toEqual([undefined, "down"]);
});

it("lets what is in an open menu go on: animations, tweens and timers", async () => {
  const play = await start(), { world } = play, now = (of: string) => { const node = world.root.find(of); return [node.script(Waits).times, Math.round(node.x), node.find("spin", AnimatedSprite).frame]; };
  play.press("cancel");
  const [under, own] = [now("under"), now("menu/own")];
  play.wait(0.5);
  expect(now("under")).toEqual(under);
  expect([now("menu/own")[0]! - own[0]!, now("menu/own")[1]! - own[1]!]).toEqual([5, 50]);
  expect(now("menu/own")[2]).not.toBe(own[2]);
  // It goes on in the step that closes the menu, so that is one more.
  play.press("cancel");
  play.wait(0.5);
  expect([now("under")[0]! - under[0]!, now("under")[1]! - under[1]!]).toEqual([5, 52]);
  expect(now("menu/own")[1]).toBe(100);
});
