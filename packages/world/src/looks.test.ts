import { Draw } from "@lasse-engine/wasm";
import { describe, expect, it } from "vitest";
import { Area, Backdrop, Camera, Character, Script, Sprite, Walk, World, lookAt, type NodeFile, type ProjectFile, type Scripts } from ".";
import { sheetsIn } from "./needs";

const STEP = 1 / 60;
const sheets = { dot: { image: "dot" }, far: { image: "far" }, strip: { image: "strip", columns: 4 }, spare: { image: "spare" } };
async function open(children: NodeFile[], more: Partial<ProjectFile> = {}, scripts: Scripts = {}) {
  const world = await World.open({
    project: { sheets, ...more, scenes: { ...more.scenes, start: { children } } }, start: "start", scripts, screen: { width: 200, height: 100 }, seed: 1,
  });
  return { world, root: world.root, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) world.update(STEP); } };
}
const drawn = (world: World) => {
  const { rows, count } = world.drawing;
  return Array.from({ length: count }, (_, i) => {
    const at = (column: Draw) => rows[i * Draw.size + column]!;
    return { x: at(Draw.x), y: at(Draw.y), scaleX: at(Draw.scaleX), scaleY: at(Draw.scaleY), turn: at(Draw.turn), alpha: at(Draw.alpha), tint: at(Draw.tint) };
  });
};
const places = (world: World) => drawn(world).map(({ x, y }) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
const dot = (more: NodeFile = {}): NodeFile => ({ kind: "Sprite", sheet: "dot", ...more });

describe("how a picture looks", () => {
  it("is turned, see-through and larger with what it is in", async () => {
    const { world, root } = await open([{ name: "cart", x: 10, y: 20, scale: 2, turn: 90, alpha: 0.5, children: [dot({ name: "load", x: 3, y: 4, turn: 30, alpha: 0.5 })] }]);
    const [load] = drawn(world);
    expect(load).toMatchObject({ x: expect.closeTo(2), y: expect.closeTo(26), scaleX: 2, scaleY: 2, turn: 120, alpha: 0.25 });
    const node = root.find("cart/load");
    expect(node.worldPosition).toEqual({ x: expect.closeTo(2), y: expect.closeTo(26) });
    node.worldPosition = { x: 50, y: 60 };
    expect([node.worldPosition, node.worldTurn]).toEqual([{ x: expect.closeTo(50), y: expect.closeTo(60) }, 120]);
  });

  it("can be stretched and tinted, without changing what is in it", async () => {
    const { world, root, run } = await open([dot({ name: "door", stretch: [0.5, 3], tint: "#FF8000", flipped: true, children: [dot({ x: 10 })] })]);
    expect(drawn(world)).toMatchObject([{ scaleX: -0.5, scaleY: 3, tint: 0xff8000 }, { x: 10, scaleX: 1, scaleY: 1, tint: 0xffffff }]);
    const door = root.find("door", Sprite);
    expect(door.tint).toBe("#ff8000");
    expect(() => (door.tint = "red")).toThrow('"door" can\'t have the tint "red"');
    door.alpha = 0;
    run(STEP);
    expect(drawn(world)).toEqual([]);
    expect(lookAt(world).sees).toEqual([expect.objectContaining({ node: "door/Sprite" })]);
  });

  it("says what is wrong in a file", async () => {
    await expect(open([dot({ alpha: 2 })])).rejects.toThrow("alpha: it has to be from 0 to 1, not 2");
    await expect(open([{ stretch: [1, 2] }])).rejects.toThrow('"stretch" is not something it has');
    await expect(open([dot({ tint: "blue" })])).rejects.toThrow("tint");
  });
});

describe("something turned", () => {
  const wall = (more: NodeFile): NodeFile => ({ kind: "Solid", name: "wall", children: [{ kind: "Shape", box: [100, 10] }], ...more });
  const someone: NodeFile = { kind: "Character", name: "someone", children: [{ kind: "Shape", circle: 5 }] };

  it("blocks where it is", async () => {
    // A long flat wall that stands up when it is turned.
    const { root } = await open([wall({ x: 50, turn: 90 }), someone]);
    const node = root.find("someone", Character);
    node.move(200, 0);
    expect(node.x).toBeCloseTo(40, 3);
    expect(node.findWay({ x: 80, y: 0 })).toMatchObject({ found: true });
    root.find("wall").turn = 0;
    root.world.update(STEP);
    // Now it lies flat, from 0 to 100, and stops who comes from above.
    node.worldPosition = { x: 40, y: -50 };
    node.move(0, 200);
    expect(node.y).toBeCloseTo(-10, 3);
  });

  it("notices where it is, and carries a character along", async () => {
    const { world, root } = await open([{ kind: "Area", name: "strip", turn: 45, children: [{ kind: "Shape", box: [100, 10] }] }, { name: "ship", turn: 90, children: [someone] }]);
    const area = root.find("strip", Area);
    expect([area.contains({ x: 30, y: 30 }), area.contains({ x: 30, y: 0 })]).toEqual([true, false]);
    const node = root.find("ship/someone", Character);
    expect(node.move(10, 0)).toEqual({ x: expect.closeTo(10), y: expect.closeTo(0) });
    expect(node.worldPosition).toEqual({ x: expect.closeTo(10), y: expect.closeTo(0) });
    world.update(STEP);
    expect(world.steps).toBe(1);
  });
});

describe("a backdrop", () => {
  it("moves less or more than the room when the camera does", async () => {
    const { world, root, run } = await open([
      { kind: "Camera", name: "camera" },
      { kind: "Backdrop", name: "hills", x: 5, pace: [0.5, 1], children: [dot({ x: 10 })] },
      { kind: "Backdrop", name: "sky", pace: [0, 0], children: [dot(), { kind: "Backdrop", pace: [0.5, 1], children: [dot()] }] },
      dot({ x: 1 }),
      { kind: "Backdrop", name: "near", pace: [2, 1], children: [dot()] },
    ]);
    expect(places(world)).toEqual([[15, 0], [0, 0], [0, 0], [1, 0], [0, 0]]);
    root.find("camera").x = 40;
    root.find("camera").y = 10;
    run(STEP);
    expect(places(world)).toEqual([[35, 0], [40, 10], [60, 10], [1, 0], [-40, 0]]);
    expect(lookAt(world).sees).toEqual([expect.objectContaining({ x: 1 })]);
  });

  it("repeats as often as it takes to fill the screen", async () => {
    const { world, root, run } = await open([{ kind: "Camera", name: "camera" }, { kind: "Backdrop", name: "clouds", pace: [0.5, 1], repeat: [100, 0], children: [dot()] }]);
    const covers = () => {
      const xs = places(world).map(([x]) => x!), at = root.find("camera", Camera).center.x;
      expect(xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1]! - 100) < 0.01)).toBe(true);
      // One more on each side, for pictures that reach over the edge.
      expect(Math.min(...xs)).toBeLessThanOrEqual(at - 100);
      expect(Math.max(...xs)).toBeGreaterThanOrEqual(at + 100);
      expect(xs.length).toBeLessThanOrEqual(5);
    };
    covers();
    for (const x of [30, 1234, -98765]) {
      root.find("camera").x = x;
      run(STEP);
      covers();
    }
    // Numbers that make no sense don't stop the game.
    root.find("clouds", Backdrop).repeatX = 0.001;
    run(STEP);
    expect(world.drawing.count).toBeLessThan(100);
    expect(() => (root.find("clouds", Backdrop).repeatX = -1)).toThrow("can't repeat after -1");
  });

  it("can have more copies than there are nodes", async () => {
    const { world } = await open([{ kind: "Camera" }, { kind: "Backdrop", repeat: [10, 10], children: [dot(), dot({ name: "b" }), dot({ name: "c" })] }]);
    expect(world.drawing.count).toBeGreaterThan(500);
    expect(drawn(world).every(({ alpha, scaleX }) => alpha === 1 && scaleX === 1)).toBe(true);
  });
});

