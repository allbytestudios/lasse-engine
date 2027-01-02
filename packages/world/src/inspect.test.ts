import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { edgesOf, edgesWithin, listNodes, nodesAt, setValue, valuesOf, type CellOf } from "./inspect";
import { settingsOf } from "./build";
import { Play } from "./play";
import { readRecording } from "./recording";
import { Script } from "./script";
import { World } from "./world";

class Bear extends Script {
  health = 20;
  name = "Bruno";
  friends = ["fox"];
}
const cellOf: CellOf = () => ({ width: 20, height: 40, feet: { x: 10, y: 40 } });
const project = (children: NodeFile[], more: Partial<NodeFile> = {}) => ({ sheets: { bear: { image: "bear" } }, scenes: { a: { children, ...more }, "animals/bear": { children: [{ kind: "Sprite", name: "picture", sheet: "bear" }], scripts: { Bear: {} } } } }) as ProjectFile;
const open = (children: NodeFile[], more?: Partial<NodeFile>) => Play.start({ project: project(children, more), scripts: { Bear }, start: "a", seed: "a", screen: { width: 400, height: 200 } });
const sprite = (name: string, more = {}): NodeFile => ({ kind: "Sprite", name, sheet: "bear", ...more });
const rounded = (edges: { x: number; y: number }[][]) => edges.map((corners) => corners.map(({ x, y }) => [Math.round(x) + 0, Math.round(y) + 0]));

describe("the nodes of a running scene", () => {
  it("are listed with the scenes they come from, and without the engine's own script", async () => {
    const { world } = await open([{ name: "foe", scene: "animals/bear" }, { name: "gone", visible: false, children: [sprite("inside")] }]);
    expect(listNodes(world).map(({ id: _, ...one }) => one)).toEqual([
      { depth: 0, name: "a", kind: "Node", visible: true, scripts: [] },
      { depth: 1, name: "foe", kind: "Node", scene: "animals/bear", visible: true, scripts: ["Bear"] },
      { depth: 2, name: "picture", kind: "Sprite", visible: true, scripts: [] },
      { depth: 1, name: "gone", kind: "Node", visible: false, scripts: [] },
      { depth: 2, name: "inside", kind: "Sprite", visible: false, scripts: [] },
    ]);
  });

  it("show the settings of scripts, and not the nodes that a script keeps in an array", async () => {
    class Keeper extends Script {
      empty = [];
      pairs = [["a", 1], ["b", { far: true, more: [null] }]];
      nodes: unknown[] = [];
      inside: unknown[] = [];
      calls = [() => 1];
      round: unknown[] = [];
      override ready(): void {
        this.nodes.push(this.node);
        this.inside.push({ node: this.node });
        this.round.push(this.round);
      }
    }
    const { world } = await Play.start({ project: project([], { scripts: { Keeper: { nodes: [], pairs: [["c", 2]] } } }), scripts: { Bear, Keeper }, start: "a", seed: "a", screen: { width: 400, height: 200 } });
    const settings = Object.fromEntries([...settingsOf(world, world.root)].map(([name, { value }]) => [name, value]));
    expect(structuredClone(settings)).toEqual({ empty: [], pairs: [["c", 2]] });
    expect(valuesOf(world.root).filter(({ script }) => script === "Keeper").map(({ name }) => name)).toEqual(["empty", "pairs"]);
  });

  it("can be changed like in a file, also the first one, and a recording has it", async () => {
    const play = await open([{ name: "foe", scene: "animals/bear" }], { scripts: { Bear: {} } }), { world } = play, foe = world.root.find("foe");
    setValue(foe, "x", 30);
    setValue(foe, "health", 5, "Bear");
    setValue(world.root, "health", 7, "Bear");
    expect([foe.x, foe.script(Bear).health, world.root.script(Bear).health]).toEqual([30, 5, 7]);
    expect(() => setValue(foe, "health", "much", "Bear")).toThrow("expected something like 5");
    expect(() => setValue(foe, "alpha", 3)).toThrow("from 0 to 1");
    const values = valuesOf(foe);
    expect(values.find(({ name }) => name === "health")).toEqual({ name: "health", script: "Bear", value: 5, open: true });
    expect(values.find(({ name }) => name === "friends")).toEqual({ name: "friends", script: "Bear", value: '["fox"]', open: false });
    play.wait(0.1);
    const again = await World.replay({ project: world.project, scripts: { Bear } }, readRecording(JSON.stringify(play.recording)));
    while (again.replaying) again.update(0);
    expect([again.differs, again.root.script(Bear).health, again.root.find("foe").x]).toEqual([undefined, 7, 30]);
  });

  it("can only be read when another one has the same name", async () => {
    const { world } = await open([{ kind: "Solid", name: "wall", children: [{ kind: "Shape", circle: 5 }, { kind: "Shape", circle: 9 }] }]);
    const [first, second] = world.root.find("wall").children;
    expect([valuesOf(first!)[0]!.open, valuesOf(second!)[0]!.open]).toEqual([true, false]);
    expect(() => setValue(second!, "x", 1)).toThrow("the same name");
  });
});

