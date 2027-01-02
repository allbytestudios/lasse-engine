# Events: what happens in a room

State on 2026-12-31: built and tested, in `packages/world/src/events/`. The editor keeps events in its files, and has no fields for them yet.

An event is something that happens step by step: someone comes in, people walk and talk, the story goes on. **Events are data in the project, and each part of them is an object of a class in the engine.** So an AI or an editor can write them,
every mistake is found when the game starts, and a game adds its own commands the same way as the engine does.

## 1. In the project

```json
"events": {
  "ben-has-news": {
    "about": "Ben comes over as soon as the bridge is open",
    "room": "village",
    "starts": { "on": "enter" },
    "when": { "bridge-open": true },
    "once": "save",
    "steps": [
      { "do": "moveTo", "who": "ben", "to": "well" },
      { "do": "faceCharacter", "who": "ben", "other": "player" },
      { "do": "dialogue", "who": "ben", "lines": ["There you are!@shakeCamera{0.5}", "Did you hear that?"], "beside": "ben" },
      { "do": "moveTo", "who": "ben", "to": [40, 10], "sync": false },
      { "do": "delay", "seconds": 1 }
    ],
    "remember": { "story": { "add": 1 } }
  }
}
```

- **`starts`** is what sets it off. With a list, any of them does. **`when`** and **`conditions`** have to be so as well, all of them.
- **Once it is set off, it happens.** There is no skipping. **`once`** says that it doesn't happen again, and for how long that is remembered: `save`, `playthrough` or `session` (`REMEMBERING.md`).
- **`remember`** is set when the event is over, together with `once`. An event that is broken off, such as by loading, hasn't happened.
- **An event belongs to one room** and can only use what is in it. The command `scene` leads to another room, and has to be the last one.
- **One at a time.** When several could begin, the first one in the file does.
- **The next step waits for the one before it.** With `"sync": false` it doesn't. The event is over when everything is, also what nobody waited for.
- Names are those of the nodes in the room, and `player`. A place is `[x, y]`, measured in what that node is in, or the name of a node.

**Who has the keys:** the event, until it is over (`REMEMBERING.md`, section 3). An event with `enter` begins in the dark, so the room is first seen with the event already going on. The player never has the keys in between, also when the event leads to another room.

## 2. What sets it off

| `on` | When |
|---|---|
| `enter` | The player comes in, also by loading |
| `reached` | Everything it needs becomes so while the player is in the room, or is so when they come in |
| `walkInto` (`area`) | The player walks into an area |
| `use` (`thing`, `facing`) | They press the key next to something. It needs an area called `reach`. With `"facing": false` they don't have to look at it. Scripts do the same with `this.offer` (`TRIGGERS.md`) |
| `talk` (`who`) | The same, with someone |
| `dialogue` (`dialogue`, `moment`, `does`) | A dialogue `starts` or `ends`, or something in it has this `does`, such as an answer |
| `called` | A script asks: `world.events.call("ben-has-news")` |

Events hear the key before the scripts of the room do. When one begins, the scripts don't hear that press.

**Conditions** (`is`): `facts` (`when`), `present` (`who`: in the room and visible), `any` and `not` (`of`: a list of others).

## 3. Commands

| | |
|---|---|
| People | `moveTo`, `position`, `jump`, `speed`, `face`, `faceCharacter`, `animation` |
| Seeing | `visibility`, `alpha`, `fadeIn`, `fadeOut`, `change` (several numbers of something, bit by bit), `effect` (how much of an effect a picture has, such as a white flash), `add` and `remove` (a scene of the project, such as a picture) |
| Camera and screen | `moveCamera` (to a place or someone, and zoom), `shakeCamera`, `tint`, `flash` |
| Talking | `dialogue` (lines of its own), `speak` (a dialogue of the project) |
| Sound | `sound`, `music` (without `play`, it stops) |
| Order | `delay`, `together`, `if` (`when`, `conditions`, `then`, `else`) |
| The rest | `remember`, `scene` |

`describe(world.kinds)` gives all of them with their fields, also those of the game. That is what an editor or an AI should read.

**Someone who can't get to a place is put there,** with a warning in the console, so that the event always goes on. `"through": true` goes straight there, through everything.
**After an event** everyone looks where they looked before it, except the player, and the camera is as before. A tint stays until the next one or the next room.

## 4. Commands in a text: `@`

`"Really?@emote{question} @delay{0.5}Well..."`

**They are the same commands as in an event,** not a second system. What is in the braces goes to the field that the command chooses for it, and whoever says the line is its `who`.

- **Each happens when the letters have got to it.** The text goes on meanwhile; only `@delay` holds the letters up.
- **Someone in a hurry misses nothing:** when the whole line is shown at once, everything in it still happens, without the delays. Everything in a line has begun before the next line comes.
- **A line that is only commands** is never seen: they happen, and the next line comes.
- **A command that takes the keys,** such as a shop, has them until it gives them back. Then the conversation goes on.
- In the engine these can be in a text: `delay`, `face`, `animation`, `sound`, `music`, `shakeCamera`, `flash`, `remember`. `@remember{met}` sets it to true, `@remember{story=3}` to a value, and `@remember{coins+5}` adds.
- **`@fact{coins}`** is replaced by what the game remembers. `@@` is an @ that is only a letter.
- They work in every text of the project, in dialogues and in events, and are checked when the game starts. Lines that a script makes up itself (`Script.talk`) are shown as they are.

`does` in a dialogue is for what comes after an answer, and events can wait for it. `@` is for what belongs to a word.

## 5. What a game adds

```ts
class Emote extends commandWith({ who: fields.node, sign: fields.choice("question", "surprise"), seconds: fields.optional(fields.seconds) }) {
  static override readonly inText = (sign: string) => ({ sign }); // also as @emote{question}
  *run(stage: Stage): Steps {
    const sign = stage.world.add(`sign-${this.sign}`);
    sign.worldPosition = stage.find(this.who).worldPosition;
    yield this.seconds ?? 1;
    sign.remove();
  }
}
showGame(element, { project, scripts, commands: { emote: Emote } });
```

- **The fields say what can be in the file.** They are checked when the game starts, and `this.sign` has the right type.
- `triggerWith` has `listen(stage, start)`, and `conditionWith` has `isSo(world)`. They go to `triggers` and `conditions`.
- A name that the engine has already is a mistake.
- **Whatever a command starts through the `stage`** ends with the room.
- `Walk` is who walks in an event. A script of a game's own can do that too, when it is an `Actor`: `facing`, `speed`, `to` and `face`. Anything else glides.

## 6. For programs that play

`world.events.now` is the event and its step, `world.events.here` lists those of the room with `done` and `ready`, and the world says `event` when one begins or ends. Recordings play events again exactly.

## 7. Not there yet

Compared with the map events of RPG Maker MZ, looked up on 2026-12-31:

| Missing | Could be |
|---|---|
| Weather | A node that makes many small pictures |
| Typing a number or a name, choosing an item | Commands that take the keys, with the game's interface |
| A countdown | A fact that changes with time, and a place on the screen for it |
| Going on with the music from before | `music` with a name for "the one before" |
| Steps that repeat, and events that go on beside the game | Scripts do this now |
| Color, size and icons inside a text; a line that goes on without a key | Marks in the text that are about looks, so they belong to the conversation box and aren't commands |
| Not letting the player save or open the menu for a while | The keys' owner already stops saving during events |

- The editor: events on the scene with their order as numbers, the stack of events, and fields from `describe`.
- A check whether an event can ever happen.
