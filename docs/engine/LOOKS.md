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
- The player's volumes: `view.audio.setVolume("music", 0.5)`. The groups are `music`, `effects` and `surroundings`.

The world only says what there is to hear, so a game without a page has the same sounds, and `lookAt(world).hears` lists them. Browsers allow sound only after a key or a click.

## 6. Pictures for each room

`showGame` loads the pictures of the first room, and those of another room when the player goes there. While the screen is dark, the game waits until they are there, and then it lets go of the ones that the new room doesn't need.
That waiting happens between two steps, so it isn't in a recording and changes nothing about the game. If a picture can't be loaded, the room opens without it and the error is reported.

A picture that a script shows and that no `uses` names is loaded when it is first drawn, so it appears a moment late.
