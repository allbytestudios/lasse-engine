// How each action is carried out, step by step. Each `yield` is one step of the game with these keys held. They only press keys and look; what comes of it, the game decides.
import { directionOf, stepToward, type Point } from "@lasse-engine/core";
import { Button, pathOf, type PlayerCommand, type Given, type Grid, type Area, type Hands, type Menu, type Needs, type Offer, type OwnAction, type OwnStep, type World } from "@lasse-engine/world";
import { mistakeIn } from "./check";
import type { Action, Result } from "./contract";
import { formOf } from "./own";
import { facingOf, firstWay, keysToward, Line, placesIn, placesOut, wayAround } from "./ways";

export type Running = Generator<readonly string[], Result, void>;
const NONE: readonly string[] = [];
const fail = (why: Result["why"] & string, about: string, more: object = {}): Result => ({ ok: false, why, about, ...more });
const round = (value: number) => Math.round(value * 10) / 10 + 0;
const at = ({ x, y }: Point) => ({ x: round(x), y: round(y) });

/** Someone who comes no further for this many steps looks for another way. */
const HELD = 20;
/** So often. */
const AGAIN = 3;
/** An action of the game's own ends after this many steps of the game, or this many commands. */
const LONGEST = 7200, MOST = 200;

/** What began while someone was walking, if anything: then the walk is over. */
export function interruption({ room, ready, keysOf: keys }: World, from: string): string | undefined {
  return room !== from || !ready ? "the room is changing" : keys === "player" ? undefined : keys === "talk" ? "a conversation began" : keys === "story" ? "something began to happen" : `the keys are for "${keys}" now`;
}

export class Actions {
  constructor(private readonly world: World, private readonly hands: Hands) {}

  /** Gives the action, or why it can't begin. Nothing is pressed yet. */
  begin(command: Action): Running | Result {
    switch (command.do) {
      case "press": return this.press(command);
      case "tap": return this.tap(command);
      case "walk": return this.walk(command);
      case "use": return this.use(command);
      case "next": return this.next();
      case "answer": return this.answer(command);
      case "choose": return this.choose(command);
      case "wait": return this.wait(command);
      case "game": return this.ofTheGame(command);
    }
  }

  private ofTheGame({ action, with: given = {} }: Action & { do: "game" }): Running | Result {
    const { actions } = this.world.own, found = actions.find(({ name }) => name === action);
    if (!found) return fail("unknown", `this game has no action "${action}" here. There is ${actions.map(({ name }) => `"${name}"`).join(", ") || "none"}`);
    const wrong = mistakeIn(given, formOf(found.needs));
    if (wrong !== undefined) return fail("bad command", `${action}: ${wrong}`);
    const now = found.now(given as Given<Needs>);
    return now === true ? this.oneByOne(found, given as Given<Needs>) : fail("not now", now);
  }

