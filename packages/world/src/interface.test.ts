import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Bar, Button, Text } from "./interface";
import { framesIn } from "./needs";
import { Node } from "./nodes";
import { Play } from "./play";
import { readRecording } from "./recording";
import { Script } from "./script";
import { World } from "./world";

const heard: string[] = [];
class Listens extends Script {
  override ready() {
    for (const child of this.node.children) if (child instanceof Button) child.on("tap", () => heard.push(child.name));
    this.world.taps.on("tap", ({ x, y }) => heard.push(`${x},${y}`));
  }
}
class Counts extends Script {
  count = 0;
  override ready() { this.node.find("go", Button).on("tap", () => (this.node.find("shown", Text).text = String(++this.count))); }
}
const button = (name: string, more = {}): NodeFile => ({ kind: "Button", name, text: name.toUpperCase(), ...more });
const open = (children: NodeFile[], more = {}, scripts: Record<string, Record<string, unknown>> = { Listens: {} }) => {
  heard.length = 0;
  return Play.start({ project: { sheets: {}, scenes: { a: { children, scripts } } } as ProjectFile, scripts: { Listens, Counts }, start: "a", seed: "a", screen: { width: 400, height: 200 }, ...more });
};

describe("a button", () => {
  it("hears a tap on it, and then the scripts don't", async () => {
    const play = await open([button("go", { x: 50, width: 100, height: 40 })]);
    for (const [x, y] of [[250, 100], [201, 81], [299, 119], [199, 100], [250, 122]] as const) play.tap(x, y);
    expect(heard).toEqual(["go", "go", "go", "-1,0", "50,22"]);
  });

  it("is hit where it is drawn: turned, larger, under a camera, and in a backdrop that stays", async () => {
    const play = await open([
      { kind: "Camera", x: 1000, zoom: 2 }, { name: "folder", x: 1000, scale: 0.5, children: [] },
      button("tall", { x: 1000, turn: 90, width: 60, height: 10 }), { kind: "Backdrop", pace: [0, 0], children: [button("fixed", { x: 80, width: 20, height: 20 })] },
    ]);
    play.tap(200, 150);
    play.tap(250, 100);
    expect(heard).toEqual(["tall", "1025,0"]);
    play.world.root.find("Backdrop/fixed", Button).on("tap", () => heard.push("fixed"));
    play.tap(360, 100);
    expect(heard.at(-1)).toBe("fixed");
    expect(play.look().sees.find(({ node }) => node === "Backdrop/fixed")).toMatchObject({ shows: 'button "FIXED"', x: 1080, onScreen: true });
  });

  it("only the topmost one counts, and one that is off or hidden", async () => {
    const play = await open([button("under"), button("over"), button("hidden", { visible: false })]);
    play.tap(200, 100);
    play.world.root.find("over", Button).enabled = false;
    play.tap(200, 100);
    play.world.root.find("over").visible = false;
    play.wait(0.02);
    play.tap(200, 100);
    expect(heard).toEqual(["over", "under"]);
  });

  it("can be tapped by its words or its name, if a player could", async () => {
    const play = await open([button("go"), button("off", { x: 150, width: 20, enabled: false }), button("far", { x: 900 }), { name: "menu", children: [button("go", { y: 70, text: "Leave" })] }, button("lid", { x: -150, width: 60 }), button("cover", { x: -150, width: 60 })]);
    play.tapOn("GO");
    play.tapOn("menu/go");
    expect(heard).toEqual(["go"]);
    for (const [name, why] of [["go", "2 of the"], ["nope", 'is no button "nope". There is "GO" (go)'], ["off", "is off"], ["far", "isn't on the screen"], ["lid", 'behind "COVER"']] as const) expect(() => play.tapOn(name), name).toThrow(why);
  });

  it("is in a recording, which also notices other words", async () => {
    const project = { sheets: {}, scenes: { a: { scripts: { Counts: {} }, children: [button("go"), { kind: "Text", name: "shown", text: "0" }] } } } as ProjectFile;
    const play = await Play.start({ project, scripts: { Counts }, start: "a", seed: "a", screen: { width: 400, height: 200 } });
    play.tapOn("go");
    play.tapOn("go");
    play.wait(15);
    const again = async (scripts: Record<string, typeof Counts>) => {
      const world = await World.replay({ project, scripts }, readRecording(JSON.stringify(play.recording)));
      let differs = 0;
      world.on("differs", (step) => (differs = step));
      while (world.steps < play.world.steps) world.update(1 / 60);
      return [world.root.find("shown", Text).text, differs > 0];
    };
    expect(await again({ Counts })).toEqual(["2", false]);
    class Other extends Counts { override count = 5; }
    expect(await again({ Counts: Other })).toEqual(["7", true]);
  });
});

