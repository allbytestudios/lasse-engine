import { expect, it } from "vitest";
import type { DialogueFile, NodeFile, ProjectFile, SpeakOptions } from ".";
import { Play, Script, World } from ".";

class Ben extends Script {
  static options: SpeakOptions = {};
  static answered: unknown;
  override ready() { this.world.keys.on("press", (key) => { if (key === "use") Ben.answered = this.speak("ben", Ben.options); }); }
}
const room: NodeFile = { children: [{ name: "ben", scripts: { Ben: {} } }] };
const people = { ben: { name: "Old Ben", portraits: { usual: "ben", happy: "ben-happy" } }, ann: { name: "Ann" } };
const project = (ben: DialogueFile, more = {}): ProjectFile => ({ sheets: {}, scenes: { one: room }, people, dialogues: { ben }, ...more });
async function start(ben: Omit<DialogueFile, "who">, options: SpeakOptions = {}, seed = 1) {
  Ben.options = options;
  return Play.start({ project: project({ who: "ben", ...ben }), scripts: { Ben }, start: "one", seed });
}
/** Starts a dialogue and goes through it. Takes these answers. Gives all that was said. */
function talk(play: Play, ...answers: number[]): string[] {
  const said: string[] = [];
  play.press("use");
  while (play.world.talk.open) {
    play.wait(2);
    const { line, choices } = play.world.talk.now!;
    said.push(line.text);
    if (choices.length > 0) for (let i = answers.shift() ?? 0; i > 0; i--) play.press("down");
    play.press("use");
  }
  return said;
}

it("shows who speaks, with a face that fits", async () => {
  const play = await start({ says: [{ lines: ["Hello", { text: "Good!", mood: "happy" }, { text: "Hm", who: "ann" }] }] }), seen: unknown[] = [];
  play.press("use");
  while (play.world.talk.open) {
    play.wait(1);
    seen.push(play.world.talk.now!.line);
    play.press("use");
  }
  expect(seen).toEqual([{ text: "Hello", who: "Old Ben", portrait: "ben" }, { text: "Good!", who: "Old Ben", portrait: "ben-happy" }, { text: "Hm", who: "Ann" }]);
});

it("says what fits what the game remembers", async () => {
  const play = await start({ says: [
    { when: { story: 0 }, lines: ["beginning"] }, { when: { story: { from: 2, to: 3 } }, lines: ["middle"] },
    { when: { story: { from: 4 }, met: true }, lines: ["friend"] }, { when: { story: { from: 4 }, met: { not: true } }, lines: ["stranger"] },
  ] }), { memory, dialogues } = play.world, heard: unknown[] = [];
  for (const story of [undefined, 1, 2, 3, 4, "x"]) {
    if (story !== undefined) memory.set("story", story);
    heard.push(dialogues.has("ben") ? talk(play)[0] : (talk(play), Ben.answered));
  }
  memory.set("story", 5), memory.set("met", true);
  expect([...heard, ...talk(play)]).toEqual(["beginning", undefined, "middle", "middle", "stranger", undefined, "friend"]);
});

it("doesn't say the same twice in a row, also in other words and after loading", async () => {
  const play = await start({ says: [{ lines: ["a"], or: [["b"]] }, { id: "see", lines: ["c"] }] });
  let last = "";
  const all = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const [now] = talk(play);
    expect(now).not.toBe(last);
    all.add((last = now!));
  }
  expect([...all].sort()).toEqual(["a", "b", "c"]);
  const memory = JSON.parse(JSON.stringify(Object.fromEntries(play.world.memory)));
  for (let seed = 0; seed < 10; seed++) {
    const next = await Play.start({ project: play.world.project, scripts: { Ben }, start: "one", seed, memory });
    expect(talk(next)).not.toEqual([last]);
  }
});