  /** The steps of an action of the game's own. Each is a command like any other, so it can only do what a player can. */
  private *oneByOne({ steps: begin, name }: OwnAction, given: Given<Needs>): Running {
    const { world } = this, { room } = world, steps = begin(given);
    let last: Result = { ok: true }, spent = 0;
    try {
      for (let count = 1; count <= MOST; count++) {
        let next: IteratorResult<OwnStep, object | void>;
        try {
          next = steps.next(last);
        } catch (error) {
          return fail("broken", `"${name}" has a mistake in its own code: ${error instanceof Error ? error.message : String(error)}`, { step: count });
        }
        if (next.done) return { ok: true, ...next.value };
        const step = next.value;
        const which = `step ${count} (${step.do})`, end = (result: Result): Result => ({ ...result, about: `${which}: ${result.about ?? "it failed"}`, step: count });
        // The one before may have opened something that is still fading in.
        for (; world.fade > 0 && world.room === room; spent++) {
          if (spent > LONGEST) return end(fail("too long", `it took more than ${LONGEST} steps of the game`));
          yield NONE;
        }
        // What an action sets off is often a story itself, and it can wait for the end of that.
        const other = world.room !== room || !world.ready ? "the room is changing" : world.keysOf === "story" && step.do !== "wait" ? "something began to happen" : undefined;
        if (other) return end(fail("interrupted", other));
        if (world.keysOf === "talk" && !["next", "answer", "press", "wait"].includes(step.do)) return end(fail("interrupted", "a conversation began"));
        const walks = step.do === "walk" || step.do === "use";
        if (walks && world.keysOf !== "player") return end(fail("not now", `the keys are for "${world.keysOf}" now`));
        const begun = this.step(step);
        if ("ok" in begun) last = begun;
        else try {
          for (let own = 0; ; own++) {
            // Looked at first: the step can still say that this is what it was for.
            const stopped = walks && own > 0 ? interruption(world, room) : undefined, next = begun.next();
            if (next.done) { last = next.value; break; }
            if (stopped) return end(fail("interrupted", stopped));
            if (++spent > LONGEST) return end(fail("too long", `it took more than ${LONGEST} steps of the game`));
            yield next.value;
          }
        } finally {
          begun.return({ ok: false });
        }
        if (!last.ok) return end(last);
      }
      return fail("too long", `"${name}" has more than ${MOST} steps`);
    } finally {
      steps.return();
    }
  }

  private step(step: OwnStep): Running | Result {
    if ((step as Action).do === "game") return fail("bad command", "an action of the game can't be a step of another one");
    if (!("until" in step)) return this.begin(step as PlayerCommand);
    const { until, seconds = 10 } = step;
    return (function* (): Running {
      for (let left = Math.round(seconds * 60); !until(); left--) {
        if (left <= 0) return fail("too long", `what it waits for didn't come in ${seconds} seconds`);
        yield NONE;
      }
      return { ok: true };
    })();
  }

  private press({ keys, seconds = 0 }: Action & { do: "press" }): Running | Result {
    if (this.world.asksForKey) {
      const { world, hands } = this, [key, ...more] = [keys].flat();
      if (key === undefined || more.length > 0) return fail("bad command", "the game waits for one key, such as \"KeyK\" or \"PadSouth\"");
      return (function* (): Running {
        hands.code(world.keyMap.codes(key)[0] ?? key);
        yield NONE;
        return { ok: true };
      })();
    }
    const all = [keys].flat(), { hands } = this, unknown = all.find((key) => !hands.actions.includes(key));
    if (all.length === 0 || !(seconds >= 0 && seconds <= 60)) return fail("bad command", "press needs keys, and at most 60 seconds");
    if (unknown !== undefined) return fail("unknown", `there is no key for "${unknown}". There is ${hands.actions.join(", ")}`);
    return (function* () {
      for (let left = Math.max(1, Math.round(seconds * 60)); left > 0; left--) yield all;
      return { ok: true };
    })();
  }

  private tap(command: Action & { do: "tap" }): Running | Result {
    const { world, hands } = this;
    let place: Point;
    if ("button" in command) {
      const spot = spotOf(world, command.button);
      if ("ok" in spot) return spot;
      place = spot;
    } else place = { x: command.x, y: command.y };
    if (!(place.x >= 0 && place.y >= 0 && place.x <= world.screen.width && place.y <= world.screen.height)) return fail("bad command", `${round(place.x)}, ${round(place.y)} isn't on the screen`);
    return (function* () {
      hands.tap(place);
      yield NONE;
      return { ok: true };
    })();
  }

