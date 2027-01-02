import { expect, it } from "vitest";
import { browserPreferences, Check, Drawn, keyName, Menu, Play, readRecording, Slider, Text, World, type NodeFile, type ProjectFile } from ".";

const project = (...children: NodeFile[]): ProjectFile => ({ sheets: {}, sounds: { tick: { file: "tick" } }, preferences: { fastFights: false, name: "Kim" }, scenes: { start: { children } } });
const controls = (more: object = {}): NodeFile => ({ name: "page", scripts: { Menu: { opensWith: "cancel" }, ControlsPage: { actions: [["Walking"], ["up", "Go up"], ["down", "Go down"], ["Doing"], ["use", "Use"]], ...more } } });
const options = (...lines: string[][]): NodeFile => ({ name: "page", scripts: { Menu: { opensWith: "cancel" }, OptionsPage: { lines, sound: "tick" } } });
const open = async (file: NodeFile, more: object = {}) => {
  const play = await Play.start({ project: project(file), start: "start", seed: 1, ...more }), { world } = play;
  play.pressCode("Escape");
  const page = world.root.find("page"), menu = page.script(Menu), ask = () => page.find("ask").script(Menu);
  return { play, world, page, menu, ask, chosen: () => menu.chosen?.name, answers: () => ask().buttons.map(({ text, enabled }) => (enabled ? text : `(${text})`)), said: () => page.find("ask/question", Text).says };
};
/** Moves the choice to something on the page as a player does. */
const go = ({ play, menu }: Awaited<ReturnType<typeof open>>, name: string) => {
  const row = menu.lines.findIndex((line) => line.includes(name));
  for (let i = 0; i < 30 && !menu.lines[row]!.includes(menu.chosen!.name); i++) play.pressCode("ArrowDown");
  for (let i = 0; i < 30 && menu.chosen!.name !== name; i++) play.pressCode("ArrowRight");
  expect(menu.chosen!.name).toBe(name);
};
const again = async ({ world }: { world: World }, file: NodeFile) => {
  const second = await World.replay({ project: project(file) }, readRecording(JSON.stringify(world.recording)));
  while (second.replaying) second.update(1 / 60);
  expect(second.differs).toBeUndefined();
  return second;
};

it("names keys and buttons for a player", () => {
  expect(["KeyE", "Digit4", "PadUp", "StickLeft", "Stick2Down", "PadSouth", "ShiftLeft", "Numpad3", "PageUp", "F5", "MouseLeft"].map(keyName))
    .toEqual(["E", "4", "Cross ↑", "Stick ←", "Right stick ↓", "Lower button", "Left Shift", "Number pad 3", "Page Up", "F5", "Left click"]);
});

it("gives an action another key, and keeps it when the page is made anew", async () => {
  const file = controls(), game = await open(file), { play, world, ask, answers } = game;
  expect(play.look().menu!.items.slice(-5).map(({ button }) => button)).toEqual(["Use: Space", "Use: + (Keyboard)", "Use: Lower button", "Use: + (Gamepad)", "As at first", "Back"].slice(1));
  go(game, "use KeyE");
  play.press("use");
  expect([game.said(), answers()]).toEqual(['"E for “Use”"', ["Change", "Remove", "Cancel"]]);
  play.press("use");
  expect([world.asksForKey, game.said()]).toEqual([true, '"Press a key for “Use”."']);
  play.pressCode("KeyK");
  expect([world.asksForKey, ask().isOpen, world.keyMap.codes("use"), game.chosen()]).toEqual([false, false, ["KeyK", "Enter", "Space", "PadSouth"], "use KeyK"]);
  const second = await again(game, file);
  expect([second.keyMap.chosen, second.root.find("page").script(Menu).chosen!.name]).toEqual([world.keyMap.chosen, "use KeyK"]);
});

it("adds and removes, but never takes the last key of a column", async () => {
  const game = await open(controls()), { play, world, answers } = game, pad = () => world.keyMap.codes("use").filter((code) => code.startsWith("Pad"));
  go(game, "use PadSouth");
  play.press("use");
  expect(answers()).toEqual(["Change", "(Remove)", "Cancel"]);
  play.press("cancel");
  go(game, "use + pad");
  play.press("use");
  play.pressCode("KeyK");
  expect([world.asksForKey, game.said()]).toEqual([true, '"That belongs in the other column. Press a button of the gamepad for “Use”."']);
  play.pressCode("PadWest");
  expect(pad()).toEqual(["PadSouth", "PadWest"]);
  go(game, "use PadSouth");
  play.press("use");
  play.press("down");
  play.press("use");
  expect([pad(), game.chosen()]).toEqual([["PadWest"], "use KeyE"]);
});