describe("text and bars", () => {
  it("say what they show, in the order of drawing", async () => {
    const play = await open([{ kind: "Text", name: "name", text: "Bear", align: "left", width: 90, font: "Mine" }, { kind: "Bar", name: "health", value: 12, most: 20, width: 80 }, { kind: "Text", name: "empty", text: "x", alpha: 0 }]);
    expect(play.look().sees.map(({ node, shows }) => [node, shows])).toEqual([["name", '"Bear"'], ["health", "12 of 20"]]);
    const [name, health] = play.world.interface.map(({ node }) => node) as [Text, Bar];
    expect(name.pieces).toEqual([{ kind: "words", x: 0, y: 0, text: "Bear", size: 20, color: "#ffffff", align: "left", width: 90, font: "Mine" }]);
    name.down = true;
    expect(name.pieces).toMatchObject([{ down: true }]);
    expect(health.pieces[1]).toMatchObject({ x: -16, width: 48 });
  });

  it("are only made again when something changes", async () => {
    const play = await open([{ kind: "Bar", name: "health" }]), bar = play.world.root.find("health", Bar), before = bar.pieces;
    bar.value = 1;
    play.wait(0.1);
    expect(bar.pieces).toBe(before);
    for (const [value, width] of [[0.5, 50], [7, 100]] as const) {
      bar.value = value;
      expect(bar.pieces.at(-1)).toMatchObject({ width, x: -(100 - width) / 2 });
    }
    bar.value = -3;
    expect([bar.pieces.length, bar.value]).toEqual([1, -3]);
  });

  it("can change with what the game remembers, and go back", async () => {
    const play = await open([{ kind: "Bar", name: "health", states: [{ when: { hurt: true }, value: 0.5, color: "#ff0000" }] }, button("go", { states: [{ when: { hurt: true }, text: "Rest", enabled: false }] })]);
    const shown = () => play.look().sees.map(({ shows }) => shows), bar = play.world.root.find("health", Bar);
    expect(shown()).toEqual(["1 of 1", 'button "GO"']);
    play.prepare({ do: "remember", key: "hurt", value: true });
    play.wait(0.1);
    expect([...shown(), bar.color]).toEqual(["0.5 of 1", 'button "Rest", off', "#ff0000"]);
    play.prepare({ do: "remember", key: "hurt", value: false });
    play.wait(0.1);
    expect([...shown(), bar.color]).toEqual(["1 of 1", 'button "GO"', "#5fd39b"]);
  });

  it("have files that say what is wrong", async () => {
    for (const [file, problem] of [
      [{ kind: "Text" }, "a Text needs a text"], [{ kind: "Button", text: 3 }, "expected a text"], [{ kind: "Text", text: "", align: "middle" }, 'There is "left", "center", "right"'],
      [{ kind: "Bar", most: 0 }, "needs a most above 0"], [{ kind: "Bar", color: "red" }, 'like "#ff8080"'], [{ kind: "Bar", text: "a" }, '"text" is not something it has'],
    ] as const) await expect(open([file as NodeFile]), problem).rejects.toThrow(problem);
    expect(new Node((await open([])).world.root, "x").kind).toBe("Node");
  });
});