  /** A tap on the square, as a person would do it. */
  private chooseSquare(square: readonly [number, number], name?: string): Running | Result {
    const { world, hands } = this, { boards } = world, found = name === undefined ? boards : boards.filter((one) => pathOf(one) === name || one.name === name);
    if (found.length !== 1) return fail(found.length === 0 ? "unknown" : "bad command", `there ${found.length === 0 ? "is no such board" : `are ${found.length} boards, so it needs "grid"`}. There is ${boards.map((one) => `"${pathOf(one)}"`).join(", ") || "none"}`);
    const [grid] = found as [Grid], [column, row] = square;
    if (!Array.isArray(square) || square.length !== 2 || !grid.has([column, row])) return fail("bad command", `"${grid.name}" has no square ${JSON.stringify(square)}. Its squares go from [0, 0] to [${grid.columns - 1}, ${grid.rows - 1}]`);
    if (!grid.canChoose([column, row])) return fail("not now", `the square ${column}, ${row} can't be chosen now. ${grid.choices.length === 0 ? "None can" : `There is ${JSON.stringify(grid.choices)}`}`);
    const spot = world.spotOn(grid, [column, row]);
    if (!spot) return fail("not now", world.menu ? `the menu "${world.menu.node.name}" is open` : world.keysOf === "talk" ? "someone is talking" : "the square isn't on the screen, or something is in front of it");
    return (function* (): Running {
      let chosen = false;
      const stop = grid.on("choose", ([x, y]) => { if (x === column && y === row) chosen = true; });
      hands.tap(spot);
      yield NONE;
      stop();
      return chosen ? { ok: true, chosen: square } : fail("no effect", "the square was tapped, and nothing came of it");
    })();
  }

  private choose(command: Action & { do: "choose" }): Running | Result {
    if ("square" in command) return this.chooseSquare(command.square, command.grid);
    const { world } = this, { menu } = world, { item } = command;
    if (!menu) return fail("not now", "no menu is open");
    const { buttons } = menu, named = buttons.filter((button) => button.label === item), found = named.length > 0 ? named : buttons.filter((button) => button.name === item);
    if (found.length !== 1) return fail(found.length === 0 ? "unknown" : "bad command", `there ${found.length === 0 ? "is no" : `are ${found.length} lines`} "${item}" in this menu. There is ${buttons.map((button) => `"${button.label}"`).join(", ") || "nothing"}`);
    const [button] = found as [Button];
    if (!button.enabled) return fail("not now", `"${item}" is off`);
    const keys = keysTo(menu, button);
    if (!keys) return fail("no way", `the arrows don't get to "${item}"`);
    return (function* (): Running {
      for (const key of keys) {
        yield [key];
        yield NONE;
      }
      if (menu.chosen !== button || !menu.active) return fail("no effect", "another line stays chosen");
      let pressed = false;
      const stop = menu.on("choose", (one) => { if (one === button) pressed = true; });
      yield ["use"];
      stop();
      yield NONE;
      return pressed ? { ok: true, chosen: button.label } : fail("no effect", "the key was pressed, and nothing came of it");
    })();
  }

  private wait({ seconds, cue }: Action & { do: "wait" }): Running | Result {
    const { world } = this;
    if (cue !== undefined) {
      const most = seconds ?? 10;
      if (!(most >= 0 && most <= 600)) return fail("bad command", "it can wait for at most 600 seconds");
      return (function* (): Running {
        let came = false;
        const stop = world.on("cue", ({ name }) => { if (name === cue) came = true; });
        try {
          for (let left = Math.round(most * 60); left > 0 && !came; left--) yield NONE;
        } finally {
          stop();
        }
        return came ? { ok: true } : fail("too long", `the cue "${cue}" didn't come in ${most} seconds`);
      })();
    }
    if (seconds === undefined) return (function* () {
      // Whoever carries this out waits for the game after every action.
      return { ok: true };
    })();
    if (!(seconds >= 0 && seconds <= 600)) return fail("bad command", "it can wait for at most 600 seconds");
    return (function* () {
      for (let left = Math.round(seconds * 60); left > 0; left--) yield NONE;
      return { ok: true };
    })();
  }