describe("a change over time", () => {
  class Idle extends Script { }
  const start = async () => {
    const opened = await open([dot({ name: "ghost", scripts: { Idle: {} } })], {}, { Idle });
    const ghost = opened.root.find("ghost", Sprite);
    return { ...opened, ghost, script: ghost.script(Idle) };
  };

  it("goes evenly or smoothly, and says when it is there", async () => {
    const { ghost, script, run } = await start();
    const said: string[] = [];
    script.tween(ghost, { x: 60, alpha: 0 }, 1, { curve: "even", then: () => said.push("there") });
    script.tween(ghost, { y: 100 }, 1);
    run(0.25);
    expect([ghost.x, ghost.alpha, ghost.y]).toEqual([expect.closeTo(15), expect.closeTo(0.75), expect.closeTo(15.625)]);
    run(0.75);
    expect([ghost.x, ghost.alpha, ghost.y, said]).toEqual([60, 0, 100, ["there"]]);
    run(1);
    expect(said).toEqual(["there"]);
  });

  it("is taken over by a later one, and can be cancelled", async () => {
    const { ghost, script, run } = await start();
    script.tween(ghost, { x: 100, y: 60 }, 1, { curve: "even" });
    run(0.5);
    const stop = script.tween(ghost, { x: 0 }, 1, { curve: "even" });
    run(0.5);
    expect([ghost.x, ghost.y]).toEqual([expect.closeTo(25), 60]);
    stop();
    run(1);
    expect(ghost.x).toBeCloseTo(25);
  });

  it("loses no time between two in a row", async () => {
    const { ghost, script, run } = await start();
    // Each takes a step and a half.
    const on = () => void script.tween(ghost, { x: ghost.x + 1 }, 0.025, { curve: "even", then: on });
    on();
    run(3);
    expect(Math.abs(ghost.x - 120)).toBeLessThanOrEqual(1);
  });

  it("ends with its node, and refuses what isn't a number", async () => {
    const { ghost, script, run } = await start();
    let called = false;
    script.tween(ghost, { x: 9 }, 0.1, { then: () => (called = true) });
    ghost.remove();
    run(1);
    expect(called).toBe(false);
    expect(() => script.tween({ a: 1 }, { a: NaN }, 1)).toThrow('"a" can\'t become NaN');
    expect(() => script.tween({ a: 1 }, { a: 2 }, -1)).toThrow("can't take -1 seconds");
  });
});