describe("the edges of a node on the screen", () => {
  it("are where it is drawn: larger, turned, mirrored, under a camera and in a backdrop", async () => {
    const { world } = await open([
      { kind: "Camera", x: 100, zoom: 2 }, sprite("plain", { x: 100 }), sprite("turned", { x: 100, turn: 90 }), sprite("wide", { x: 100, stretch: [2, 1], flipped: true }),
      { kind: "Backdrop", name: "sky", pace: [0, 0], children: [sprite("cloud")] },
    ]);
    const edges = (name: string) => rounded(edgesOf(world.root.find(name), cellOf))[0];
    expect(edges("plain")).toEqual([[180, 20], [220, 20], [220, 100], [180, 100]]);
    expect(edges("turned")).toEqual([[280, 80], [280, 120], [200, 120], [200, 80]]);
    expect(edges("wide")).toEqual([[240, 20], [160, 20], [160, 100], [240, 100]]);
    expect(edges("sky/cloud")).toEqual(edges("plain"));
  });

  it("are those of its shapes, or of what is in it", async () => {
    const { world } = await open([
      { name: "group", children: [sprite("one"), sprite("two", { x: 50 })] },
      { kind: "Solid", name: "wall", children: [{ kind: "Shape", box: [20, 10] }] }, { kind: "Area", name: "round", children: [{ kind: "Shape", circle: 10 }] }, { kind: "Area", name: "long", children: [{ kind: "Shape", capsule: [60, 20] }] },
    ]);
    expect(edgesOf(world.root.find("group"), cellOf)).toEqual([]);
    expect(edgesWithin(world.root.find("group"), cellOf)).toHaveLength(2);
    expect(rounded(edgesOf(world.root.find("wall"), cellOf))).toEqual([[[190, 95], [210, 95], [210, 105], [190, 105]]]);
    const size = (name: string) => {
      const [corners] = edgesOf(world.root.find(name), cellOf), xs = corners!.map(({ x }) => x), ys = corners!.map(({ y }) => y);
      return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map(Math.round);
    };
    expect([size("round"), size("long")]).toEqual([[20, 20], [60, 20]]);
  });

  it("find what is under a pointer, the topmost first, and shapes after pictures", async () => {
    const { world } = await open([
      { kind: "Area", name: "room", children: [{ kind: "Shape", box: [300, 150] }] }, { kind: "Area", name: "spot", children: [{ kind: "Shape", box: [30, 90] }] },
      { name: "people", sorted: true, children: [sprite("near", { y: 10 }), sprite("far")] }, sprite("hidden", { visible: false }), { kind: "Button", name: "go", text: "Go", x: 100, width: 40, height: 20 },
    ]);
    const at = (x: number, y: number) => nodesAt(world, { x, y }, cellOf).map(({ name }) => name);
    expect(at(200, 90)).toEqual(["near", "far", "spot", "room"]);
    expect(at(300, 100)).toEqual(["go", "room"]);
    expect(at(5, 5)).toEqual([]);
  });
});