  private walk({ to, near = 0, run = false }: Action & { do: "walk" }): Running | Result {
    const { world } = this, { player } = world;
    if (!player) return fail("unknown", "nobody here walks with the keys");
    let place: Point;
    if (typeof to === "string") {
      const found = nodeCalled(world, to);
      if ("ok" in found) return found;
      place = found;
    } else place = { x: to[0], y: to[1] };
    if (![place.x, place.y, near].every(Number.isFinite) || near < 0) return fail("bad command", "walk needs a place, such as [120, 80]");
    const way = wayAround(player, place, near);
    if (!way.found) return fail("no way", `${way.why}. The nearest place is ${round(way.nearest.x)}, ${round(way.nearest.y)}`, { reason: way.why, nearest: at(way.nearest) });
    return this.along(place, way.path, near, run);
  }

  /** Walks until it touches an area: along the way, and then straight on, because a wall can stand close behind the edge of it. */
  private *into({ to, path }: { to: Point; path: Point[] }, run: boolean, isIn: () => boolean, area: Area): Running {
    const player = this.world.player!, walked = yield* this.along(to, path, 0, run, isIn, area);
    for (let steps = 0; walked.ok && steps < 12 && !isIn(); steps++) yield keysToward({ x: to.x - player.worldPosition.x, y: to.y - player.worldPosition.y });
    return walked;
  }

  /** Walks along a way with the keys. When it is held up, it looks for a new one. */
  private *along(goal: Point, path: Point[], near: number, run: boolean, isOver: () => boolean = () => false, into?: Area): Running {
    const { world } = this, player = world.player!, more = run && this.hands.actions.includes("run") ? ["run"] : [];
    let step = 2, tries = 0, held = 0;
    while (path.length > 0) {
      const line = new Line(player.worldPosition, path[0]!);
      for (;;) {
        const before = player.worldPosition;
        // The last part only has to come close enough.
        if (path.length === 1 && near > 0 && Math.hypot(goal.x - before.x, goal.y - before.y) <= near) return { ok: true, at: at(before) };
        const keys = line.keys(before, step);
        if (!keys) break;
        yield [...keys, ...more];
        if (isOver()) return { ok: true, at: at(player.worldPosition) };
        const now = player.worldPosition, came = Math.hypot(now.x - before.x, now.y - before.y);
        if (came > step * 0.3) [step, held] = [Math.max(0.5, came), Math.max(0, held - 1)];
        else if (++held > HELD) break;
      }
      if (held <= HELD) {
        path.shift();
        continue;
      }
      held = 0;
      const way = ++tries > AGAIN ? undefined : wayAround(player, goal, near, into);
      if (!way?.found) return fail("blocked", "something is in the way", { at: at(player.worldPosition) });
      path = way.path;
    }
    return { ok: true, at: at(player.worldPosition) };
  }

  private use({ thing, does, run = false }: Action & { do: "use" }): Running | Result {
    const { world } = this, { player } = world;
    if (!player) return fail("unknown", "nobody here walks with the keys");
    const seen = world.offers.noticed, named = seen.filter((offer) => pathOf(offer.thing) === thing), called = named.length > 0 ? named : seen.filter((offer) => offer.thing.name === thing);
    const fitting = does === undefined ? called : called.filter((offer) => offer.does === does), known = () => [...new Set(seen.map((offer) => `"${pathOf(offer.thing)}" (${offer.does})`))].join(", ") || "nothing";
    if (fitting.length === 0) return fail("unknown", `there is no "${thing}"${does === undefined ? "" : ` to ${does}`}. There is ${known()}`);
    if (new Set(fitting.map((offer) => offer.thing)).size > 1) return fail("bad command", `several things are called "${thing}": ${fitting.map((offer) => pathOf(offer.thing)).join(", ")}`);
    const offer = fitting.find((one) => one.now() === true);
    if (!offer) return fail("not now", String(fitting[0]!.now()));
    return offer.by === "enter" ? this.goInto(offer, run) : this.goAndUse(offer, run);
  }