describe("sound", () => {
  const sounds = { wind: { file: "wind", volume: 0.5, group: "surroundings" as const }, brook: { file: "brook" }, theme: { file: "theme", group: "music" as const }, bell: { file: "bell" } };

  it("is louder nearby, and has a side", async () => {
    const { world, root, run } = await open([{ kind: "Camera", name: "camera" }, { kind: "Sound", sound: "wind" }, { kind: "Sound", sound: "brook", x: 50, reach: 100 }], { sounds });
    const heard = () => world.sound.around.map(({ sound, volume, side }) => ({ sound, volume, side }));
    expect(heard()).toEqual([{ sound: "wind", volume: 0.5, side: 0 }, { sound: "brook", volume: 0.25, side: 0.5 }]);
    expect(lookAt(world).hears).toEqual(["wind", "brook"]);
    root.find("camera").x = -60;
    run(STEP);
    expect(heard()[1]).toMatchObject({ volume: 0 });
    expect(lookAt(world).hears).toEqual(["wind"]);
    const played: string[] = [];
    world.sound.on("play", ({ sound, volume }) => played.push(`${sound} ${volume}`));
    world.sound.play("bell", { volume: 0.5 });
    world.sound.play("bell", { from: { x: 900, y: 0 } });
    expect(played).toEqual(["bell 0.5"]);
    expect(() => world.sound.play("gong")).toThrow('there is no sound "gong"');
  });

  it("keeps the music of a room until another room has other music", async () => {
    const music = (sound: string): NodeFile => ({ kind: "Sound", sound, music: true });
    const { world, run } = await open([music("theme")], { sounds, scenes: { quiet: {}, same: { children: [music("theme")] }, other: { children: [music("bell")] } } });
    const changes: (string | undefined)[] = [];
    world.sound.on("music", (now) => changes.push(now?.sound));
    for (const room of ["quiet", "same", "other"]) {
      world.go(room);
      run(1);
      expect(world.room).toBe(room);
    }
    world.sound.stopMusic();
    expect(changes).toEqual(["bell", undefined]);
    expect(lookAt(world).hears).toEqual([]);
  });

  it("says what is wrong in a file", async () => {
    await expect(open([{ kind: "Sound" }])).rejects.toThrow("a Sound needs a sound");
    await expect(open([{ kind: "Sound", sound: "gong" }], { sounds })).rejects.toThrow('there is no sound "gong"');
    await expect(open([], { sounds: { wind: { file: "wind", group: "loud" as never } } })).rejects.toThrow('there is no group "loud"');
    await expect(open([], { sounds: { wind: { file: "wind", speed: 0 } } })).rejects.toThrow("sound wind: its speed has to be above 0");
    await expect(open([], { sounds: { theme: { file: "theme", group: "music", speed: 2 } } })).rejects.toThrow("music always has its own speed");
  });
});

