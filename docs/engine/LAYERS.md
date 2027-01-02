# Layers: a game that a program can see, play and test

**Decided by the owner (2026-12-31):** this is a first-class part of Lasse, not a tool next to it. A delivered game has hooks through which a program can see it, test it and change it, **without looking at pictures**,
and drive it in real time, close to how a person plays. The layers stay separate. None dictates how another one works, and when something fails, it must be possible to say **which layer** failed.

This needs special care. It was expensive to learn in an earlier game, and it goes wrong quietly. Read this page before changing anything that reads or drives a game.
The rules under "Decided" are the owner's. The rest is a **proposal** of how; nothing is built.

## 1. The layers (decided)

| | Layer | Is | Knows about | Doesn't know |
|---|---|---|---|---|
| 1 | **Engine** | Builds the game, and runs it | Nodes, steps, input, collision | Which game it is, and who plays |
| 2 | **Game** | What the engine delivers: rooms, rules, story | The engine | That a program may be playing |
| 3 | **Game interface** | Served by the running game, over MCP: look, act, prepare, check. Some actions have a state machine of their own in the engine's code, because they have to react in real time, such as walking somewhere | Engine and game, through what they offer for reading, and the ordinary input | Who calls it, and why |
| 4 | **Autoplay** | A code layer that stands for a human player. It has its own state machine, goals and play styles. It is **not an AI and not a person** | Only the game interface | The inside of the game, the engine or the page |
| 5 | **AI or person** | Reads Autoplay's logs and adjusts it, for another result or play style. Can also call the game interface directly | Layers 3 and 4 | |

**The concept is Lasse's own.** Code from another project isn't copied into it.

## 2. Rules that keep them apart

1. **Knowledge goes one way:** a layer uses the one below it and never the other way round. A game runs the same without layers 3 to 5.
2. **No reaching around.** If Autoplay needs something that the interface can't give, that is a gap in the interface. It is reported and closed there.
3. **The interface reports, Autoplay judges.** Facts and results belong to layer 3. Goals, scores, choices and patience belong to layer 4.
4. **Which state machine goes where?** "How do I carry out this one action?" is layer 3 (walk there, get around a corner, stop when blocked). "What do I do next, and why?" is layer 4.
5. **One set of facts.** What the interface says is possible and what the game then allows come from the same function. In the earlier game a list of reachable places and the walking itself were worked out separately, and disagreed.
6. **Acting and preparing are different things,** and each command says which it is. Acting goes through the same input as a player's keys. Preparing (load a state, set a value) is marked in the log, and never counts as proof that a player can do it.
7. **One has the controls at a time,** and it can be seen who.
8. **Each layer can be exchanged:** another game under the same interface, another player on top of it. A test checks that no layer imports what it shouldn't know.

## 3. Input: knowing that it arrived, and when the next may come

Most trouble in the earlier game came from here: input sent too early was lost, and fixed pauses were either too short or slow. So the game itself says what happened to an input. Each action has a number, and goes through these moments:

| Moment | Means |
|---|---|
| **received** | The game has it, at step N |
| **accepted** or **refused** | It is being carried out, or not, and why: "a dialogue is open" |
| **done** | It had its result: arrived, opened, blocked by what, interrupted by what |
| **ready** | The game takes the next input. This can be later than "done", for example after a fade |

- **The game tells it, nobody guesses.** Events are sent when they happen. Asking again and again is only the way back after a lost connection.
- **Every action ends,** also when the room changes, the action is interrupted or the game ends in the middle of it. In the earlier game, exactly those endings sent nothing.
- "Am I ready for input, and if not, what am I waiting for?" can always be answered.
- Two limits for each action: one in steps of the game, and one in real time outside it. A sign of life doesn't extend the second.
- A key that is held is really held, step after step.
- **Repeating is only safe if the answer says so.** "Not received" may be sent again. "No answer" means: look first.
- Being like a person (reaction time, how fast someone presses) is a setting of Autoplay, not a delay in the interface.

## 4. Sight: what can be done here

No pictures are interpreted. The game says what a player could notice and do:

- What is in the room, where it is, whether it can be reached and used now, and if not, why not.
- **What a player can perceive is kept apart from what only the inside knows.** Autoplay plays with the first. The second is for finding faults, and is marked, so that a player who "knows too much" is noticed.
- Always complete, from one moment of the game, with its step number. While a room changes, the answer is "not ready", never half a room.
- A person decides where events are, so that they fit the art. The interface reports what doesn't fit and invents nothing.

## 5. Whose fault is it?

Each layer keeps **its own log**. All of them carry the same action number, the game's step number and the number of the build, so that one action can be followed through all layers.

| Verdict | How to tell |
|---|---|
| **Spec is missing or unclear** | Nobody wrote down what should happen. Ask this first; without an answer, nothing else can be called a fault |
| **Setup** (old build, lost connection, a tab in the background) | The build number differs, or the game's steps stand still or the connection is gone |
| **Game** | The same input by real keys, without layers 3 and 4, also gives the wrong result, and the engine did what it promises |
| **Engine** | A small scene without this game shows it too |
| **Interface** | The game does the right thing with real keys, but the interface reports something else, loses an action or never ends it |
| **Autoplay** | The interface told the truth, and Autoplay chose badly, repeated something hopeless or gave up too early |
| **Art and events don't match** | All layers agree with each other, but a person sees something else |
| **Not known yet** | An honest answer. The log then says what is missing |

- **Autoplay begins the search itself.** Each thing it finds names the layer to look at first, and how to make sure (`AUTOPLAY.md`, "Whose fault is it?"). What was given to Autoplay for a game counts as a layer of its own, apart from Autoplay's code.
- A report of a fault contains: the spec, what was expected, what happened, the action's path through the logs, the verdict and its proof.
- The same recording can be played again at each layer: as input to the game, as calls to the interface, and as answers to Autoplay.
- "The game hangs", "the player is stuck" and "Autoplay has stopped" look alike from outside. Each layer therefore has its own sign of life.

## 6. How each layer is tested alone

| Layer | Tested with |
|---|---|
| Engine | Small scenes, without a game |
| Game | Real keys, without the interface |
| Interface | One set of checks that runs on **any** game: every action ends, nothing is lost, sight and action agree. Also with a small game that misbehaves on purpose |
| Autoplay | A pretend interface that plays back recorded answers, late ones, refusals and silence included. No game is needed |
| All together | A few complete runs, several times each. They are the last check, not the first |

## 7. A limit of the browser

A page can't be called from outside. So the game defines and carries out its commands itself, and a small relay on the computer only passes them on as MCP. It has no logic, and it isn't a sixth layer. A lost connection must show up as "setup", not as a fault of the game.

## 8. Order of work

1. The contract: commands, answers, moments of an action and reasons, with a version number. The checks for it come at the same time.
2. Numbered actions and events in the engine, and reading a room.
3. The interface, with looking, pressing, walking and using things.
4. The logs with shared numbers, and the test that keeps the layers apart. **Before Autoplay, not after.**
5. The relay for MCP.

   **1 to 5 are built (2027-01-01): `MCP.md`.** Not yet: the checks that run on any game, and a small game that misbehaves on purpose.
6. A small Autoplay for one room, then goals and play styles.

## 9. Open

- **Delivered games:** the hooks are in them, and **for now anyone may use them** (the owner, 2026-12-31). Permissions and access come later. Until then, looking, acting and preparing stay separate commands, so that each can get its own permission without changing the rest.
- What the layers are called in code.
- What it costs. Proposal: nothing is collected while nobody is connected. To be measured (`CHOICES.md`, rule 2).
