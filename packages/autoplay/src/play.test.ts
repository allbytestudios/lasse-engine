import { openWithoutPage } from "@lasse-engine/interface";
import { Area, Script, Walk, type NodeFile, type ProjectFile } from "@lasse-engine/world";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { mistakesIn, type Plan } from "./plan";
import { describeDiary, describeRun, play, trials } from "./play";

// A small game with fights. Bats in the cave give experience. The ogre in the hall lifts its club over the square where the hero stands, and a round later it comes down there.
type Square = [number, number];
interface Foe { name: string; health: number; most: number; hits: number; lifts: Square | null; boss: boolean }
class Hero extends Script {
  override ready() {
    const { memory } = this.world;
    this.addView("hero", () => ({ health: memory.get("health") ?? 12, most: 12, drinks: memory.get("drinks") ?? 1, level: Math.floor(((memory.get("xp") as number | undefined) ?? 0) / 2), boss: memory.get("boss") === true, dead: memory.get("health") === 0 }));
  }
}
class Bed extends Script { override ready() { this.offer({ does: "rest", then: () => { this.world.memory.set("health", 12); this.world.memory.set("drinks", 1); } }); } }
class Door extends Script {
  to = "";
  override ready() { this.offer({ does: `to ${this.to}`, by: "enter", area: this.node.find("entry", Area), then: (who) => this.world.go(this.to, { at: `from-${this.world.room}`, who }) }); }
}
class Fight extends Script {
  boss = false;
  /** Mistakes for the tests: nothing ever dies, or the hero may never hit. */
  broken = "";
  private foes: Foe[] = [];
  private at: Square = [0, 0];
  private acted = false;
  override ready() {
    const { memory } = this.world, health = () => (memory.get("health") as number | undefined) ?? 12, near = (foe: Foe) => foe.boss || this.at[0] === 0;
    if (this.boss && memory.get("boss")) return;
    this.foes = (this.boss ? ["ogre"] : ["bat", "big bat"]).map((name, i) => { const most = this.boss ? 18 : 2 + 2 * i; return { name, health: most, most, hits: this.boss ? 9 : 1, lifts: null, boss: this.boss }; });
    this.report("round");
    const hurt = (by: string, damage: number) => { memory.set("health", Math.max(0, health() - damage)); this.report("hit", { who: "hero", by, damage }); };
    this.addView("fight", () => (this.foes.length === 0 ? null : { at: this.at, acted: this.acted, foes: this.foes, squares: [[0, 0], [1, 0], [0, 1]] }));
    const on = () => this.foes.length > 0;
    this.addAction("hit", {
      about: "Hits someone", needs: { who: "text" }, can: () => !on() ? "no fight" : this.broken === "hit" ? "the sword is stuck" : !this.acted || "has acted",
      steps: function* (this: Fight, { who }: { who: string }) {
        const foe = this.foes.find(({ name }) => name === who)!;
        foe.health -= this.broken === "health" ? 0 : near(foe) ? 3 : 1;
        this.acted = true;
        this.report("hit", { who, by: "hero", damage: 3 });
        this.foes = this.foes.filter(({ health }) => health > 0);
        if (this.foes.length > 0) return;
        memory.set("xp", ((memory.get("xp") as number | undefined) ?? 0) + 1);
        if (this.boss) memory.set("boss", true);
      } as never,
    });
    this.addAction("drink", { about: "Gives health", can: () => on() && ((memory.get("drinks") as number | undefined) ?? 1) > 0 && !this.acted || "not now", *steps() { memory.set("drinks", 0); memory.set("health", Math.min(12, health() + 8)); this.acted = true; } });
    this.addAction("step", { about: "Goes to a square", needs: { to: "square" }, can: () => on() || "no fight", *steps({ to }) { this.at = [...to] as Square; } });
    this.addAction("end", {
      about: "Ends the turn", can: () => on() || "no fight", *steps() {
        for (const foe of this.foes) {
          if (!foe.boss) { hurt(foe.name, foe.hits); continue; }
          if (!foe.lifts) { foe.lifts = [...this.at]; continue; }
          if (foe.lifts.join() === this.at.join()) hurt(foe.name, foe.hits);
          foe.lifts = null;
        }
        this.acted = false;
        this.report("round");
      },
    });
  }
}
const frames = Object.fromEntries(["walk", "stand"].flatMap((what) => ["up", "upRight", "right", "downRight", "down", "downLeft", "left", "upLeft"].map((way) => [`${what}-${way}`, { sheet: "s", frames: [0] }])));
const hero: NodeFile = { kind: "Character", name: "hero", children: [{ kind: "Shape", circle: 5 }, { kind: "AnimatedSprite", name: "body", animations: "p", play: "stand-down" }], scripts: { Walk: {}, Hero: {} } };
const door = (to: string, x: number): NodeFile => ({ name: `door-${to}`, x, y: 100, scripts: { Door: { to } }, children: [{ kind: "Area", name: "entry", children: [{ kind: "Shape", box: [30, 12] }] }] });
const bed: NodeFile = { name: "bed", x: 0, y: -80, scripts: { Bed: {} }, children: [{ kind: "Solid", children: [{ kind: "Shape", box: [20, 12] }] }, { kind: "Area", name: "reach", children: [{ kind: "Shape", box: [44, 40] }] }] };
const open = (broken = "", more: NodeFile[] = [bed]) => openWithoutPage({
  scripts: { Walk, Hero, Bed, Door, Fight }, start: "home", seed: "a", build: { game: "1" }, project: { sheets: { s: { image: "s" } }, animations: { p: frames }, scenes: {
    home: { children: [hero, ...more, door("cave", -100), door("hall", 100), { name: "from-cave", x: -100, y: 40 }, { name: "from-hall", x: 100, y: 40 }] },
    cave: { scripts: { Fight: { broken } }, children: [hero, { name: "from-home", y: 0 }, door("home", 0)] },
    hall: { scripts: { Fight: { boss: true, broken } }, children: [hero, { name: "from-home", y: 0 }, door("home", 0)] },
  } } as unknown as ProjectFile,
});