describe("the pictures of a room", () => {
  const scenes: ProjectFile["scenes"] = {
    hero: { kind: "Character", children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "hero", play: "walk-down" }], scripts: { Walk: {} } },
    cave: { children: [{ kind: "Sprite", sheet: "far" }] },
    loop: { children: [{ scene: "loop" }] },
  };
  const animations = { hero: { "walk-down": { sheet: "strip" }, "stand-down": { sheet: "strip" }, "wave": { sheet: "spare" } } };

  it("are known before it opens, with whoever comes along", async () => {
    const { world, run } = await open([dot(), { name: "things", children: [{ scene: "hero" }] }], { scenes, animations }, { Walk });
    const needed = () => [...world.sheetsNeeded].sort();
    expect(needed()).toEqual(["dot", "spare", "strip"]);
    world.go("cave", { who: world.player! });
    expect(needed()).toEqual(["far", "spare", "strip"]);
    while (world.fade < 1) world.update(STEP);
    // Dark, and still the old room: here is the time to wait for them.
    expect([world.room, world.ready]).toEqual(["start", false]);
    world.update(STEP);
    expect([world.room, world.ready]).toEqual(["cave", true]);
    run(1);
    expect(needed()).toEqual(["far", "spare", "strip"]);
    expect([...sheetsIn(world.project, { scene: "loop" })]).toEqual([]);
    // What only a script shows can be named too.
    expect([...sheetsIn(world.project, { children: [{ uses: ["spare"] }] })]).toEqual(["spare"]);
    await expect(open([{ uses: ["nothing"] }])).rejects.toThrow('there is no sheet "nothing"');
  });
});

describe("the camera", () => {
  it("follows anyone, and lets them move in the middle without it", async () => {
    const { world, root, run } = await open([{ kind: "Camera", name: "eye", free: 0.5 }, { name: "fox" }, { name: "owl", x: 30 }]);
    const eye = root.find("eye", Camera), fox = root.find("fox");
    eye.target = fox;
    run(STEP);
    // The screen is 200 wide, so the free part goes 50 to each side.
    fox.x = 45;
    run(STEP);
    expect(world.view.x).toBe(0);
    fox.x = 55;
    run(STEP);
    expect(world.view.x).toBe(55);
    eye.smooth = 10;
    fox.x = 110;
    run(0.1);
    expect(world.view.x).toBeGreaterThan(70);
    expect(world.view.x).toBeLessThan(100);
    // It doesn't stop as soon as they are in the free part again.
    run(1);
    expect(Math.abs(world.view.x - 110)).toBeLessThan(1);
    eye.target = root.find("owl");
    run(2);
    expect(Math.abs(world.view.x - 30)).toBeLessThan(1);
    eye.target.remove();
    run(2);
    expect(world.view.x).toBe(0);
    await expect(open([{ kind: "Camera", free: 2 }])).rejects.toThrow("free: it has to be from 0 to 1");
  });

  it("rests at the edge of the room, and not on the way to someone in the corner", async () => {
    const { world, root, run } = await open([{ kind: "Camera", name: "eye", free: 0.5, limits: [-150, -50, 150, 50] }, { name: "fox" }]);
    const eye = root.find("eye", Camera), fox = root.find("fox");
    eye.target = fox;
    run(STEP);
    fox.x = 140;
    run(STEP);
    const before = world.view.x;
    fox.x = 120;
    run(STEP);
    expect([before, world.view.x]).toEqual([0, 0]);
  });
});