describe("a frame", () => {
  const frame = { image: "window", edge: 20 };
  const pieces = async (file: NodeFile) => (await open([file])).world.root.children[0] as Button;

  it("is there in place of the color, and another one while the button is chosen or off", async () => {
    const one = await pieces(button("go", { width: 100, height: 40, frame, chosenFrame: { image: "bright" }, offFrame: { image: "window", color: "#808080" } }));
    const shown = () => one.pieces.map((piece) => (piece.kind === "frame" ? [piece.image, piece.edge, piece.color] : piece.kind));
    expect(one.pieces[0]).toEqual({ kind: "frame", x: 0, y: 0, width: 100, height: 40, ...frame });
    expect(shown()).toEqual([["window", 20, undefined], "words"]);
    one.chosen = true;
    expect(shown()).toEqual([["bright", 0, undefined], "words"]);
    one.enabled = false;
    expect(shown()).toEqual([["window", 0, "#808080"], "words"]);
  });

  it("still shows which button is chosen when there is no picture for that", async () => {
    const one = await pieces(button("go", { frame }));
    one.chosen = true;
    expect(one.pieces.map(({ kind }) => kind)).toEqual(["frame", "box", "words"]);
  });

  it("is checked, and found for loading also in the settings of a script", async () => {
    await expect(open([{ kind: "Box", frame: { edge: 3 } }])).rejects.toThrow("frame, image");
    await expect(open([{ kind: "Box", frame: { image: "a", edge: -1 } }])).rejects.toThrow("whole number from 0");
    await expect(open([{ kind: "Box", frame: { image: "a", color: "red" } }])).rejects.toThrow("color of a frame");
    expect([...framesIn({ a: { children: [{ kind: "Box", frame }, { scripts: { Menu: { look: [{ chosenFrame: { image: "bright" } }] } } }] } })]).toEqual(["window", "bright"]);
  });
});

describe("the words on a button", () => {
  it("can be at a side, with a line around the letters", async () => {
    const one = (await open([button("go", { width: 100, align: "left", padding: 10, outline: 2 })])).world.root.children[0] as Button;
    expect(one.pieces.at(-1)).toMatchObject({ x: -40, align: "left", outline: { width: 2, color: "#000000" } });
  });

  it("are those of its children for a program, when it has none", async () => {
    const play = await open([button("go", { text: "", children: [{ kind: "Text", text: "Slot 1" }, { kind: "Text", text: "a\nhouse" }, { kind: "Text", text: "no", visible: false }] })]);
    expect((play.world.root.children[0] as Button).label).toBe("Slot 1 a house");
  });

  it("can be said in other words for a program, where only a picture shows how it is", async () => {
    const play = await open([button("fire", { text: "", called: "Fire, 2 points", states: [{ when: { fire: true }, called: "Fire, learned" }] })]), fire = play.world.root.children[0] as Button, shown = () => play.look().sees.map(({ shows }) => shows);
    const drawn = fire.pieces;
    expect(shown()).toEqual(['button "Fire, 2 points"']);
    play.world.memory.set("fire", true);
    play.wait(0.1);
    expect(shown()).toEqual(['button "Fire, learned"']);
    fire.called = "Fire, worn";
    expect([shown(), fire.pieces]).toEqual([['button "Fire, worn"'], drawn]);
  });
});

it("says whether a click is for something on the screen, and not for a key", async () => {
  const { world } = await open([button("go", { x: -100, width: 40, height: 20 }), { kind: "Grid", name: "field", x: 100, columns: 2, rows: 1, side: 20, choices: [[0, 0]] }]);
  const { screen: { width, height }, view } = world, at = (x: number, y: number) => world.isTap({ x: width / 2 + (x - view.x) * view.zoom, y: height / 2 + (y - view.y) * view.zoom });
  expect([at(-100, 0), at(0, 50), at(90, 0), at(110, 0)]).toEqual([true, false, true, false]);
});
