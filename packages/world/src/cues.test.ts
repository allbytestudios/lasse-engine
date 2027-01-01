import { Draw } from "@lasse-engine/wasm";
import { describe, expect, it } from "vitest";
import { AnimatedSprite, Script, World, type AnimationFile, type NodeFile, type Scripts } from ".";

const STEP = 1 / 60;
// Cells and places differ on purpose: frame 2 is cell 7.
const swing: AnimationFile = { sheet: "s", frames: [5, 6, 7, 4], framesPerSecond: 10, repeat: "once" };
async function open(animation: AnimationFile, node: NodeFile = {}, scripts: Scripts = {}, others: Record<string, AnimationFile> = {}) {
  const world = await World.open({
    project: {
      sheets: { s: { image: "s", columns: 8 } }, sounds: { swish: { file: "swish", volume: 0.5 } }, animations: { a: { go: animation, still: { sheet: "s", frames: [0] }, ...others } },
      scenes: { start: { children: [{ kind: "AnimatedSprite", name: "who", animations: "a", play: "still", ...node }] } },
    }, start: "start", scripts, screen: { width: 200, height: 100 }, seed: 1,
  });
  const who = world.root.find("who", AnimatedSprite), heard: string[] = [];
  let steps = 0;
  world.on("step", () => steps++);
  who.on("cue", ({ name, frame }) => heard.push(`${name} ${frame} @${steps}`));
  who.on("end", (name) => heard.push(`end ${name} @${steps}`));
  world.sound.on("play", ({ sound, volume }) => heard.push(`${sound} ${volume} @${steps}`));
  const run = (seconds: number, dt = STEP) => { for (let i = 0; i < Math.round(seconds / dt); i++) world.update(dt); };
  run(STEP);
  steps = 0;
  return { world, who, heard, run, start: () => who.play("go") };
}
const names = (heard: string[]) => heard.map((one) => one.split(" @")[0]);
const when = (heard: string[], what: string) => heard.filter((one) => one.startsWith(what)).map((one) => Number(one.split("@")[1]));

