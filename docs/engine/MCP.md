# A program plays: the game interface and MCP

State on 2027-01-02: built and tested, in `packages/interface`. The reasons for its shape are in `LAYERS.md`.

It lets a program, a test or an AI see and play a running game through the same keys and taps as a person. It reports what happens and never judges.

## 1. Try it

1. `npm run mcp` starts the relay on this computer, at `http://127.0.0.1:8170/mcp`. Only this computer can reach it.
2. `npm run dev`, and open the playground at `?mcp#room`.
3. Connect an MCP client, and begin with `look`.

A game of your own calls `connectGame(view)` from `@lasse-engine/interface`, with what `showGame` gave. Without that call nothing listens, and the game runs the same.

The page with the game must stay visible: browsers let hidden pages stand still.

### Several games at once

- Each page has a name: `connectGame(view, { name: "left" })`, or `?mcp&game=left#room` in the playground. If that name is taken, it becomes `left-2`. No page ever takes the place of another one.
- `games` lists them. Every other tool takes `game`, and every answer says which game it came from, with the number of its page and its build.
- **For tests side by side, give each program its own address:** `http://127.0.0.1:8170/mcp/left` only ever reaches the game `left`.
- Without a name, a program stays with the game that it played first. With several open and none chosen, nobody gets the command, and the answer says so.
- When a page was loaded again, the next command isn't carried out, and the answer says that the game began anew. The one after that goes to the new page.
- When a page closes during an action, the answer says that nobody knows whether it was carried out. Look before trying again.

## 2. Commands

| Kind | Commands |
|---|---|
| **Playing** | `press`, `tap`, `walk`, `use`, `next`, `answer`, `choose` (a line of the open menu), `wait`, `game` (an action that only this game has, section 6) |
| **Seeing** | `look` (what a player could notice), `state`, `log`, `picture`, `own` and `ask` (section 6) |
| **For finding faults** | `inside`: all nodes, hidden places, events and the memory. Nobody should play with it |
| **Comparing** | `recording`: `keep` stores what was played on this page, `check` plays it again with the game as it is now and says what is different (below) |
| **Setting up** | `prepare`, `clock`, `save`. What `prepare` does is marked in the log, because it never shows that a player could do it |
| **Controls** | `cancel`, `release` |

- `walk` and `use` hold the direction keys. They go around walls, around doors that they don't want to use, and look for a new way when something comes into it.
- `look` lists under `can` what can be done: the thing, what it does, whether it can be done now or why not. With `ways` also whether the player can get there.

### Is it still the same after a change?

1. Play something, then `recording` with `{ "do": "keep", "name": "first room" }`.
2. Change the game, and load the page again. The recording is kept in the browser.
3. `recording` with `{ "do": "check", "name": "first room" }`. `same` says whether nothing differs, and `text` says it in sentences: what changed in the game since, when the first difference came, what was expected and what came, and whether it ended the same. `verdict` is explained in `PLAYING.md`, section 3.

`ok` only says that it could be checked. Give the builds to `showGame` too (`build: { engine, game }`), or nobody can say that the build is the same. The open game stands still while another one is checked.

## 3. An action always ends

Each one has a number, and these moments in the log:

- `received`, then `refused` with a reason, or
- `received`, `accepted`, `done` with a result, `ready` when the game takes input again.

`done` is only `ok` when it had its effect: `use` has to reach exactly the thing that was asked for. The reasons are a fixed list (`Why` in `contract.ts`): `not ready`, `not now`, `no way`, `blocked`, `interrupted`, `no effect` and so on.

An answer with `setup` says nothing about the game: no page is open, it was closed, or it stands still.

What a tool is given is checked against its description first: kinds, limits, and two ways of saying something at once. A wrong command is a `bad command`, and the game never hears of it.

Every line of the log has the step of the game it happened in, and every answer names the build.

## 4. Who has the controls

A person or the program, one at a time. An action takes them for the program. `release` gives them back, and so does a lost connection. Nothing stays pressed.

## 5. How a game says what can be done: `this.offer`

```ts
override ready() {
  this.offer({ does: "open", can: () => !this.open || "it is open already", then: (who) => this.opens(who) });
}
```

- The `use` key, `look` and `use` over MCP all ask the same list, so they can't disagree. Of several things, the nearest one counts, and an event comes before it.
- `by: "enter"` is for walking in, such as a door. Someone who arrives in it has to step out first.
- `looking: false`: the player doesn't have to look at it. A direction means exactly that one.
- `seen: false`: a player can't know of it before. Then only `inside` shows it.
- It needs an area called `reach`, or `area`.

Don't listen for the `use` key by hand: a program can't find that.

## 6. What a game adds itself: views, questions and actions

Walking, menus, boards and conversations are the same everywhere. What only one game has, its scripts add. An AI over MCP, Autoplay and tests all get the same.

```ts
// A view: what a player sees and `look` doesn't say. It is in `look().views.fight`.
this.addView("fight", () => ({ turn: "fox", mine: true, fighters: [{ name: "owl-2", health: "9/13", square: [7, 8] }] }));

// A question: what a player could find out without doing anything.
this.addQuestion("reach", { about: "The squares that someone can walk to", needs: { from: "square?" }, answer: ({ from }) => this.squaresFrom(from) });

// An action: several steps that always are the same, in one command.
this.addAction("use item", {
  about: "Uses something from the bag", needs: { item: "text", on: "square" },
  can: () => !this.acted || "has acted",
  *steps({ item, on }) {
    yield { do: "choose", item: "Items" };
    yield { do: "choose", item };
    yield { do: "choose", square: on };
    yield { do: "wait", until: () => this.acted };
  },
});
```

| Called from | View | Question | Action |
|---|---|---|---|
| A program | `look().views` | `game.ask("reach", { from: [2, 3] })` | `act({ do: "game", action: "use item", with: { item: "Potion", on: [1, 0] } })` |
| MCP | `look` | `ask` | `game`. `own` lists what each needs |

- **A view and a question never change anything,** and only say what a player can see, hear or find out. They give plain data.
- **An action only presses what a player presses.** Each step is a command as in section 2, so it can't do what a player can't. It carries out and never decides: what has to be chosen is in `needs`.
- It always ends. A step that fails ends it, and the answer has the number of the `step` and why: `not now`, `interrupted`, `too long`. `broken` means that the game's own code for it has a mistake.
- `needs` can be `text`, `number`, `yes or no`, `square`, each also with `?` when it can be left out, or a list of words. What is given is checked before the game hears of it.
- `can` is asked with what was given, and without anything for the list in `look`.
- End with a `wait` until the effect is there. It can wait through a story that the action itself began. Then "done" means done, and nobody has to guess how long it takes.
- They are there as long as their script. What happens in between, such as a hit, a game tells with `this.report("hit", { … })`, and the log has it.

## 7. Not yet

- Permissions for delivered games. For now anyone may use what is connected.
- Scenes inside the workspace: only a game on its own page can be connected.
- Checks that run on any game.
