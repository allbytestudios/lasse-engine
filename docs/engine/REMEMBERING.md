# What the game remembers, and who has the keys

State on 2026-12-31: built and tested, in `packages/world` (`facts.ts`, `states.ts`, `control.ts`). Events as data come next and will use all three.

## 1. Facts

```json
"facts": {
  "story": 0,
  "bridge-open": false,
  "saw-the-intro": { "value": false, "lasts": "playthrough" },
  "hints": { "value": "on", "lasts": "session" }
}
```

A list of what the game can remember, each with its first value. Scripts read and set them in `world.memory`; dialogues and states use them in `when` and `remember`.

| `lasts` | An older save is loaded | A new game | The tab is closed |
|---|---|---|---|
| `save` (default) | goes back to how it was | begins anew | is in the saved game |
| `playthrough` | stays | begins anew | stays |
| `session` | stays | stays | is forgotten |

- **With the list, a wrong name or a wrong kind of value is a mistake that is found when the game starts,** in dialogues and in the states of all rooms. Without the list nothing is checked.
- Scripts can still keep things under names of their own, such as `this.key` for an open chest. Those last as long as `save`.
- **A playthrough** is everything that comes from one new game. Its name is in each of its saved games, so loading one of another playthrough also brings back what belongs to that one. A new game is a new `World`.
- `playthrough` and `session` need someone who keeps them: `showGame(…, { keeper: browserKeeper("my-game") })`. Without that they are gone with the page.
- What the browser kept is ignored where it is broken or no longer fits the project. A saved game with a wrong kind of value is an error.
- Recordings have all of it in them, so they play the same on another computer.

**For something that should happen only once,** choose how long it is remembered: with `save` it happens again after an older save is loaded, with `playthrough` it doesn't.

## 2. States

How a person or thing is follows from what the game remembers, instead of from whatever moved it last:

```json
{ "scene": "ben", "x": 10, "states": [
  { "when": { "story": { "from": 2, "to": 3 } }, "visible": false },
  { "when": { "story": 4, "met": true }, "x": 90, "scripts": { "Walk": { "facing": "left" } } }
] }
```

- **The first one that fits counts.** If none does, it is as in the file.
- Possible: `x`, `y`, `scale`, `turn`, `alpha`, `visible`, `flipped`, `tint`, `active`, `playing`, `volume`, `sheet` with `cell`, `play`, and settings of its scripts.
- They are worked out before the scripts begin and before the room can be seen, and again when something else is remembered. **While the keys belong to a story, a conversation or a fight, that waits,** so nobody is pulled out of the middle of it.
- Someone who stays in the same state isn't touched, wherever they have walked by now.
- Each state is tried once when the room is made, so a mistake in a late part of the story is found at once.
- A setting of a script is only a value. If the script has to do something to show it, it has to look at it in `update`, as `Walk` does.

## 3. Who has the keys

There is always exactly one owner: `world.keysOf`.

| Owner | When |
|---|---|
| `loading` | The room is changing. Nobody gets any keys |
| `talk` | A conversation |
| `story` | A story that isn't `free` |
| A name of the game's own, such as `fight` or `menu` | A script took them: `const keys = this.takeKeys("fight", (action) => …)` |
| `player` | Nobody else has them |

- **Whoever came last has them, and then they go back by themselves:** after a conversation in a fight, the fight has them again. The one exception is a story that begins during a conversation: the conversation ends first.
- **Nobody locks or unlocks anything.** They come back when it is over, cancelled, or its node is removed. So a lock can't be forgotten.
- **From one to the next there is no gap,** when `then` starts the next one. That also goes for `world.go`.
- **One press is for one thing.** When a script does something with it that takes the keys, the scripts after it don't hear it. When the keys change hands in a step, the rest of what was pressed in that step is dropped.
- A key that is still held when the keys come back counts, so someone who keeps holding an arrow walks on.
- The game can only be saved while the player has them.
- `look()` has the owner as `keys`, so a program that plays always knows why nothing happens.

**Coming into a room** always goes in this order, all of it in the dark: the pictures are loaded, the room is made, its states are worked out, the player arrives, the scripts begin, the areas look who is in them. Only then does the screen get brighter, and whoever has the keys by now has them from the first moment. So a story that begins on entering is never seen starting late.

`Walk.locked` is still there for a single character, such as one who is stunned. It isn't needed for conversations, stories or fights.

## 4. Not there yet

- Events as data.
- Choosing for a dialogue's `once` how long it lasts. It is part of the saved game.
- Removing what the browser kept of a playthrough whose saved games are all gone. It is small.
- Fields for facts and states in the editor. It keeps what is in the file, and renames sheets and animations in states too.