const share = { divide: [{ see: "views.hero.health" }, { see: "views.hero.most" }] } as const;
const plan: Plan = {
  goals: [
    { name: "stay alive", when: { value: share, under: { dial: "rest" } }, how: [{ go: "home" }, { do: { do: "use", thing: "bed", does: "rest" } }] },
    { name: "level 2", reached: { see: "views.hero.level", atLeast: 2 }, progress: { see: "views.hero.level" }, how: [{ go: "cave" }, { roam: true }, { explore: true }] },
    { name: "ogre", after: ["level 2"], reached: { see: "views.hero.boss", is: true }, how: [{ go: "hall" }, { explore: true }] },
  ],
  situations: [{
    name: "fight", when: { see: "views.fight" }, rules: [
      { name: "out of danger", pick: { to: { from: { see: "views.fight.squares" }, if: { value: "$it", notIn: { see: "views.fight.foes.*.lifts" } }, least: { distance: ["$it", { see: "views.fight.at" }] } } }, if: { see: "views.fight.at", in: { see: "views.fight.foes.*.lifts" } }, do: { do: "game", action: "step", with: { to: "$to" } } },
      { name: "drink", if: { see: "views.hero.health", atMost: { times: [{ dial: "care" }, { recent: "hit", sum: "damage", where: { who: "hero" }, round: "round", rounds: 3, average: true }] } }, do: { do: "game", action: "drink" }, atMost: 1 },
      { name: "hit", if: { not: { see: "views.fight.acted" } }, pick: { foe: { from: { see: "views.fight.foes" }, score: [{ weight: 1, if: { see: "$it.boss" } }, { weight: 0.5, if: { see: "$it.health", atMost: 3 } }, { weight: -0.1, value: { see: "$it.health" } }] } }, do: { do: "game", action: "hit", with: { who: "$foe.name" } } },
      { name: "end", do: { do: "game", action: "end" }, ends: true },
    ],
  }],
  lost: { see: "views.hero.dead" },
  personas: { careful: { rest: 0.7, care: 2 }, bold: { rest: 0.3, care: 0 } },
};
const withRules = (change: (rules: NonNullable<Plan["situations"]>[number]["rules"]) => readonly unknown[]): Plan => ({ ...plan, situations: [{ ...plan.situations![0]!, rules: change(plan.situations![0]!.rules) as never }] });

it("plays to the end with a plan, and writes down why", async () => {
  const run = await play(await open(), plan);
  expect([run.end, run.persona, run.reached.map(({ goal }) => goal), run.findings, run.never]).toEqual(["every goal", "careful", ["level 2", "ogre"], [], []]);
  const dodged = run.diary.find(({ rule }) => rule === "out of danger")!;
  expect(dodged).toMatchObject({ for: "fight", room: "hall", did: { do: "game", action: "step", with: { to: expect.any(Array) } }, result: "done", saw: { "views.fight.at": [0, 0] } });
  // The weakest one that one blow can finish comes first.
  expect(run.diary.find(({ rule }) => rule === "hit")).toMatchObject({ did: { with: { who: "bat" } }, passed: [{ rule: "out of danger", why: "its condition isn't true" }, { rule: "drink", why: "its condition isn't true" }] });
  expect(describeDiary(run, { from: dodged.step, to: dodged.step })).toContain("fight, out of danger");
  // The same once more is the same.
  expect(await play(await open(), plan)).toEqual(run);
});

