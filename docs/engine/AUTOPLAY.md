# Autoplay: a program that plays any game

State on 2027-01-02: the first step is built and tested, in `packages/autoplay`. Where it stands among the layers is in `LAYERS.md`.

It stands for a player. It knows nothing of the game, and only has what a player can notice and do: `look`, the actions, and the log. It is no AI.

**Why it exists:** an AI can play through the same interface itself, but then it thinks about every step, which costs tokens and time, and solves the same small problems again and again. So the AI builds, maintains and extends Autoplay, chooses what it goes for, and reads the results. Autoplay does the playing, much faster than a person, because the game itself says when it takes the next input.

## Exploring

```ts
import { openWithoutPage } from "@lasse-engine/interface";
import { describeTour, explore } from "@lasse-engine/autoplay";

const game = await openWithoutPage({ project, scripts, start: "yard", seed: "a" });
const tour = await explore(game, { goals: [{ name: "outside", reached: ({ room }) => room === "meadow" }] });
console.log(describeTour(tour));
```

- `openWithoutPage` opens a game without pictures, and as fast as the computer can.
- `explore` does everything at least once: uses things, talks and gives each answer, goes through menus, boards, buttons and doors. It prefers what it hasn't done, and remembers which door leads where.
- It ends when every goal is reached, when nothing new has come for 60 actions (`patience`), or after 1000 actions (`most`). Another `seed` takes other turns. The same one plays the same.
- **Only the game knows its goals.** They are given along, and each is asked after every action. So no game's rules are in the engine.

### Watching it

`#room/watch` in the playground lets it play the room on the page, with a report at the end. In a game of your own:

```ts
const player = playOnPage(view); // what showGame gave, from @lasse-engine/interface
const tour = await explore(player, { stop: () => stopped, onAction: (action) => console.log(action) });
player.close(); // gives the controls back
```

`view.loop.speed = 4` makes it quicker. While the page can't be seen, both stand still.

## What it finds

| `what` | Meaning |
|---|---|
| `error` | The game stopped with an error |
| `hangs` | An action never ended |
| `stuck` | The game takes input, and nothing can be done. It says why not for each thing |
| `no way out` | Nothing in a room leads out of it, though there is more to do elsewhere |
| `endless talk` | A conversation goes on and on with what was said before |
| `out of reach` | Something could be used, and the player never got there |
| `no effect` | It was done, and the game did nothing |
| `refused` | It could be done according to `look`, and was refused |
| `bad goal` | A goal that was given along has a mistake |

Each finding has the room, the step and the last eight actions. `game.recording` has all of it, for watching it with `showGame` or checking it after a correction (`PLAYING.md`, section 3). `left` lists what was seen and never done, with the reason. That can be right, such as a locked door.

### Whose fault is it?

Every finding has a `suspect`: the layer where the search should begin, what speaks for it, and what would show that it is another one.

| `layer` | Means | Who looks |
|---|---|---|
| `data` | What was given to Autoplay for this game: a goal with a mistake, a name that isn't there, a choice that wasn't possible | Whoever wrote that data |
| `autoplay` | Autoplay's own code asked for something that it wasn't offered | Whoever builds the engine |
| `game` | The input arrived, and the game did nothing, stopped, or its own action couldn't go on | Whoever builds the game |
| `engine` | An action never ended, or `look` and the action contradict each other | Whoever builds the engine |
| `setup` | The page was closed, paused or old | Nobody, before it was played again |
| `nobody` | It belongs to playing, such as a conversation that began on the way | Nobody, unless it happens every time |

1. Read the suspect, and do its `check`. It is one step, such as the same with the keys.
2. Pass it on with the room, the step, the last actions and the recording. Whoever gets it doesn't need to know the other layers.
3. If the check says something else, pass that on too. Nobody changes their own layer to hide a fault in another one.

`suspectOf(command, result, { from: "data", before })` gives the same for any single action.

**A finding is a question and not a verdict.** A room without a way out can be the end of a story.

## Playing to win

`play(game, plan, { persona, seed, most })` plays with a plan, and the plan is only data. Nothing from a game or a kind of game is in the code.

```json
{
  "goals": [
    { "name": "stay alive", "when": { "value": { "divide": [{ "see": "views.hero.health" }, { "see": "views.hero.most" }] }, "under": { "dial": "rest" } },
      "how": [{ "go": "home" }, { "do": { "do": "use", "thing": "bed", "does": "rest" } }] },
    { "name": "level 2", "reached": { "see": "views.hero.level", "atLeast": 2 }, "how": [{ "go": "cave" }, { "roam": true }, { "explore": true }] },
    { "name": "ogre", "after": ["level 2"], "reached": { "see": "views.hero.boss", "is": true }, "how": [{ "go": "hall" }, { "explore": true }] }
  ],
  "situations": [{ "name": "fight", "when": { "see": "views.fight" }, "rules": [
    { "name": "hit", "if": { "not": { "see": "views.fight.acted" } },
      "pick": { "foe": { "from": { "see": "views.fight.foes" }, "score": [{ "weight": 1, "if": { "see": "$it.boss" } }, { "weight": 0.5, "if": { "see": "$it.health", "atMost": 3 } }] } },
      "do": { "do": "game", "action": "hit", "with": { "who": "$foe.name" } } },
    { "name": "end", "do": { "do": "game", "action": "end" }, "ends": true }
  ] }],
  "lost": { "see": "views.hero.dead" },
  "personas": { "careful": { "rest": 0.7 }, "bold": { "rest": 0.3 } }
}
```