it("warns when a key is taken, and lets nobody go without", async () => {
  const game = await open(controls(), { chosen: { keys: { up: ["KeyU", "PadUp"] } } }), { play, world, answers } = game;
  go(game, "use KeyE");
  play.press("use"), play.press("use"), play.pressCode("ArrowDown");
  expect([game.said(), answers()]).toEqual(['"↓ is already for “Go down”."', ["Use it here", "Cancel"]]);
  play.press("cancel");
  expect(world.keyMap.usedBy("ArrowDown")).toEqual(["down"]);
  // The only one is swapped for the old one, and can't be taken when there is none.
  go(game, "use KeyE");
  play.press("use"), play.press("use"), play.pressCode("KeyU"), play.press("use");
  expect([world.keyMap.codes("up"), world.keyMap.codes("use")]).toEqual([["KeyE", "PadUp"], ["KeyU", "Enter", "Space", "PadSouth"]]);
  go(game, "use + keyboard");
  play.press("use"), play.pressCode("KeyE");
  expect([game.said(), answers()]).toEqual(['"E is the only one for “Go up”, so it has to stay there."', ["(Use it here)", "Cancel"]]);
});

it("makes letters smaller before keys get narrow", async () => {
  const keys = ["KeyE", "MouseRight", "ShiftLeft", "ShiftRight"], { page, menu } = await open(controls({ width: 1040, looks: [["key", { fontSize: 18 }]] }), { chosen: { keys: { use: [...keys, "PadSouth"] } } });
  const row = ["KeyE", "MouseRight", "ShiftLeft", "ShiftRight", "+ keyboard"].map((name) => menu.buttons.find((one) => one.name === `use ${name}`)!), right = page.children.find((one) => one.name === "use PadSouth")!;
  expect(Math.min(...row.map(({ width }) => width))).toBeGreaterThan(24);
  expect(row.at(-1)!.x + row.at(-1)!.width / 2).toBeLessThan(right.x);
  expect(row[0]!.fontSize).toBeLessThan(18);
});

it("stops waiting with Escape, a tap on Cancel, or after a while", async () => {
  const game = await open(controls()), { play, world, ask, menu } = game;
  for (const stop of [() => play.pressCode("Escape"), () => play.wait(9), () => play.tapOn("page/ask/cancel")]) {
    go(game, "up + keyboard");
    play.press("use");
    expect(world.asksForKey).toBe(true);
    stop();
    expect([world.asksForKey, ask().isOpen, menu.isOpen, world.keyMap.chosen]).toEqual([false, false, true, {}]);
  }
});

it("has the controls on a touch screen, and everything back as at first", async () => {
  const game = await open(controls(), { touch: { move: ["left", "right"], buttons: [] }, chosen: { touch: { swapped: true } } }), { play, world, menu } = game, text = (name: string) => menu.buttons.find((one) => one.name === name)!.text;
  expect([text("screen"), text("moving")]).toEqual(["Controls on the screen: on", "Move with the right thumb"]);
  go(game, "moving"), play.press("use");
  go(game, "screen"), play.press("use");
  expect([text("screen"), text("moving"), world.touch.chosen, world.preferences.chosen]).toEqual(["Controls on the screen: off", "Move with the left thumb", { controls: false }, { touch: { controls: false } }]);
  expect((await again(game, controls())).touch.chosen).toEqual({ controls: false });
  go(game, "reset"), play.press("use"), play.press("use");
  expect([world.preferences.chosen, menu.isOpen]).toEqual([{}, true]);
  play.press("cancel");
  expect(menu.isOpen).toBe(false);
});

it("shows so many lines at once, with their headings", async () => {
  const game = await open(controls({ rows: 4 })), { page } = game, seen = () => page.children.flatMap((one) => (one instanceof Text && one.visible ? [one.text] : []));
  expect(seen()).toEqual(["Controls", "Keyboard", "Gamepad", "Walking", "Go up"]);
  go(game, "use KeyE");
  expect(seen()).toEqual(["Go up", "Go down", "Doing", "Use"]);
  go(game, "up KeyW");
  expect(seen()[0]).toBe("Controls");
});

it("says what is wrong in the settings of a page", async () => {
  const wrong = (file: NodeFile) => expect(open(file)).rejects;
  await wrong(controls({ actions: [["fly", "Fly"]] })).toThrow('there is no "fly"');
  await wrong(controls({ words: [["titel", "Keys"]] })).toThrow('there is no "titel"');
  await wrong(options(["slider", "music"])).toThrow('there is no "slider"');
  await wrong(options(["volume", "drums"])).toThrow('"drums"');
  await wrong(options(["check", "slow", "Slow"])).toThrow('"slow"');
  await wrong(options(["check", "name", "Name"])).toThrow("isn't true or false");
});

