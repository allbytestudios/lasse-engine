# Stories, walking by itself, and saving

State on 2026-12-31: built and tested, in `packages/world` (`stories.ts`, `walk.ts`, `saves.ts`).

## 1. One thing after the other

```ts
this.story(function* () {
  yield (then) => walk.to({ x: 40, y: 10 }, { then });
  yield 0.5;
  const answer = yield (then) => this.talk({ lines: ["Tea?"], choices: ["Yes", "No"], then });
  if (answer === 0) yield [1, (then) => this.tween(cup, { alpha: 1 }, 0.3, { then })];
});
```

- Each `yield` waits: for seconds, for a function that calls what it is given, or for a list of those at once. Everything in the engine that takes time has a `then`, so all of it fits.
- **The player can't do anything meanwhile**, unless the story is `free`. A conversation in it still gets its keys.
- It takes the time of the game: it stands still with it, and is the same in a recording.
- **It never waits for ever for something that was cut off.** When someone is sent somewhere else, when another `tween` takes over, or when whatever should move or talk is removed, the story goes on in the next step. What it waited for then gives `false`, or nothing for a conversation.
- It is cancelled when its node is removed or the room changes. What it waited for is cancelled too, and what the code has in `finally` still happens.
- `world.stories.open` says whether one keeps the player waiting, and `world.keysOf` who has the keys (`REMEMBERING.md`).

The engine has no list of story commands, and no file format for them. A game that has its own table reads it in a script and turns each row into one of these steps.

## 2. Walking by itself

`Walk.to(place, options)` sends a character somewhere, around the solids that stop it. `then` hears whether they got there: false when there is no way, or when something has been in the way for half a second. `through` goes straight and ignores solids, for a story that begins behind a door. `near`, `speed` and `face` are what they say.

Everyone but the player has `Walk` with `player: false`, so the keys don't move them.

It doesn't look out for other characters, and doesn't look for another way when something moves into it.

## 3. Saving

```ts
if (world.canSave) saves.write("1", world.save());
world.prepare({ do: "load", saved: saves.read("1")! });     // or World.open({ …, saved })
```

- A saved game is the room, where the player stands and where they look, and what is remembered as long as a save (`REMEMBERING.md`). It is plain data with a version number.
- **The rest of the room begins anew.** Whatever should stay, such as an open chest, has to be in `memory`.
- Only while the player has the keys, so not in the middle of a conversation, a story, a fight or a change of rooms: those can't go on from the middle.
- `browserSaves(game, project)` keeps them in the browser (`localStorage`), by name. `write` gives false when the browser refuses.
- The room needs a player of its own.

## 4. Not there yet

- Followers, and people who go out of each other's way.
- Signs over someone's head, and shaking the camera.
- A menu for saving. It comes with the menus.
- Bringing saved games to another device.
