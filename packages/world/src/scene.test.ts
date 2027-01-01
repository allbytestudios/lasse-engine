import { describe, expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Play } from "./play";
import { readRecording, type Recording } from "./recording";
import { Script } from "./script";
import { World } from "./world";

/** A fight without pictures: every tap is a hit. */
class Fight extends Script {
  enemy = "bear";
  health = 3;
  places: string[] = [];
  override ready() {
    this.node.x = this.health;
    this.world.taps.on("tap", ({ x, y }) => {
      this.places.push(`${x},${y}`);
      this.node.x = --this.health;
      if (this.health === 0) this.report("finished", { winner: "fox" });
    });
  }
}
class Busy extends Script {
  health = 1;
  override ready() { this.world.keys.on("press", () => this.talk({ lines: ["Wait."] })); }
}
const camera = (x: number, more = {}): NodeFile => ({ kind: "Camera", x, ...more });
const scenes: Record<string, NodeFile> = {
  fight: { scripts: { Fight: {} } },
  two: { scripts: { Fight: {}, Busy: {} } },
  eye: { children: [camera(5)] },
  // The inner scene comes first in the tree, and the room's own camera lies deeper in its folders.
  room: { children: [{ scene: "eye", name: "first" }, { name: "a", children: [{ name: "b", children: [camera(70, { zoom: 2 })] }] }] },
  "deep/inner/eye": { children: [camera(1)] },
  folders: { children: [{ scene: "deep/inner/eye" }] },
  only: { children: [{ scene: "eye", name: "first", x: 100 }] },
};
const project: ProjectFile = { sheets: {}, scenes }, scripts = { Fight, Busy };
const start = (scene: string, more = {}) => Play.start({ project, scripts, start: scene, seed: "a", screen: { width: 200, height: 100 }, ...more });
async function again(recording: Recording) {
  const world = await World.replay({ project, scripts }, readRecording(JSON.stringify(recording)));
  while (world.replaying) world.update(0);
  return world;
}

describe("a scene on its own", () => {
  it("has its point 0, 0 in the middle when there's no camera", async () => {
    const { world } = await start("fight");
    expect(world.view).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it("is shown by the camera in the fewest scenes, wherever it is in the tree", async () => {
    expect((await start("room")).world.view).toEqual({ x: 70, y: 0, zoom: 2 });
    const { world } = await start("only");
    expect(world.view).toEqual({ x: 105, y: 0, zoom: 1 });
    world.root.find("first").remove();
    expect(world.view.x).toBe(0);
  });

  it("can be in a folder, which isn't a part of its node's name", async () => {
    expect((await start("folders")).world.root.find("eye").name).toBe("eye");
    expect((await start("deep/inner/eye")).world.root.name).toBe("eye");
  });

  it("takes settings, and says which ones there are", async () => {
    const play = await start("fight", { settings: { enemy: "wolf", health: 1 } });
    expect(play.world.root.script(Fight)).toMatchObject({ enemy: "wolf", health: 1 });
    expect(play.world.root.x).toBe(1);
    await expect(start("fight", { settings: { enemi: "wolf" } })).rejects.toThrow('settings of fight: there is no "enemi". There is "enemy", "health", "places"');
    await expect(start("fight", { settings: { health: "3" } })).rejects.toThrow('settings of fight, health: expected something like 3, not "3"');
    await expect(start("eye", { settings: { a: 1 } })).rejects.toThrow("has no script with settings");
    expect((await start("two", { settings: { "Busy.health": 9 } })).world.root.script(Busy).health).toBe(9);
    await expect(start("two", { settings: { health: 9 } })).rejects.toThrow('"Fight.health"');
  });

  it("reports what has happened", async () => {
    const play = await start("fight", { settings: { health: 1 } }), heard: unknown[] = [];
    play.world.on("report", (what) => heard.push(what));
    play.tap(100, 50);
    expect(heard).toEqual([{ name: "finished", value: { winner: "fox" } }]);
  });
});

describe("taps", () => {
  it("say where in the room they were, and come back in a recording with the settings", async () => {
    const play = await start("fight", { settings: { health: 9 } });
    play.tap(100, 50);
    play.wait(0.1);
    play.world.prepare({ do: "settings", values: { health: 5 } });
    play.tap(0, 0);
    play.tap(200.4, 100);
    const script = play.world.root.script(Fight), { recording } = play;
    expect([script.places, script.health]).toEqual([["0,0", "-100,-50", "100,50"], 3]);
    expect(recording.settings).toEqual({ health: 9 });
    const world = await again(recording), same = world.root.script(Fight);
    expect([world.differs, same.places, same.health, world.recording.entries]).toEqual([undefined, script.places, 3, recording.entries]);
  });

  it("belong to the conversation while there is one", async () => {
    const play = await start("two");
    play.press("use");
    expect(play.world.keysOf).toBe("talk");
    play.tap(1, 1);
    expect(play.world.root.script(Fight).places).toEqual([]);
  });

  it("are checked when a recording is read", async () => {
    const { recording } = await start("fight");
    expect(() => readRecording(JSON.stringify({ ...recording, steps: 1, entries: [[1, "tap", 3]] }))).toThrow("expected a list");
  });
});