it("goes on with the answer, remembers it, and says something important first and once", async () => {
  const does: string[] = [], over: string[] = [];
  const play = await start({
    says: [
      { lines: ["weather"] },
      { id: "tea", once: true, first: true, lines: ["Hi", "Tea?"], choices: [{ text: "Yes", to: "yes", remember: { tea: true, cups: { add: 2 } } }, { text: "No" }, { text: "Again", to: "ask" }], remember: { asked: true } },
    ],
    answers: { yes: { lines: ["Here"], does: "give", remember: { cups: { add: 1 } } }, ask: { lines: ["Tea?"], choices: [{ text: "Yes", to: "yes" }, { text: "Again", to: "ask" }, { text: "Money", when: { coins: { from: 5 } } }] } },
  }, { does: (what) => does.push(what), then: () => over.push("over") });
  play.press("use");
  // Someone who goes away in the middle hears it again.
  play.world.talk.cancel();
  expect([over, play.world.memory.size]).toEqual([[], 0]);
  expect(talk(play, 2, 1, 0)).toEqual(["Hi", "Tea?", "Tea?", "Tea?", "Here"]);
  expect([does, over, play.world.memory.get("cups"), play.world.memory.get("asked")]).toEqual([["give"], ["over"], 1, true]);
  expect([talk(play), talk(play)]).toEqual([["weather"], ["weather"]]);
  const other = await start({ ...play.world.project.dialogues!.ben! });
  expect(talk(other, 0)).toEqual(["Hi", "Tea?", "Here"]);
  expect([other.world.memory.get("tea"), other.world.memory.get("cups")]).toEqual([true, 3]);
});

it("can be cancelled", async () => {
  const over: string[] = [], play = await start({ says: [{ lines: ["a", "b"] }] }, { then: () => over.push("over") });
  play.press("use");
  (Ben.answered as () => void)();
  expect([play.world.talk.open, over]).toEqual([false, []]);
});

it("is the same in a recording", async () => {
  const play = await start({ says: [{ lines: ["a", "b"] }, { lines: ["c"] }] });
  for (let i = 0; i < 5; i++) talk(play);
  const again = await World.replay({ project: play.world.project, scripts: { Ben } }, play.recording);
  while (again.replaying) again.update(0);
  expect([again.differs, [...again.memory]]).toEqual([undefined, [...play.world.memory]]);
});

it("says where a mistake is", async () => {
  const wrong = async (ben: unknown, message: string, more = {}) => expect(World.open({ project: project(ben as DialogueFile, more), start: "one", scripts: { Ben } })).rejects.toThrow(message);
  const says = (remark: object, more = {}) => ({ who: "ben", says: [{ lines: ["Hi"], ...remark }], ...more });
  await wrong({ who: "bne", says: [] }, 'dialogue ben, who: there is no person "bne"');
  await wrong(says({ lines: [] }), "dialogue ben, says, 1, lines: there has to be a line");
  await wrong(says({ lines: ["Hi", " "] }), "dialogue ben, says, 1, lines, 2: it is empty");
  await wrong(says({ lines: [{ text: "Hi", mood: "sad" }] }), 'dialogue ben, says, 1, lines, 1, mood: there is no portrait "sad"');
  await wrong({ says: [{ lines: [{ text: "Hi", mood: "sad" }] }] }, "nobody says this line");
  await wrong(says({ once: true }), "needs an id");
  await wrong(says({ id: "1" }), "it needs a letter");
  await wrong({ says: [{ id: "a", lines: ["1"] }, { id: "a", lines: ["2"] }] }, "dialogue ben, says, a, id: there is another one with it");
  await wrong(says({ choices: [{ text: "Yes", to: "tea" }] }), 'dialogue ben, says, 1, choice 1, to: there is no answer "tea"');
  await wrong(says({}, { answers: { tea: { lines: ["Tea"] } } }), "dialogue ben, answers, tea: no choice leads to it");
  await wrong(says({ when: { story: { form: 1 } } }), '"form" is not something it has');
  await wrong(says({ when: { story: {} } }), "dialogue ben, says, 1, when, story: expected a value");
  await wrong(says({ remember: { coins: { add: "5" } } }), "dialogue ben, says, 1, remember, coins: expected a number");
  await wrong(says({}), 'people, ben: "face" is not something it has', { people: { ben: { name: "Ben", face: "x" } } });
  const play = await start({ says: [] });
  expect(() => play.world.dialogues.has("bob")).toThrow('there is no dialogue "bob". There is "ben"');
});
