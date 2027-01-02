// The interface of a running game: what a program can see and do, and a log of everything. It reports, and never judges. The game runs the same without it.
import { Emitter, type Point } from "@lasse-engine/core";
import { Button, lookAt, lookInside, pathOf, type Change, type Hands, type Offer, type World } from "@lasse-engine/world";
import { Actions, interruption, type Running } from "./actions";
import type { Action, Can, Entry, Hidden, News, Result, Sight, State, Why } from "./contract";
import { askIn, ownIn } from "./own";
import { firstWay, placesIn } from "./ways";

/** So many lines of the log are kept. */
const KEEP = 20_000;
/** An action that only moves the player ends after this many steps of the game: two minutes. */
const LONGEST = 7200;
const round = (value: number) => Math.round(value * 10) / 10 + 0;

interface Going { action: number; command: Action; running: Running | undefined; steps: number; room: string }

export class GameInterface extends Emitter<{ entry: Entry }> {
  private readonly log: Entry[] = [];
  private readonly actions: Actions;
  private readonly stops: (() => void)[] = [];
  private count = 0;
  private last = 0;
  private going: Going | undefined;
  private before = { keys: "", line: undefined as unknown };
  private closed = false;
  /** The last one that came. */
  private cue: { cue: string; of: string; step: number } | undefined;

  constructor(private readonly world: World, private readonly hands: Hands) {
    super();
    this.actions = new Actions(world, hands);
    this.before.keys = world.keysOf;
    this.stops.push(
      world.on("step", () => this.step()),
      world.on("room", (room) => this.write({ happened: "room", room })),
      world.on("event", ({ name, what }) => this.write({ happened: "event", event: name, what })),
      world.on("cue", ({ name, node, animation, frame }) => {
        this.cue = { cue: name, of: pathOf(node), step: world.steps };
        this.write({ happened: "cue", cue: name, of: pathOf(node), animation, frame });
      }),
      world.on("used", ({ thing, does, seen }) => { if (seen) this.write({ happened: "used", thing: pathOf(thing), does }); }),
      world.on("report", ({ name, value }) => this.write({ happened: "report", name, ...(value !== undefined && { value }) })),
      hands.on("holder", (who) => { if (who === "person") this.cancel("the person has the controls again"); }),
    );
  }

  get state(): State {
    const { world, hands, going } = this, { keysOf: keys } = world, waits = !world.ready || world.fade > 0 ? "room" : keys === "story" ? "story" : undefined;
    return { step: world.steps, time: Math.round(world.time * 1000) / 1000, room: world.room, ready: waits === undefined, ...(waits && { waitsFor: waits }), keys, holder: hands.holder, ...(going && { action: going.action }) };
  }

  /** Begins an action and gives its number. Everything about it is in the log, and it always ends: with `refused`, or with `done` and then `ready`. */
  act(command: Action): number {
    const action = ++this.count;
    this.write({ action, moment: "received", command });
    const refuse = (result: Result) => this.write({ action, moment: "refused", result });
    const wrong = this.refusal(command);
    if (wrong) return refuse(wrong), action;
    let begun: Running | Result;
    try {
      begun = this.actions.begin(command);
    } catch (error) {
      return refuse({ ok: false, why: "bad command", about: messageOf(error) }), action;
    }
    if ("ok" in begun) return refuse(begun), action;
    this.hands.give("program");
    this.write({ action, moment: "accepted" });
    this.going = { action, command, running: begun, steps: 0, room: this.world.room };
    // What it presses first counts for the very next step.
    this.advance();
    return action;
  }

  /** Sets something without playing, such as where the player stands. */
  prepare(change: Change): Result {
    if (this.going) return { ok: false, why: "busy", about: "an action is going on" };
    try {
      this.world.prepare(change);
    } catch (error) {
      return { ok: false, why: "bad command", about: messageOf(error) };
    }
    this.write({ prepared: change });
    return { ok: true };
  }

  /** What a player could notice now. With `ways` it also says whether the player can get to each thing, which takes longer in a large room. */
  look({ ways = false } = {}): Sight {
    const { world } = this, look = lookAt(world), { view, screen } = world;
    const onScreen = ({ x, y }: Point) => Math.abs(x - view.x) * view.zoom <= screen.width / 2 && Math.abs(y - view.y) * view.zoom <= screen.height / 2;
    const buttons = !look.ready ? [] : world.interface.flatMap(({ node, x, y }) => (node instanceof Button && world.hears(node) && onScreen({ x, y }) ? [{ button: node.label, name: pathOf(node), on: node.enabled }] : []));
    const boards = look.ready ? world.boards.map((grid) => ({
      grid: pathOf(grid), columns: grid.columns, rows: grid.rows, choices: grid.choices,
      things: grid.things.filter(({ node }) => node.visible && node.alpha > 0).map(({ node, square, size }) => ({ thing: node.name, square, ...(size && { size }) })),
      ...(grid.squares.some((row) => /[^.]/.test(row)) && { squares: grid.squares, kinds: grid.kinds }),
      marks: grid.marks.map(({ name, ...mark }) => ({ mark: name, ...mark })),
    })) : [];
    return { ...look, ...(this.cue && { cue: this.cue }), state: this.state, ...(boards.length > 0 && { boards }), can: look.ready ? world.offers.noticed.map((offer) => this.can(offer, ways)) : [], buttons, ...(look.ready && ownIn(world)) };
  }