  private *goAndUse(offer: Offer, run: boolean): Running {
    const { world } = this, player = world.player!, { offers } = world, thing = () => offer.thing.worldPosition;
    let used: Offer | undefined;
    const stop = world.on("used", (one) => void (used = one));
    try {
      let about = "";
      const tried = new Set<string>();
      for (let tries = 0; tries <= AGAIN; tries++) {
        if (!offer.area.visitors.has(player)) {
          const places = placesIn(world, offer.area, player.worldPosition).filter(({ x, y }) => !tried.has(`${round(x)} ${round(y)}`)), way = firstWay(player, places, { touch: true, into: offer.area });
          if (typeof way === "string") return fail(tries === 0 ? "no way" : "blocked", about || way, { reason: way });
          tried.add(`${round(way.to.x)} ${round(way.to.y)}`);
          // Anywhere in the area is good, so it ends as soon as it is in it.
          const walked = yield* this.into(way, run, () => offer.area.visitors.has(player), offer.area);
          if (!walked.ok) return walked;
          yield NONE;
        }
        // Turns to it, a step at a time.
        const toward = () => (typeof offer.looking === "string" ? stepToward(offer.looking) : { x: thing().x - player.worldPosition.x, y: thing().y - player.worldPosition.y });
        for (let turns = 0; turns < 6 && offers.next !== offer && offer.looking && directionOf(toward()) !== facingOf(player); turns++) yield keysToward(toward());
        yield NONE;
        if (offers.next === offer) break;
        const other = offers.next;
        about = offer.now() !== true ? String(offer.now()) : other ? `"${pathOf(other.thing)}" (${other.does}) is nearer` : "the player doesn't stand right for it";
        if (offer.now() !== true) return fail("not now", about);
        // A step closer, and then another place.
        for (let steps = 0; steps < 8 && offers.next !== offer; steps++) yield keysToward(toward());
        if (offers.next === offer) break;
        if (tries === AGAIN) return fail("blocked", about, { at: at(player.worldPosition) });
      }
      yield ["use"];
      return used === offer ? { ok: true, at: at(player.worldPosition) } : fail("no effect", "the key was pressed, and nothing came of it", { at: at(player.worldPosition) });
    } finally {
      stop();
    }
  }

  private *goInto(offer: Offer, run: boolean): Running {
    const { world } = this, player = world.player!;
    let used = false;
    const stop = world.on("used", (one) => { if (one === offer) used = true; });
    try {
      // Whoever arrived here stands in it already, and has to go out first.
      if (offer.area.visitors.has(player)) {
        const way = firstWay(player, placesOut(world, offer.area, player), { tries: 32 });
        if (typeof way === "string") return fail("no way", "the player stands in it and can't get out", { reason: way });
        const out = yield* this.along(way.to, way.path, 0, run, () => !offer.area.visitors.has(player));
        if (!out.ok) return out;
      }
      const way = firstWay(player, placesIn(world, offer.area, player.worldPosition), { tries: 12, touch: true, into: offer.area });
      if (typeof way === "string") return fail("no way", way, { reason: way });
      const walked = yield* this.into(way, run, () => used, offer.area);
      if (used) return { ok: true };
      return walked.ok ? fail("no effect", "the player is there, and nothing came of it", { at: at(player.worldPosition) }) : walked;
    } finally {
      stop();
    }
  }

  private next(): Running | Result {
    const { world } = this;
    if (!world.talk.now) return fail("not now", "nobody is talking");
    if (world.talk.now.choices.length > 0) return fail("not now", `an answer is needed: ${world.talk.now.choices.join(", ")}`, { choices: world.talk.now.choices });
    return (function* () {
      const { line } = world.talk.now!;
      // The rest of the line first, if it is still appearing.
      if (world.talk.writing) {
        yield ["use"];
        yield NONE;
      }
      const now = world.talk.now;
      if (now?.line === line && now.choices.length === 0) {
        yield ["use"];
        yield NONE;
      }
      return { ok: true, over: !world.talk.open };
    })();
  }