const lines = [["Sound"], ["volume", "music", "Music volume"], ["Game"], ["fullscreen", "Fullscreen"], ["check", "fastFights", "Faster fights"], ["button", "controls", "Controls"]];
it("sets volumes and the game's own preferences", async () => {
  const file = options(...lines), game = await open(file, { chosen: { volumes: { music: 0.5 } } }), { play, world, page, menu } = game, { preferences } = world, heard: string[] = [], chose: string[] = [];
  preferences.on("change", (name) => heard.push(name));
  world.sound.on("play", ({ sound }) => heard.push(sound));
  menu.on("choose", ({ name }) => chose.push(name));
  const music = page.find("music", Slider), fast = page.find("fastFights", Check);
  expect([menu.lines.flat(), music.says, music.pieces.at(-1)]).toEqual([["music", "fastFights", "controls", "back"], 'slider "Music volume" 0.5 from 0 to 1, chosen', expect.objectContaining({ text: "50%" })]);
  play.press("right"), play.press("right"), play.press("left");
  expect([preferences.volume("music"), heard]).toEqual([0.55, ["volumes", "tick", "volumes", "tick", "volumes", "tick"]]);
  go(game, "fastFights"), play.press("use");
  expect([preferences.get("fastFights"), fast.says]).toEqual([true, 'check box "Faster fights" on, chosen']);
  go(game, "controls"), play.press("use");
  expect(chose).toEqual(["fastFights", "controls"]);
  expect(preferences.chosen).toEqual({ volumes: { music: 0.55 }, own: { fastFights: true } });
  // What changes elsewhere is shown too.
  world.prepare({ do: "prefer", name: "fastFights", value: false });
  expect(fast.checked).toBe(false);
  await again(game, file);
});

it("puts a slider where it is tapped", async () => {
  const { play, world, page } = await open(options(...lines)), slider = page.find("music", Slider), { x, y } = slider.worldPosition, { view, screen } = world;
  const at = (part: number) => [(x + (part - 0.5) * slider.width - view.x) * view.zoom + screen.width / 2, (y - view.y) * view.zoom + screen.height / 2] as const;
  play.tap(...at(0.22));
  expect(world.preferences.volume("music")).toBe(0.2);
  play.tap(...at(0));
  expect(slider.value).toBe(0);
});

it("shows how fullscreen really is", async () => {
  const file = options(...lines), game = await open(file, { canFillScreen: true }), { play, world, page } = game, asked: boolean[] = [], box = page.find("fullscreen", Check);
  world.fullscreen.connect((on) => asked.push(on));
  go(game, "fullscreen"), play.press("use");
  expect([asked, box.checked]).toEqual([[true], false]);
  world.prepare({ do: "fullscreen", is: true });
  expect([box.checked, world.fullscreen.is]).toEqual([true, true]);
  play.press("use");
  expect([asked, box.checked]).toEqual([[true, false], true]);
  const second = await again(game, file);
  expect(second.root.find("page/fullscreen", Check).checked).toBe(true);
});

it("takes only what fits from what was kept", async () => {
  const play = await Play.start({ project: project(), start: "start", chosen: { volumes: { music: 3, effects: 0.2, drums: 1 }, own: { fastFights: "yes", name: "Ben", old: 1 }, keys: { fly: ["KeyF"] }, touch: 5 } }), { preferences } = play.world;
  expect(preferences.chosen).toEqual({ volumes: { effects: 0.2 }, own: { name: "Ben" } });
  expect(() => preferences.get("slow")).toThrow('"slow"');
  expect(() => preferences.set("fastFights", 1)).toThrow("expected something like false");
  expect(() => preferences.setVolume("music", 2)).toThrow("from 0 to 1");
  await expect(Play.start({ project: { ...project(), preferences: { keys: true } }, start: "start" })).rejects.toThrow("there already");
  const all = new Map<string, string>(), storage = { getItem: (name: string) => all.get(name) ?? null, setItem: (name: string, value: string) => void all.set(name, value) } as Storage, kept = browserPreferences("hop", () => storage);
  kept.write(preferences.chosen);
  expect([kept.read(), [...all.keys()]]).toEqual([preferences.chosen, ["lasse:hop:preferences"]]);
  all.set("lasse:hop:preferences", "{");
  const refused = browserPreferences("hop", () => { throw new Error("refused"); });
  refused.write({});
  expect([kept.read(), refused.read()]).toEqual([{}, {}]);
});

it("reads a slider and a check box from a file", async () => {
  const make = (file: NodeFile) => Play.start({ project: project(file), start: "start" }).then(({ world }) => world.root.children[0] as Drawn);
  expect((await make({ kind: "Slider", from: 10, to: 20, step: 2, value: 15, text: "Size" })).says).toBe('slider "Size" 16 from 10 to 20');
  expect((await make({ kind: "Check", checked: true })).says).toBe('check box "" on');
  await expect(make({ kind: "Slider", from: 2, to: 1 })).rejects.toThrow("can't go from 2 to 1");
  await expect(make({ kind: "Slider", shows: "stars" })).rejects.toThrow('can\'t show "stars"');
});
