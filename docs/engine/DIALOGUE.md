# Dialogue: what people say

State on 2026-12-31: built and tested, in `packages/world/src/dialogue.ts`. How a conversation looks is in `TALKING.md`. The example is Robin in `apps/playground/room/project.json`.

What people say is data in the project, not code. So an AI or an editor can write it, and every mistake is found when the game starts: a name that nobody has, a face that isn't there, an answer that no choice leads to.

## 1. In the project

```json
"people": {
  "ben": { "name": "Ben", "portraits": { "usual": "ben", "happy": "ben-happy" } }
},
"dialogues": {
  "ben": {
    "who": "ben",
    "says": [
      { "lines": ["Nice weather."], "or": [["It might rain."]] },
      { "when": { "story": { "from": 3 } }, "lines": ["I heard what you did."] },
      {
        "id": "tea", "once": true, "first": true,
        "lines": ["Good morning!", { "text": "Tea?", "mood": "happy" }],
        "choices": [
          { "text": "Yes", "to": "yes", "remember": { "tea": true } },
          { "text": "No" }
        ]
      }
    ],
    "answers": { "yes": { "lines": ["Here you are."], "does": "give-tea" } }
  }
}
```

- **Out of everything in `says` that fits now, one is taken by chance**, and not the same twice in a row. `or` is the same in other words.
- **`when`** compares what the game remembers: a value, `from` and `to`, or `not`. All of them have to be so. What was never set counts as 0 and as false. When the project has a list of `facts`, a name that isn't in it is a mistake (`REMEMBERING.md`). A choice can have it too.
- **`first`**: as long as something with it fits, nothing else is said. **`once`**: one time in a game. It counts as said when its last line is over, not when someone walks away. It needs an `id`, which never changes, because saved games know it.
- **`to`** leads to one of the `answers`, which can have choices again, also back to an earlier one.
- **`remember`** sets something in `world.memory`, or adds to it: `{ "coins": { "add": 5 } }`.
- **`does`** is a name for what the game does next, such as opening a shop. The engine doesn't know what it means. An event can wait for it (`EVENTS.md`).
- **`@` in a line** is something that happens when the letters get there, such as `@sound{bell}` or `@delay{0.5}`, and `@fact{coins}` shows what the game remembers. See `EVENTS.md`, section 4. An @ that is only a letter is written `@@`.
- A line can be said by someone else: `{ "text": "Hm.", "who": "ann" }`. Without anyone, it has no name, such as a sign.

## 2. In a script

```ts
this.speak("ben", { beside: [player, this.node], does: (what) => { … }, then: () => { … } });
```

It gives a function that cancels it, or undefined when there is nothing to say. `world.dialogues.has("ben")` asks first. In a story: `yield (then) => this.speak("ben", { then })`, for a dialogue that surely has something to say.

`Script.talk` stays for lines that a script makes up itself.

## 3. Saved games

What was said last and what was said once are in `world.memory`, under `said/` and the name of the dialogue. So they are saved with everything else.

## 4. Not there yet

- An editor for it, and a check whether each remark can ever be reached.
- Other languages.