After every action it looks again and decides anew:

1. A conversation is read on. `answers` says what to answer, and otherwise it gives the answer that it gave least.
2. While the `when` of a situation is true, such as a fight, only its rules count.
3. Otherwise the first goal counts that isn't reached, whose `after` are, and whose `when` is true. If none of its rules fits, the next goal has its turn.
4. Of the rules, the first one that fits counts. One that is refused is passed over until something else has worked.

| A rule has | |
|---|---|
| `do` | A command as in `MCP.md`, with values filled in. `use` only fits for what is there and can be used now |
| `go` | The next door on the way to a room. It doesn't fit while the way isn't known |
| `explore`, `roam` | What wasn't done yet, or round through the rooms that it knows. `roam` can have a list of rooms |
| `if`, `pick` | When it fits, and what it is about. `pick` takes one out of a list, by `where`, `if`, `least`, `most` or `score`; the one it looks at is `$it` |
| `atMost` | How often: for each fight, or for a goal in the whole run |
| `ends` | It ends a turn. A turn in which nothing was done is reported |

| A value | |
|---|---|
| `{ "see": "views.fight.foes.*.name" }` | Anything in `look`. `*` takes all of a list |
| `{ "dial": "rest" }` | A setting of the play style |
| `add`, `minus`, `times`, `divide`, `count`, `distance` | Arithmetic. `distance` is between two squares |
| `{ "doorsTo": "home" }` | How many doors away a room is |
| `{ "recent": "hit", "sum": "damage", "where": { "who": "hero" }, "round": "round", "rounds": 3, "average": true }` | Adds up what the game reported, here the damage in each of the last three rounds |
| `{ "ask": "reach", "with": { } }` | The answer of the game to one of its questions |

A condition is a value with `is`, `isNot`, `over`, `under`, `atLeast`, `atMost`, `in` or `notIn`, or only the value, which then has to be there. There is also `all`, `any`, `not` and `{ "happened": "hit" }`. **What isn't there is nothing**, which is never equal, more or less.

**Mistakes in the plan.** `mistakesIn(plan)` names all that can be found without a game, and `play` doesn't begin with one. What only shows while playing is in `never`: paths and things that never were there in this run, so they may be misspelled.

**The diary** has each decision with the goal, the rule, what was looked at, which rules were passed over and why, and what came of it. `describeRun(run)` and `describeDiary(run, { from, to })` give sentences. So "why did it do that?" has an answer without playing again.

**It gets nowhere.** Each goal counts actions in which nothing new came. After `patience` of them (default 60) it is given up, and the finding `loop` says in which rooms it went round, what was never done, and what wasn't possible. If something was left to do, the plan is suspected, and otherwise the game. `progress` is a value that shows that it gets on, such as experience points.

| Other findings | |
|---|---|
| `too long` | A goal or a fight took more actions than it may |
| `stuck` | No rule fitted for 15 seconds, each with its reason |
| `wasted turn` | A turn was ended without anything done in it, with the reason of each rule |
| `refused` | The game refused the same for the same reason three times |
| `bad data` | The plan asks for something that can't be worked out |

**Trials.** `trials((seed) => openWithoutPage(...), plan, { times: 10 })` plays the same beginning with each play style, such as one fight from a saved game: how many it won and lost, in how many actions, and which layers were suspected. `seed` is for the chance of the game.

## What stays outside

| Where | What |
|---|---|
| Here | What holds for every game: looking, acting, exploring, goals given from outside, findings |
| A library for a kind of game | Play styles, how to fight, when to train, how much risk to take. They depend on the kind of game |
| The game | Its goals, and which comes before which |

Goals, ways to fight and play styles come in as a plan. Nobody has tried that with two kinds of games yet, so its form is a first version and can still change.

## What it can't do yet

- It only finds what the game tells of with `offer`, as buttons, in menus, on boards or in conversations. It doesn't search for places that nobody mentions.
- It doesn't look ahead. A plan says what to do now, and doesn't try out what would come of it.
- It doesn't name the layer by experiments yet, such as playing a recording again or doing the same with the keys.
- There is no adapter for MCP yet. What it needs is `Playable`: `look`, `act` and `since`.
- How a person presses keys, and how fast, isn't imitated.
