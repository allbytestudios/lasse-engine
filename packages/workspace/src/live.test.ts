import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Live, Refusal, type Line } from "./live";

type Hear = Parameters<Line["listen"]>[0];
type Sent = Parameters<Line["send"]>[0];

/** A folder that exists only here. `hold` keeps answers back until it is called again. */
async function start(begin: Record<string, string>) {
  let hear!: Hear, version = 10, gate: Promise<void> = Promise.resolve(), release = () => {};
  const files = new Map(Object.entries(begin).map(([path, text]) => [path, { text, version: 1 }])), sent: Sent[] = [], received: string[][] = [];
  const everything = () => ({ title: "game", files: Object.fromEntries(files) });
  const put = (path: string, text?: string) => {
    version++;
    if (text === undefined) files.delete(path);
    else files.set(path, { text, version });
    hear.change({ path, version, ...(text !== undefined && { text }) });
    return version;
  };
  const line: Line = {
    listen(given) { hear = given; hear.all(everything()); return () => {}; },
    async send(change) {
      sent.push(change);
      const now = files.get(change.path);
      if (change.path === "bad.ts") throw new Refusal("no");
      if ((now?.version ?? 0) !== change.version) return { old: true, version: now?.version ?? version, ...(now && { text: now.text }) };
      const answer = { version: put(change.path, change.text) };
      await gate;
      return answer;
    },
  };
  const live = await Live.open(line);
  live.on("received", (paths) => received.push(paths));
  return {
    live, project: live.files, files, sent, received, put, hear, everything,
    hold: () => void (gate = new Promise((done) => (release = done))), letGo: () => release(),
    text: (path: string) => files.get(path)?.text, pass: (time = 500) => vi.advanceTimersByTimeAsync(time),
  };
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("takes over what changes in the folder, and sends nothing back", async () => {
  const { project, put, sent, received, pass } = await start({ "a.ts": "a", "b.ts": "b" });
  const changed: string[] = [];
  project.on("change", (path) => changed.push(path));
  put("a.ts", "a2");
  put("c.ts", "c");
  put("b.ts");
  await pass();
  expect([project.paths, project.textOf("a.ts"), project.textOf("c.ts"), project.isChanged("a.ts")]).toEqual([["a.ts", "c.ts"], "a2", "c", false]);
  expect([changed, received, sent]).toEqual([["a.ts"], [["a.ts"], ["c.ts"], ["b.ts"]], []]);
});

it("sends what is typed, made, moved and deleted here", async () => {
  const { project, live, text, sent, received, pass } = await start({ "a.ts": "a", "b.ts": "b" });
  project.write("a.ts", "a1");
  project.write("a.ts", "a12");
  expect(live.unsent).toEqual(["a.ts"]);
  await pass();
  expect([text("a.ts"), sent.length]).toEqual(["a12", 1]);
  project.make("c.ts", "c");
  project.remove("b.ts");
  await project.move("a.ts", "far/a.ts");
  await pass();
  expect([text("c.ts"), text("b.ts"), text("a.ts"), text("far/a.ts")]).toEqual(["c", undefined, undefined, "a12"]);
  expect([live.unsent, received]).toEqual([[], []]);
});

it("keeps what is typed while an older version is on its way", async () => {
  const { project, live, text, hold, letGo, received, pass } = await start({ "a.ts": "a" });
  hold();
  project.write("a.ts", "a1");
  await pass();
  project.write("a.ts", "a12");
  letGo();
  await pass();
  expect([text("a.ts"), project.textOf("a.ts"), live.conflicts.size, received]).toEqual(["a12", "a12", 0, []]);
});

it("asks when a file changed on both sides", async () => {
  const { project, live, put, text, pass } = await start({ "a.ts": "a", "b.ts": "b" });
  for (const [path, which, now] of [["a.ts", "mine", "here"], ["b.ts", "theirs", "there"]] as const) {
    project.write(path, "here");
    put(path, "there");
    await pass();
    expect([[...live.conflicts], text(path), project.textOf(path)]).toEqual([[path], "there", "here"]);
    live.choose(path, which);
    await pass();
    expect([live.conflicts.size, text(path), project.textOf(path)]).toEqual([0, now, now]);
  }
});

it("goes on after the connection was lost, in both directions", async () => {
  const { project, live, files, hear, everything, text, pass } = await start({ "a.ts": "a", "b.ts": "b", "c.ts": "c" });
  hear.lost();
  project.write("a.ts", "a1");
  await pass();
  expect([live.connected, text("a.ts")]).toEqual([false, "a"]);
  // The program was started again and counts from elsewhere.
  files.set("a.ts", { text: "a", version: 2 });
  files.set("b.ts", { text: "b2", version: 1 });
  files.delete("c.ts");
  hear.all(everything());
  await pass();
  expect([live.connected, text("a.ts"), project.textOf("b.ts"), project.paths]).toEqual([true, "a1", "b2", ["a.ts", "b.ts"]]);
});

it("says what can't be saved, and doesn't try it forever", async () => {
  const { project, live, sent, text, pass } = await start({ "a.ts": "a" });
  project.make("bad.ts", "x");
  project.write("a.ts", "a1");
  await pass(10_000);
  expect([[...live.refused], text("a.ts"), sent.filter(({ path }) => path === "bad.ts").length]).toEqual([[["bad.ts", "no"]], "a1", 1]);
});

it("never empties the project", async () => {
  const { project, live, put, text, pass } = await start({ "a.ts": "a" });
  put("a.ts");
  await pass();
  expect([project.paths, [...live.conflicts], text("a.ts")]).toEqual([["a.ts"], ["a.ts"], undefined]);
  live.choose("a.ts", "mine");
  await pass();
  expect(text("a.ts")).toBe("a");
});
