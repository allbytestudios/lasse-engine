# A program plays: the game interface and MCP

State on 2027-01-01: built and tested, in `packages/interface`. The reasons for its shape are in `LAYERS.md`.

It lets a program, a test or an AI see and play a running game through the same keys and taps as a person. It reports what happens and never judges.

## 1. Try it

1. `npm run mcp` starts the relay on this computer, at `http://127.0.0.1:8170/mcp`. Only this computer can reach it.
2. `npm run dev`, and open the playground at `?mcp#room`.
3. Connect an MCP client, and begin with `look`.

A game of your own calls `connectGame(view)` from `@lasse-engine/interface`, with what `showGame` gave. Without that call nothing listens, and the game runs the same.

The page with the game must stay visible: browsers let hidden pages stand still.

## 2. Commands

| Kind | Commands |
|---|---|
| **Playing** | `press`, `tap`, `walk`, `use`, `next`, `answer`, `wait` |
| **Seeing** | `look` (what a player could notice), `state`, `log`, `picture` |
| **For finding faults** | `inside`: all nodes, hidden places, events and the memory. Nobody should play with it |
| **Setting up** | `prepare`, `clock`, `save`. What `prepare` does is marked in the log, because it never shows that a player could do it |
| **Controls** | `cancel`, `release` |

- `walk` and `use` hold the direction keys. They go around walls, around doors that they don't want to use, and look for a new way when something comes into it.
- `look` lists under `can` what can be done: the thing, what it does, whether it can be done now or why not. With `ways` also whether the player can get there.

## 3. An action always ends

Each one has a number, and these moments in the log:

- `received`, then `refused` with a reason, or
- `received`, `accepted`, `done` with a result, `ready` when the game takes input again.

`done` is only `ok` when it had its effect: `use` has to reach exactly the thing that was asked for. The reasons are a fixed list (`Why` in `contract.ts`): `not ready`, `not now`, `no way`, `blocked`, `interrupted`, `no effect` and so on.

An answer with `setup` says nothing about the game: no page is open, it was closed, or it stands still.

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

## 6. Not yet

- Menus: what can be chosen, and moving in them. Buttons can be tapped already.
- Permissions for delivered games. For now anyone may use what is connected.
- Scenes inside the workspace: only a game on its own page can be connected.
- Checks that run on any game.