it("says that the plan is at fault when its rules do nothing, and the game when a rule is refused", async () => {
  const idle = await play(await open(), withRules((rules) => rules.slice(3)));
  expect([idle.end, idle.findings[0]]).toMatchObject(["lost", { what: "wasted turn", for: "fight", suspect: { layer: "data" } }]);
  const stuck = await play(await open("hit"), plan, { most: 60 });
  expect(stuck.findings.map(({ what, about }) => [what, about.slice(0, 50)])).toEqual([["wasted turn", expect.stringContaining('nothing was done before "end"')], ["refused", expect.stringContaining("the sword is stuck")]]);
  expect(stuck.findings[0]!.about).toContain("hit: it was refused just now");
});

it("notices that it gets nowhere, and whether something was left to do", async () => {
  const around = (how: Plan["goals"][number]["how"]): Plan => ({ ...plan, goals: [plan.goals[0]!, { name: "the moon", reached: { see: "room", is: "moon" }, patience: 12, how }] });
  const only = await play(await open(), around([{ roam: true }, { do: { do: "use", thing: "door-cave" } }, { do: { do: "use", thing: "door-home" } }]));
  expect([only.end, only.missed, only.findings.map(({ what, suspect, about }) => [what, suspect.layer, about.endsWith("Never done: home: door-hall, to hall")])]).toEqual(["stuck", ["the moon"], [["loop", "data", true]]]);
  const all = await play(await open(), around([{ explore: true }]));
  expect(all.findings[0]).toMatchObject({ what: "loop", for: "the moon", suspect: { layer: "game" }, about: expect.stringContaining("Everything that was ever possible was done") });
  const endless = await play(await open("health"), { ...plan, situations: [{ ...plan.situations![0]!, atMost: 8 }] });
  expect([endless.end, endless.findings[0]]).toMatchObject(["stuck", { what: "too long", for: "fight" }]);
  expect(describeRun(all)).toContain('LOOP for "the moon"');
});

it("finds mistakes in the plan before it plays, and misspelled paths afterwards", async () => {
  expect(mistakesIn(plan)).toEqual([]);
  // The example in the document is one that works.
  const [, example] = /## Playing to win[\s\S]*?```json\n([\s\S]*?)```/.exec(readFileSync("docs/engine/AUTOPLAY.md", "utf8").replaceAll("\r", ""))!, written = JSON.parse(example!) as Plan;
  expect([mistakesIn(written), (await play(await open(), written)).reached.map(({ goal }) => goal)]).toEqual([[], ["level 2"]]);
  const wrong = { goals: [{ name: "a", after: ["b"], reached: { see: "view.hero.level", atleast: 2 }, how: [{ go: "x", roam: true }, { do: { do: "fly" } }] }, { name: "b", after: ["a"], reached: { happened: "won" }, how: [{ pick: { foe: { from: { dial: "courage" }, least: 1, most: 1 } }, do: { do: "game", action: "hit", with: { who: "$fo.name" } } }] }], personas: { usual: { speed: 1 } } };
  expect(mistakesIn(wrong).map((one) => one.slice(0, 70))).toEqual([
    expect.stringContaining('"atleast" is not something it has'), expect.stringContaining('a path can\'t begin with "view"'), 'goal "a", rule 1: it needs one of "do", "go", "explore", "roam"', expect.stringContaining('goal "a", rule 2: "do" needs a command'),
    expect.stringContaining("it can only have one of"), expect.stringContaining('nothing called "$fo" was picked'), 'goal "a", after: it waits for itself', 'goal "b", after: it waits for itself', expect.stringContaining('persona "usual": it has no dial "courage"'),
  ]);
  await expect(play(await open(), wrong as never)).rejects.toThrow("The plan has 9 mistakes");
  const misnamed = await play(await open(), { ...plan, goals: [{ name: "sleep", reached: { see: "room", is: "x" }, how: [{ do: { do: "use", thing: "bedd" } }] }] });
  expect([misnamed.findings[0], misnamed.never.slice(-1)]).toMatchObject([{ what: "stuck", about: 'sleep, 1: use: there is no "bedd" here', suspect: { layer: "data" } }, ["the thing \"bedd\""]]);
  const typo = await play(await open(), { ...plan, lost: { see: "views.hero.ded" } });
  expect([typo.end, typo.never]).toEqual(["every goal", ["views.hero.ded"]]);
});

it("compares play styles in the same fights", async () => {
  const daring = withRules(([dodge, ...rules]) => [{ ...dodge, if: { all: [dodge!.if, { dial: "dodges" }] } }, ...rules]), [careful, bold] = await trials(() => open(), { ...daring, goals: [{ name: "ogre", reached: { see: "views.hero.boss", is: true }, how: [{ go: "hall" }, { do: { do: "use", thing: "door-hall" } }] }], personas: { careful: { care: 2, dodges: true }, bold: { care: 0, dodges: false } } }, { times: 2 });
  expect([careful, bold].map((one) => [one!.persona, one!.won, one!.lost, one!.other])).toEqual([["careful", 2, 0, 0], ["bold", 0, 2, 0]]);
});
