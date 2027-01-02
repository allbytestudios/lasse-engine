import { expect, it } from "vitest";
import { catchUp, TooLong } from "./catch-up";
import type { ProjectFile } from "./files";
import { Play } from "./play";
import { Script } from "./script";
import { World } from "./world";

class Count extends Script { count = 0; by = 1; override update() { this.count += this.by; } }
const project = { sheets: {}, scenes: { one: { scripts: { Count: {} } } } } as unknown as ProjectFile;

it("plays up to the end of a recording, and the game goes on from there", async () => {
  const play = await Play.start({ project, scripts: { Count }, start: "one", seed: 1 });
  play.wait(20);
  class Twice extends Count { override by = 2; }
  const world = await World.replay({ project, scripts: { Count: Twice } }, play.recording);
  await catchUp(world);
  expect([world.replaying, world.steps, world.root.script(Twice).count]).toEqual([false, 1200, 2400]);
  world.update(1 / 60);
  expect(world.steps).toBe(1201);
  const slow = await World.replay({ project, scripts: { Count } }, play.recording);
  await catchUp(slow, -1).then(() => expect(slow.replaying).toBe(false), (error) => expect(error).toBeInstanceOf(TooLong));
});
