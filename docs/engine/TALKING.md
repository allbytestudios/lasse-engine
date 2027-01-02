# Conversations

State on 2026-12-31: built and tested, in `packages/world` (`talk.ts` decides what happens, `talk-box.ts` draws it). The example is the neighbour in `apps/playground/room`.

## 1. In a script

```ts
this.talk({
  who: "Robin", portrait: "robin", beside: [player, this.node],
  lines: ["Good morning!", { text: "Would you like some tea?", portrait: "robinHappy" }],
  choices: ["Yes, please", "No, thank you"],
  then: (choice) => { … },
});
```

- The text appears letter by letter. `use` shows the rest, then the next line, and takes the answer that is chosen. `up` and `down` go through the answers.
- **All keys belong to the conversation while it is open.** Nobody walks away or opens a chest, and scripts don't hear the keys. The rest of the game goes on. A game that wants clicks too adds `MouseLeft` to the keys of `use`.
- `then` comes when it is over, with the number of the answer, and can start the next one. It doesn't come when the conversation is cancelled: its node is removed, or the room changes.
- There is one at a time. Starting a second one is an error; `world.talk.open` says whether there is one.
- What people say at which point of a story can be data in the project (`DIALOGUE.md`). Who turns to whom is up to the game.

## 2. How it looks

`talk` in the project file: font, sizes, colors, speed, a picture as a frame, a plate for the name, and sounds. All of it has defaults. `TalkFile` in `talk.ts` lists it, and a mistake is an error with its place. Fonts are given to `showGame` as `fonts`, by name.

`portraitLift` puts portraits that much higher, in units of the screen, so that heads stand out a little above the box. What is below a portrait then is covered by the plate with the name, if that is high enough.

The box is at the bottom, or at the top if it would hide more of the people in `beside` there. The answers are on the other side than the player.

## 3. For programs

`lookAt(world).says` has who speaks, the part that has appeared, whether that is all, and the answers with the chosen one. Conversations are part of recordings, and a recording notices when someone says something else than before.

## 4. Why HTML

Measured on 2026-12-31 in Edge without a window, one line of 190 letters appearing over 240 frames, time in scripts per frame (half of the frames were faster):

| | HTML | PixiJS text |
|---|---|---|
| Normal speed | 0.5 to 0.6 ms | 1.0 to 1.2 ms |
| Processor 4 times slower | 2.0 to 2.1 ms | 3.7 to 4.0 ms |

Without any box a frame took 0.3 and 1.2 ms. The time of the graphics card isn't in these numbers, and an inventory hasn't been measured. Nobody who makes a game writes this HTML.

## 5. Not there yet

- Colors or bold words inside a line. No game has needed them yet.
- Choosing an answer by pointing at it. A click takes the one that is chosen.
- A box next to the one who speaks, or without a frame around it.
- Fields for `talk` in the editor.