  /** Asks something that the game can answer, and changes nothing. */
  ask(question: string, given: Readonly<Record<string, unknown>> = {}): Result { return askIn(this.world, question, given); }

  /** What only the inside of the game knows. */
  inside(): Hidden {
    const { world } = this;
    return { state: this.state, nodes: lookInside(world), secret: world.offers.here.filter(({ seen }) => !seen).map((offer) => this.can(offer, false)), events: world.events.here, memory: Object.fromEntries(world.memory) };
  }

  /** The log after a line. `missing` says that older ones are gone. */
  since(n: number, most = 500): { entries: Entry[]; last: number; missing?: true } {
    const entries = this.log.filter((entry) => entry.n > n).slice(0, most), first = this.log[0]?.n ?? 1;
    return { entries, last: entries.at(-1)?.n ?? this.last, ...(n + 1 < first && { missing: true }) };
  }
  /** The number of the newest line. */
  get newest(): number { return this.last; }

  /** Ends the action that is going on. */
  cancel(about = "it was taken back"): void { this.finish({ ok: false, why: "cancelled", about }); }
  /** Gives the controls back to the person. */
  release(): void { this.hands.give("person"); }

  /** A mistake of the game itself. It stands still then, so whatever is going on ends here. */
  failed(error: unknown): void {
    this.write({ happened: "error", message: messageOf(error) });
    this.cancel("the game has stopped with an error");
  }

  /** The game is closed. */
  destroy(): void {
    if (this.closed) return;
    this.cancel("the game was closed");
    this.closed = true;
    for (const stop of this.stops) stop();
    this.release();
  }

  private refusal(command: Action): Result | undefined {
    const { state, going } = this, no = (why: Why, about: string): Result => ({ ok: false, why, about });
    if (this.closed) return no("cancelled", "the game was closed");
    if (this.world.replaying) return no("not ready", "the game follows a recording");
    if (going) return no("busy", `action ${going.action} (${going.command.do}) is going on`);
    if (command.do === "wait") return undefined;
    if (!state.ready) return no("not ready", state.waitsFor === "room" ? "the room is changing" : "something is happening by itself");
    if ((command.do === "walk" || command.do === "use") && state.keys !== "player") return no("not now", state.keys === "talk" ? "someone is talking" : `the keys are for "${state.keys}" now`);
    return undefined;
  }

  /** After every step of the game. */
  private step(): void {
    const { world, before } = this, { now } = world.talk;
    if (world.keysOf !== before.keys) this.write({ happened: "keys", keys: (before.keys = world.keysOf) });
    if (!now) before.line = undefined;
    else if (now.whole && before.line !== now.line) {
      before.line = now.line;
      this.write({ happened: "says", ...(now.line.who !== undefined && { who: now.line.who }), text: now.line.text, ...(now.choices.length > 0 && { choices: now.choices }) });
    }
    this.advance();
  }

  private advance(): void {
    const { going } = this;
    if (!going) return;
    if (!going.running) return this.settle(going);
    const moves = going.command.do === "walk" || going.command.do === "use";
    // Looked at first: the action can still say that this is what it was for.
    const other = !moves || going.steps === 0 ? undefined : interruption(this.world, going.room);
    try {
      const { done, value } = going.running.next();
      if (done) return this.finish(value);
      if (other) return this.finish({ ok: false, why: "interrupted", about: other });
      if (++going.steps > LONGEST && moves) return this.finish({ ok: false, why: "too long", about: `it took more than ${LONGEST} steps` });
      this.hands.hold(value);
    } catch (error) {
      this.finish({ ok: false, why: "cancelled", about: messageOf(error) });
    }
  }

  private finish(result: Result): void {
    const { going } = this;
    if (!going?.running) {
      // Someone took the controls away while the game wasn't ready yet.
      if (going && !result.ok) this.end(going);
      return;
    }
    const { running } = going;
    going.running = undefined;
    running.return({ ok: false });
    if (this.hands.holder === "program") this.hands.hold([]);
    this.write({ action: going.action, moment: "done", result });
    if (result.why === "cancelled") this.end(going);
    else this.settle(going);
  }

  /** Waits until the game takes input again. */
  private settle(going: Going): void { if (this.state.ready) this.end(going); }
  private end({ action }: Going): void {
    this.going = undefined;
    this.write({ action, moment: "ready", state: this.state });
  }

  private can(offer: Offer, ways: boolean): Can {
    const { world } = this, { thing, does, by, near, area } = offer, { x, y } = (by === "enter" ? (area.children[0] ?? area) : thing).worldPosition, { player } = world;
    const can: Can = { thing: pathOf(thing), does, by, x: round(x), y: round(y), now: offer.now(), near };
    if (!ways || !player) return can;
    const way = near ? undefined : firstWay(player, placesIn(world, area, player.worldPosition), { touch: true, into: area });
    return { ...can, way: typeof way === "string" ? way : true };
  }

  private write(news: News): void {
    const entry = { n: ++this.last, step: this.world.steps, ...news } as Entry;
    this.log.push(entry);
    if (this.log.length > KEEP) this.log.splice(0, KEEP / 10);
    this.emit("entry", entry);
  }
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