  private answer({ choice }: Action & { do: "answer" }): Running | Result {
    const { talk } = this.world;
    if (!talk.now) return fail("not now", "nobody is talking");
    const { line } = talk.now, numberOf = () => (typeof choice === "number" ? choice : (talk.now?.choices.indexOf(choice) ?? -1));
    return (function* (): Running {
      if (talk.writing) {
        yield ["use"];
        yield NONE;
      }
      const choices = talk.now?.line === line ? talk.now.choices : [], number = numberOf();
      if (choices.length === 0) return fail("not now", "there is nothing to choose in this line");
      if (!Number.isInteger(number) || number < 0 || number >= choices.length) return fail("unknown", `there is no answer ${JSON.stringify(choice)}. There is ${choices.map((one) => `"${one}"`).join(", ")}`);
      const down = (number - talk.now!.chosen + choices.length) % choices.length, key = down <= choices.length / 2 ? "down" : "up";
      for (let left = Math.min(down, choices.length - down); left > 0; left--) {
        yield [key];
        yield NONE;
      }
      if (talk.now?.chosen !== number) return fail("no effect", "the other answer stays chosen");
      yield ["use"];
      yield NONE;
      return { ok: true, answered: choices[number] };
    })();
  }
}

/** The fewest arrows from the chosen line to another one. */
function keysTo(menu: Menu, goal: Button): string[] | undefined {
  const start = menu.chosen, known = new Map<Button, string[]>(start ? [[start, []]] : []);
  for (const [at, keys] of known) {
    if (at === goal) return keys;
    for (const key of ["down", "up", "right", "left"] as const) {
      const to = menu.next(at, key);
      if (!known.has(to)) known.set(to, [...keys, key]);
    }
  }
  return undefined;
}

/** Where a button can be tapped, as a player could. */
function spotOf(world: World, button: string): Point | Result {
  const { view: { x, y, zoom }, screen: { width, height } } = world;
  const all = world.interface.flatMap(({ node, ...place }) => (node instanceof Button ? [{ ...place, node, path: pathOf(node) }] : []));
  const found = [(one: typeof all[number]) => one.path === button, (one: typeof all[number]) => one.node.label === button, (one: typeof all[number]) => one.node.name === button].map((is) => all.filter(is)).find((some) => some.length > 0) ?? [];
  if (found.length !== 1) return fail(found.length === 0 ? "unknown" : "bad command", `there ${found.length === 0 ? "is no" : `are ${found.length} of the`} button "${button}". There is ${all.map(({ node, path }) => `"${node.label}" (${path})`).join(", ") || "none"}`);
  const [{ node, ...place }] = found as [typeof found[number]], spot = { x: width / 2 + (place.x - x) * zoom, y: height / 2 + (place.y - y) * zoom };
  if (!node.enabled) return fail("not now", `the button "${button}" is off`);
  if (!world.hears(node)) return fail("not now", world.menu ? `the menu "${world.menu.node.name}" is open` : "someone is talking");
  if (spot.x < 0 || spot.y < 0 || spot.x > width || spot.y > height) return fail("not now", `the button "${button}" isn't on the screen`);
  const top = world.buttonAt(spot);
  return top === node ? spot : fail("not now", `the button "${button}" is behind "${top?.label}"`);
}

/** Where something is that the player can see here: what can be done, or a picture. */
function nodeCalled(world: World, name: string): Point | Result {
  const found = new Set<object>(), places: Point[] = [];
  const add = (node: { worldPosition: Point }) => { if (!found.has(node)) found.add(node), places.push(node.worldPosition); };
  for (const { thing } of world.offers.noticed) if (pathOf(thing) === name || thing.name === name) add(thing);
  if (places.length === 0) try {
    add(world.root.find(name));
  } catch {
    return fail("unknown", `there is no "${name}" here`);
  }
  return places.length === 1 ? places[0]! : fail("bad command", `several things are called "${name}"`);
}
