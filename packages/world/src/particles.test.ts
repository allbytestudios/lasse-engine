import { expect, it } from "vitest";
import type { NodeFile, ProjectFile } from "./files";
import { Sprite } from "./nodes";
import { Particles } from "./particles";
import { Play } from "./play";
import { Polygon } from "./board";

const open = async (given: Partial<NodeFile> = {}, more: NodeFile[] = []) => {
  const project = { sheets: { leaf: { image: "leaf", columns: 3 } }, scenes: { a: { children: [{ kind: "Particles", name: "dust", ...given }, ...more] } } } as unknown as ProjectFile;
  const play = await Play.start({ project, scripts: {}, start: "a", seed: "a" });
  return { play, dust: play.world.root.find("dust", Particles) };
};
const boxes = (dust: Particles) => dust.pieces.map((piece) => (piece.kind === "box" ? piece : undefined)!);

it("has as many as come in their life, from the start with `ahead`", async () => {
  const { play, dust } = await open({ rate: 20, life: 2 });
  play.wait(1);
  expect(dust.count).toBe(20);
  play.wait(4);
  expect([39, 40, 41]).toContain(dust.count);
  const full = await open({ rate: 20, life: 2, ahead: 10 });
  full.play.wait(1 / 60);
  expect([39, 40, 41]).toContain(full.dust.count);
  expect(full.dust.pieces).toHaveLength(full.dust.count);
});

it("lets them fly, fall, shrink and change their color on the way", async () => {
  const { play, dust } = await open({ active: false, life: 1, speed: 100, toward: [1, 0], pull: [0, 200], sizes: [1, 0.5], alphas: [1, 0], colors: ["#000000", "#ff8000"] });
  play.wait(0.1);
  expect(dust.count).toBe(0);
  const ended: number[] = [];
  dust.on("end", () => ended.push(dust.count));
  dust.burst(3);
  play.wait(0.5);
  for (const { x, y, width, color } of boxes(dust)) {
    expect([x, y, width]).toEqual([expect.closeTo(50), expect.closeTo(25), expect.closeTo(6)]);
    expect(color).toMatch(/^#(7f|80)400080$/);
  }
  play.wait(1);
  expect([dust.count, ended]).toEqual([0, [0]]);
});

it("stays inside what it was given", async () => {
  const { play, dust } = await open({ active: false, from: [40, 10], speed: [10, 20], toward: [0, 1], spread: 30, life: [1, 2] });
  dust.burst(200);
  const before = boxes(dust);
  expect(before.every(({ x, y }) => Math.abs(x) <= 20 && Math.abs(y) <= 5)).toBe(true);
  expect(Math.max(...before.map(({ x }) => x))).toBeGreaterThan(15);
  play.wait(0.5);
  for (const [i, { x, y }] of boxes(dust).entries()) {
    const right = x - before[i]!.x, down = y - before[i]!.y, far = Math.hypot(right, down);
    expect(far).toBeGreaterThan(4.99);
    expect(far).toBeLessThan(10.01);
    expect(Math.abs(Math.atan2(right, down)) * 180 / Math.PI).toBeLessThan(30.01);
  }
});

it("uses pictures again, counts as one thing, and leaves the chance of the game alone", async () => {
  const { play, dust } = await open({ sheet: "leaf", cells: [1, 2], rate: 30, life: 0.5, spin: [-90, 90] });
  play.wait(3);
  const all = dust.children as Sprite[], seen = all.filter(({ visible }) => visible);
  expect([seen.length === dust.count, all.length <= 17, seen.every(({ cell }) => cell === 1 || cell === 2), dust.pieces]).toEqual([true, true, true, []]);
  expect(play.inside().map(({ node }) => node)).toEqual(["dust"]);
  const without = await open({ active: false });
  without.play.wait(3);
  expect(play.world.random.next()).toBe(without.play.world.random.next());
  const again = await open({ sheet: "leaf", cells: [1, 2], rate: 30, life: 0.5, spin: [-90, 90] });
  again.play.wait(3);
  expect((again.dust.children as Sprite[]).map(({ x, y }) => [x, y])).toEqual(all.map(({ x, y }) => [x, y]));
});

it("says what is wrong", async () => {
  await expect(open({ rate: 5000, life: 1, ahead: 1 }).then(({ play }) => play.wait(1))).rejects.toThrow("more than 1000 particles");
  await expect(open({ life: 0 })).rejects.toThrow("needs a life above 0");
  await expect(open({ colors: ["red"] })).rejects.toThrow('It has to be like "#ff8080"');
  await expect(open({ alphas: [-1] })).rejects.toThrow("needs numbers of 0 or more as its alphas");
});

it("has a filled form with corners", async () => {
  const { play } = await open({}, [{ kind: "Polygon", name: "beam", corners: [[0, 0], [40, 0], [20, 30]], color: "#ffffff80" } as unknown as NodeFile]), beam = play.world.root.find("beam", Polygon);
  expect(beam.pieces).toEqual([{ kind: "shape", x: 0, y: 0, color: "#ffffff80", corners: [0, 0, 40, 0, 20, 30] }]);
  expect(() => (beam.corners = [{ x: 0, y: 0 }])).toThrow("at least three corners");
  await expect(open({}, [{ kind: "Polygon" } as NodeFile])).rejects.toThrow("a Polygon needs its corners");
});
