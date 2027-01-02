# How things look, move and sound

Built on 2026-12-31. The tests are in `packages/world/src/looks.test.ts`, and the yard in the playground (`#room`) uses most of it.

## 1. Every node

| Property | What it does |
|---|---|
| `turn` | Turned clockwise, in degrees, with everything in it. Shapes turn too, so walls, areas and finding a way follow |
| `alpha` | How much of it can be seen, from 0 to 1, with everything in it. At 0 it isn't drawn, but it still blocks and notices |
| `scale` | One number for both directions, so that a round shape stays round |
| `uses` | Sheets that only its scripts show, so that their pictures are loaded with the room |

## 2. Sprites

- `stretch: [across, down]` is the picture's own width and height, on top of `scale`. What is inside the sprite isn't stretched. Below 0 it is mirrored.
- `tint: "#ff8080"` multiplies the picture with a color. White changes nothing. What is inside the sprite keeps its own color.

What is drawn over what comes from the order in the file, and inside a `sorted` node from how far down things stand. There is no separate number for it.

### Cues and offsets in an animation

```json
{ "sheet": "swing", "frames": [5, 6, { "cell": 7, "offset": [4, -2] }, 4], "repeat": "once",
  "cues": [{ "frame": 2, "name": "hit" }, { "at": 0.18, "sound": "swish" }, { "frame": 3, "shift": -0.05, "sound": "step" }] }
```

- A cue has a `name` that scripts hear, a `sound` (with its own `volume` if needed), or both: `sprite.on("cue", ({ name, frame, animation }) => ...)`. What a hit does stays in the script.
- Its place is either `frame` or `at`. `frame` is the place in `frames`, counted from 0, and not the cell: frame 2 here shows cell 7. `at` is in seconds from the start at normal speed. Both go along with the speed of the animation.
- **`shift` is time:** seconds of the game, earlier or later, whatever the speed. It makes up for a sound file that begins late.
- **`offset` is place:** how far the picture of one frame is moved, in the same pixels as the cells of the sheet. The node, its shapes and its feet stay. It is mirrored, turned and made larger with the picture, and it jumps from frame to frame. To let something glide, use `tween` on the node.
- Each cue comes once in every round, also when one step passes several. All of them come before `end`. In a back-and-forth, `frame` counts on the way there; `at` can also be on the way back.
- A shift before the start comes at once, and in a loop at the end of the round before. One after the end comes just before `end`, and in a loop in the next round.
- When another animation begins, what was still to come is dropped. Setting `frame` by hand jumps over cues.
- The editor keeps them when frames are moved or removed, but can't change them yet.

### Placing sounds by ear

`mountCueTool(host, { project, images, sounds, placeOf })` from `@lasse-engine/editor` shows a page for it. It takes the same project, pictures and sounds as `showGame`. The animation plays again and again on the real engine, its pictures lie on a line as wide as they are long, and each sound has a slider of 1 ms, a volume, and a head start (`shift`). A change is heard as soon as its moment comes again. **Speed** plays it slower or faster; only the head start stays the same then. The example is at `#sounds` in the playground.

**Saving.** A page can't write files, so a small program does it: `npm run save -- <folder of the game>` (port 8171, or `LASSE_SAVE_PORT`). `placeOf(set, animation)` says where the cues are: `{ file: "rooms/yard.json", path: ["animations", "smith", "hammer"] }`, with the file counted from that folder. The program:
- changes only the `cues` of that animation; every other character of the file stays as it is,
- changes only JSON files that exist already inside the folder, and never follows a link out of it,
- only listens to pages from this computer,
- refuses when the cues in the file are no longer the ones that the page was opened with.

Without `placeOf` or the program, **Copy** gives the cues as text. Animations written in TypeScript can only be copied.

A sound begins at its exact time, not at the next step: `world.sound.on("play")` says with `wait` how long after the step that is. All of them come one step (1/60 second) after the picture. `world.setCues(set, animation, cues)` changes them while it plays, for tools.

### Effects: plants in the wind

The project describes an effect, and any number of sprites have it. It only changes how they look: nothing in the game or in a recording knows of it.

```json
"effects": { "breeze": { "kind": "sway", "strength": [0.02, 0.12], "push": 0.4, "travel": 250 } }
```
```json
{ "kind": "Sprite", "sheet": "tree", "x": 250, "y": -90, "effects": ["breeze"] }
```