describe("cues", () => {
  it("come at a frame or at a time, as a name, a sound, or both", async () => {
    const { heard, run, start } = await open({ ...swing, cues: [{ frame: 2, name: "hit", sound: "swish", volume: 0.5 }, { at: 0.25, name: "late" }, { frame: 0, name: "first" }] });
    start();
    run(1);
    expect(names(heard)).toEqual(["first 0", "swish 0.25", "hit 2", "late 2", "end go"]);
    const [hit] = when(heard, "hit"), [late] = when(heard, "late");
    expect(Math.abs(hit! - 12)).toBeLessThanOrEqual(1);
    expect(late! - hit!).toBe(3);
  });

  it("move by a shift in seconds of the game, while their place goes along with the speed", async () => {
    const at = async (speed: number) => {
      const { who, heard, run, start } = await open({ ...swing, framesPerSecond: 5, cues: [{ frame: 2, name: "hit" }, { frame: 2, name: "early", shift: -0.1 }, { at: 0.4, name: "timed" }] });
      who.speed = speed;
      start();
      run(3);
      return ["hit", "early", "timed"].map((name) => when(heard, name)[0]!);
    };
    const [hit, early, timed] = await at(1), [fast, fastEarly, fastTimed] = await at(2);
    expect([hit! - early!, fast! - fastEarly!]).toEqual([6, 6]);
    expect([timed, fastTimed]).toEqual([hit, fast]);
    expect(Math.abs(hit! - 2 * fast!)).toBeLessThanOrEqual(1);
  });

  it("stay in the animation when a shift reaches outside it", async () => {
    const cues = [{ frame: 0, name: "before", shift: -0.05 }, { frame: 3, name: "after", shift: 0.3 }];
    const once = await open({ ...swing, cues });
    once.start();
    once.run(1);
    expect(names(once.heard)).toEqual(["before 0", "after 3", "end go"]);
    const loop = await open({ ...swing, repeat: "loop", cues });
    loop.start();
    loop.run(1);
    // At once, and then always a little before the next round.
    const [first, second, third] = when(loop.heard, "before");
    expect(first).toBeLessThanOrEqual(1);
    expect([second, third].map((step, i) => Math.abs(step! - (21 + i * 24)) <= 1)).toEqual([true, true]);
    expect(Math.abs(when(loop.heard, "after")[0]! - 36)).toBeLessThanOrEqual(1);
  });

  it("aren't lost or doubled, however fast it goes", async () => {
    for (const speed of [0.3, 1, 7, 40]) {
      const { who, heard, run, start } = await open({ ...swing, repeat: "loop", cues: [{ frame: 0, name: "a" }, { frame: 1, name: "b" }, { at: 0.35, name: "c" }] });
      who.speed = speed;
      start();
      run(10);
      const rounds = (10 * speed) / 0.4;
      for (const name of ["a", "b", "c"]) expect(Math.abs(when(heard, name).length - rounds)).toBeLessThanOrEqual(1);
      expect(names(heard).slice(0, 6)).toEqual(["a 0", "b 1", "c 3", "a 0", "b 1", "c 3"]);
    }
  });

  it("come on the way there at a frame, and on the way back at a time", async () => {
    const { heard, run, start } = await open({ ...swing, repeat: "back-and-forth", cues: [{ frame: 1, name: "there" }, { at: 0.55, name: "back" }] });
    start();
    run(0.6);
    expect(names(heard)).toEqual(["there 1", "back 5"]);
  });

  it("don't come for what was jumped over, or after another animation began", async () => {
    const cues = [{ frame: 1, name: "one" }, { frame: 3, name: "three" }];
    const jumped = await open({ ...swing, cues });
    jumped.start();
    jumped.who.frame = 2;
    jumped.run(1);
    expect(names(jumped.heard)).toEqual(["three 3", "end go"]);
    jumped.start();
    jumped.run(0.2);
    jumped.who.play("still");
    jumped.run(1);
    expect(names(jumped.heard).slice(2)).toEqual(["one 1"]);
  });

  it("stand still while it does", async () => {
    const { who, heard, run, start } = await open({ ...swing, cues: [{ frame: 2, name: "hit" }] });
    start();
    run(0.1);
    who.playing = false;
    run(1);
    expect(heard).toEqual([]);
    who.playing = true;
    run(1);
    expect(names(heard)).toEqual(["hit 2", "end go"]);
  });

  it("may remove the sprite, or start another animation", async () => {
    const cues = [{ frame: 3, name: "last" }, { frame: 3, name: "never" }];
    const gone = await open({ ...swing, cues });
    gone.who.on("cue", () => gone.who.remove());
    gone.start();
    gone.run(1);
    expect(names(gone.heard)).toEqual(["last 3"]);
    const other = await open({ ...swing, cues: [{ at: 0.4, name: "last" }] });
    other.who.on("cue", () => other.who.play("still"));
    other.start();
    other.run(1);
    expect(names(other.heard)).toEqual(["last 3"]);
  });

  it("are heard by a script", async () => {
    let hits = 0;
    class Hitter extends Script<AnimatedSprite> { override ready() { this.node.on("cue", ({ name, animation }) => { if (name === "hit" && animation === "go") hits++; }); } }
    const { run } = await open({ ...swing, cues: [{ frame: 2, name: "hit" }] }, { play: "go", scripts: { Hitter: {} } }, { Hitter });
    run(1);
    expect(hits).toBe(1);
  });

  it("tell a sound how much of the step was still to go, so that its time is exact", async () => {
    for (const at of [0.101, 0.105, 0.11, 0.115, 0.123, 0.2]) {
      for (const speed of [1, 1.7]) {
        const { world, who, run, start } = await open({ ...swing, cues: [{ at, sound: "swish" }] });
        let steps = 0;
        const times: number[] = [];
        world.on("step", () => steps++);
        world.sound.on("play", ({ wait = 0 }) => times.push((steps + 1) * STEP + wait));
        who.speed = speed;
        start();
        run(1);
        // Always one step late, whatever lies between two steps.
        expect(times).toEqual([expect.closeTo(at / speed + STEP, 5)]);
      }
    }
  });

  it("can be changed by a tool while the animation plays", async () => {
    const { world, heard, run, start } = await open({ ...swing, repeat: "loop", cues: [{ at: 0.1, name: "old" }] });
    start();
    run(0.2);
    world.setCues("a", "go", [{ at: 0.05, name: "early" }, { at: 0.3, name: "new" }]);
    run(0.4);
    // What lies behind comes in the next round, and what lies ahead in this one.
    expect(names(heard)).toEqual(["old 1", "new 3", "early 0"]);
    expect(() => world.setCues("a", "go", [{ at: 9, name: "x" }])).toThrow("isn't in the animation");
    world.setCues("a", "go", []);
    run(1);
    expect(heard.length).toBe(3);
  });

  it("say what is wrong in a file", async () => {
    const wrong = (cue: object) => open({ ...swing, cues: [cue as never] });
    await expect(wrong({ frame: 4, name: "x" })).rejects.toThrow("there is no frame 4. It is the place in `frames`, from 0 to 3");
    await expect(wrong({ name: "x" })).rejects.toThrow("it needs either `at`, in seconds from the start, or `frame`");
    await expect(wrong({ at: 0, frame: 1, name: "x" })).rejects.toThrow("it needs either");
    await expect(wrong({ at: 0.5, name: "x" })).rejects.toThrow("0.5 seconds isn't in the animation, which takes 0.4 seconds");
    await expect(wrong({ frame: 1 })).rejects.toThrow("it needs a name, a sound, or both");
    await expect(wrong({ frame: 1, sound: "swosh" })).rejects.toThrow("swosh");
    await expect(wrong({ frame: 1, name: "x", shift: -1 })).rejects.toThrow("a shift has to be shorter");
  });
});

describe("the offset of a frame", () => {
  const place = (world: World) => { const { rows } = world.drawing; return [Draw.x, Draw.y].map((column) => Math.round(rows[column]! * 100) / 100); };
  const offset: AnimationFile = { sheet: "s", frames: [{ cell: 0, offset: [4, -2] }, 1], framesPerSecond: 10 };

  it("moves only the picture, and only in that frame", async () => {
    const { world, who, run } = await open(offset, { play: "go", x: 10, y: 20 });
    expect([place(world), who.worldPosition]).toEqual([[14, 18], { x: 10, y: 20 }]);
    run(0.1);
    expect(place(world)).toEqual([10, 20]);
  });

  it("is larger, turned and mirrored with the picture", async () => {
    expect(place((await open(offset, { play: "go", scale: 2 })).world)).toEqual([8, -4]);
    expect(place((await open(offset, { play: "go", flipped: true })).world)).toEqual([-4, -2]);
    expect(place((await open({ ...offset, mirrored: true }, { play: "go" })).world)).toEqual([-4, -2]);
    expect(place((await open(offset, { play: "go", turn: 90 })).world)).toEqual([2, 4]);
  });

  it("doesn't need a time of its own", async () => {
    await expect(open({ sheet: "s", frames: [{ cell: 0, offset: [1] as never }] })).rejects.toThrow("offset");
    await expect(open({ sheet: "s", frames: [{ cell: 0, ofset: [1, 2] } as never] })).rejects.toThrow("ofset");
  });
});
