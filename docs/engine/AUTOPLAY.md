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

## What stays outside

| Where | What |
|---|---|
| Here | What holds for every game: looking, acting, exploring, goals given from outside, findings |
| A library for a kind of game | Play styles, how to fight, when to train, how much risk to take. They depend on the kind of game |
| The game | Its goals, and which comes before which |

**To do:** only exploring is built. Before anything plays to win, goals and play styles need a form in which they can be given along, as data where possible. Nobody has tried it with two kinds of games yet, so this line is a first guess.

## What it can't do yet

- It only finds what the game tells of with `offer`, as buttons, in menus, on boards or in conversations. It doesn't search for places that nobody mentions.
- It doesn't play well. In a fight it takes each choice in turn, without a plan. Goals on the way are the next step.
- There is no adapter for MCP yet. What it needs is `Playable`: `look`, `act` and `since`.
- How a person presses keys, and how fast, isn't imitated.