| `sway` | |
|---|---|
| `strength` | How far the top moves, as a part of its height. With `[least, most]` the wind goes between them. Default `[0.02, 0.08]` |
| `interval` | How many seconds the wind takes to change. Default 3.5 |
| `speed` | How often it goes back and forth in a second. Default 0.4 |
| `push` | From -1 to 1. 0 leans as far to both sides, 1 only to the right. Default 0 |
| `travel` | How fast a stronger wind goes through the room, in the world per second, so that it reaches one plant after the other. Below 0 it goes to the left. With 0, the default, each plant has its own wind |
| `clock` | `game` stands still while a menu lets the game stand still, `always` goes on. Default `game` |

- **The foot stays where it is:** the `feet` of the sheet, or without them the lower edge of the picture. So each plant needs its own sprite. A whole meadow in one picture would lean as one.
- It is a lean, and not a bend. All plants are still drawn in one go: 300 of them took about 2 ms for each picture on a processor slowed down to a quarter.
- A script changes it with `sprite.effects = ["storm"]`.
- **What the camera can't see isn't drawn** and costs next to nothing, whether it moves or not. While something that sways can be seen, each picture is drawn anew, which uses more battery than a still one.
- The example is the yard at `#room`. Not yet: light and dark bands over grass, and effects that change colors.

## 3. Backdrops

`{ "kind": "Backdrop", "pace": [0.4, 1], "repeat": [3500, 0] }` holds pictures that move less than the room when the camera does, so they look far away.

- `pace` 1 moves like the room, 0 always stays on the screen, and 2 looks nearer than the room.
- A backdrop is at its place in the file while the camera looks at 0, 0. The zoom makes no difference to that.
- With `repeat` it begins again after that distance, as often as it takes to fill the screen. A picture in it may reach one whole repeat to either side.
- Only the drawing changes. Positions stay as they are, and `lookAt` leaves backdrops out.

## 4. Changes over time

`this.tween(this.node, { alpha: 0, y: 20 }, 0.5, { curve: "slow-end", then: () => this.node.remove() })` in a script. The curves are `even`, `slow-start`, `slow-end` and `smooth`, which is the default.

- It runs in the time of the game: it stands still in a pause, and is the same in a recording.
- The last one that is asked for a value changes it. An earlier one keeps the values that are left to it.
- It ends with the script or with the node that it changes.

## 5. Sound

A project names its sounds: `"sounds": { "wind": { "file": "wind", "group": "surroundings", "volume": 0.5 } }`. `showGame` gets the files themselves in `sounds`, like the pictures. With `"speed": 2` a sound is twice as fast and an octave higher.

- `{ "kind": "Sound", "sound": "wind" }` goes on while the room is there. With `reach` it is loudest where the node is, comes from that side, and can't be heard further away.
- `"music": true` makes it the music of the room. It fades over. The same music goes on in the next room, and so it does in a room without music.
- Scripts use `this.world.sound`: `play("bell", { from: this.node })`, `playMusic("battle", { fade: 2 })`, `stopMusic()`.
- The player's volumes: `world.preferences.setVolume("music", 0.5)`. The groups are `music`, `effects` and `surroundings`.

The world only says what there is to hear, so a game without a page has the same sounds, and `lookAt(world).hears` lists them. Browsers allow sound only after a key or a click.

## 6. Pictures for each room

`showGame` loads the pictures of the first room, and those of another room when the player goes there. While the screen is dark, the game waits until they are there, and then it lets go of the ones that the new room doesn't need.
That waiting happens between two steps, so it isn't in a recording and changes nothing about the game. If a picture can't be loaded, the room opens without it and the error is reported.

A picture that a script shows and that no `uses` names is loaded when it is first drawn, so it appears a moment late.

## 7. The camera

- With `"follow": true` it follows the player. In a script, `camera.target = node` lets it follow someone else, and `undefined` ends that.
- `"free": 0.6` lets whoever it follows move in the middle 60% of the screen without it. When they leave that part, it brings them back to the middle, as calmly as `smooth` says.
- `limits` is what it never shows more than, and a script can change it, such as to the size of a board. `this.tween(camera, { zoom: 1.25 }, 0.5)` comes nearer.
