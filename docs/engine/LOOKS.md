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
- The example is the yard at `#room`.

### Effects: light and shadow that go over a picture

`gusts` are the light and dark bands that wind draws over high grass. They are made by the engine and need no picture. `drift` moves one or two pictures over something without end, such as the shadows of clouds.

```json
"effects": {
  "wind": { "kind": "gusts", "light": 0.22, "dark": 0.18, "width": 50, "every": 320, "speed": 90, "angle": 12, "color": "#fff2c0", "only": "#5f9050" },
  "clouds": { "kind": "drift", "darkImage": "clouds", "dark": 0.3, "speed": [20, 5], "size": [800, 600] }
}
```

| `gusts` | |
|---|---|
| `light`, `dark` | How much lighter (0 to 4) and darker (0 to 1) it gets in the middle of a band. Default 0.25 and 0.2 |
| `width`, `every` | How wide a band is, and how far it is from one to the next, at least twice the width. Default 80 and 500 |
| `speed`, `angle` | In the world per second, and the direction in degrees: 0 is to the right, 90 is down. Default 120 and 0 |
| `rough`, `patchy` | From 0 to 1: how wavy the edges are, and how much of a band is missing here and there. Default 0.5 |
| `color` | The color of the light. Default white |
| `only` | Only what has about this color changes. So in one picture of a whole village the grass gets gusts, and the houses don't |
| `blades` | Small flecks that light up where a light band goes by, like single blades of grass: `{ "strength": 1, "size": [3, 12], "threshold": 0.75, "soft": 0.1, "grain": 0, "speed": 0 }`. These are the defaults, so `{}` is enough. A higher `threshold` means fewer, `grain` makes them uneven, and `speed` moves them to the right. With `"light": 0` only the flecks light up |

| `drift` | |
|---|---|
| `lightImage`, `darkImage` | Images of the project, at least one. The brighter the picture is, the lighter or darker it gets; black does nothing. Its edges should fit together |
| `light`, `dark` | How much they do. Default 0.2 |
| `speed` | `[x, y]` in the world per second |
| `size` | How large the picture is in the world. Default is its own size |

- Both have a `clock`, as `sway` does, and a picture can have one of each kind: `"effects": ["breeze", "wind"]`.
- They belong to places in the room, so a band goes on from one picture to the next. In a backdrop that moves slower than the room they shift a little when the camera moves.
- Each picture with one of these is drawn by itself, in the same pass. That is fine for a meadow and for a few dozen pictures, and not meant for hundreds of small ones.

### Effects: pictures of light

`"shine": { "kind": "light" }` adds a picture to what is behind it: glows, flames, magic, a sunbeam. Black can't be seen then, and where several lie over each other it gets white. It has nothing to set; how strong it is follows from the sprite's `alpha` and `tint`. It goes together with the other effects, and particles can have it too.

### Effects with an amount: flashes, dissolving, other colors

Of these a picture can have more or less, from 0 to 1, and each picture has an amount of its own.

```json
"effects": {
  "hit": { "kind": "fill", "color": "#ffffff" },
  "glint": { "kind": "brighten", "light": 2.5 },
  "gone": { "kind": "dissolve", "shape": "dots", "glow": "#ffa000" },
  "young": { "kind": "recolor", "saturation": 0.5, "pale": 0.4, "tint": "#ffe0c0" },
  "purple": { "kind": "recolor", "hue": 150, "only": "#00ff00", "width": 40 }
}
```

| Kind | | Starts at |
|---|---|---|
| `fill` | The whole picture takes one `color`. What can be seen through stays so | 0 |
| `brighten` | Every color gets `light` times lighter. Default 2 | 0 |
| `dissolve` | Breaks into pieces that vanish. `shape` is `squares` (default) or `dots`, `grid` how many there are beside and below each other (`[10, 10]`), and `from` where it begins: `top`, `bottom` or `all`. With `glow`, red, green and blue are at least as bright as in that color meanwhile | 0 |
| `recolor` | Turns the `hue` by degrees, then changes `saturation` (0 is gray), `brightness`, how much white is mixed in (`pale`), and multiplies with `tint`. With `only` just the hues around that color change: fully within `width` degrees (30), less and less for `soft` more (15), and only from a saturation of `least` (0.15) | 1 |
| `own` | What the game has written itself (below) | 1, or its own `amount` |

```ts
const hit = this.node.find("body", Sprite).effect("hit");
hit.amount = 1;
this.tween(hit, { amount: 0 }, 0.5, { curve: "slow-end" });
```

- In an event: `{ "do": "effect", "who": "beetle", "effect": "hit", "from": 1, "to": 0, "seconds": 0.5, "curve": "slow-end" }`. The event waits for it.
- It only changes looks. Someone who has dissolved is still there until a script removes them.
- At 0 the picture is drawn together with all others and costs nothing more.
- They come in this order: `recolor`, light and shadow that go over it, `dissolve`, the sprite's own `tint`, `brighten`, `fill`, `own`. So white is white, also for a sprite with a tint.
- **Many that look the same cost little.** From eight pictures with the same sheet, cell, size, tint, effects and amounts, one is painted and the others are copies. A hundred of them took 1.4 ms of a processor slowed down to a quarter, in place of 5.6, and the graphics card had about a tenth of the work.
- In the example the chests glint when they are opened, and one tree in the yard has autumn colors.

### Effects of your own

What belongs to one game stays in that game: a small piece of GLSL, the language of graphics cards. `showGame` gets the texts as `codes`, such as `codes: { sheen }` with `import sheen from "./sheen.glsl?raw"`.

```json
"sheen": { "kind": "own", "code": "sheen", "values": { "tone": "#fff0c0", "wide": 0.25, "every": 2 }, "room": 1 }
```
```glsl
vec4 effect(vec4 color, vec2 at) {
  float stripe = fract(time / every) * 3.0 - 1.0, away = abs(at.x + at.y * 0.4 - stripe);
  color.rgb += tone * amount * (1.0 - smoothstep(0.0, wide, away));
  return color;
}
```

`effect` is asked for every point of the picture and gives its color. `color` is what the picture has there after all other effects, as red, green, blue and how much can be seen, from 0 to 1. `at` is where it is in the cell, from 0 to 1 from its top left corner. These are there too:

| | |
|---|---|
| The names in `values` | Numbers, two to four numbers as a `vec`, and colors as a `vec3` |
| `amount` | How much this picture has of it. `sprite.effect("sheen").amount` changes it |
| `time` | In seconds. It stands still with the game, unless `clock` is `always` |
| `pictureAt(at)` | The color of the picture at another point of the same cell, and nothing outside it |
| `onePoint` | How high one point of the screen is, as a part of the picture, for soft edges |
| `onePixel` | How wide and high one pixel of the picture file is, as a part of the cell, such as `pictureAt(at + vec2(onePixel.x, 0.0))` for the next one |
| The names in `pictures` | Up to four other pictures: `"pictures": { "noise": "clouds" }` is `texture(noise, at)`. They repeat without end, and their colors are multiplied already by how much can be seen |
| `place` | Where the point is in the room. Pictures whose code uses it are never copies of each other |
| `chance(vec2)`, `cloudy(vec2)`, `brightness(vec3)` | A number by chance that is always the same, the same but flowing, and how light a color is |

- With `room` above 1, up to 4, `at` goes below 0 and above 1, so that it can draw around the picture.
- With `"moves": false` nothing is drawn again while nothing changes.
- A mistake in the code stops the game at the start, with its line.
- **Names that are taken**, for values, pictures and your own functions: everything in the table above, `effect`, `main`, `texture`, `finalColor`, and what begins with `engine`, `gl`, or `u` or `v` and a capital letter. The words of GLSL itself, such as `mix`, aren't for values either.
- In a browser without WebGL the game goes on without any effect that has to be painted, also the ready-made ones. Only swaying stays, and what dissolves gets fainter. So don't let an effect be the only sign of something that a player has to know.
- `if` and loops with a fixed end work. It is the GLSL of WebGL 1, so that it runs on old phones too: no `fwidth`, no whole numbers in `%`.

## 3. Backdrops

`{ "kind": "Backdrop", "pace": [0.4, 1], "repeat": [3500, 0] }` holds pictures that move less than the room when the camera does, so they look far away.

- `pace` 1 moves like the room, 0 always stays on the screen, and 2 looks nearer than the room.
- A backdrop is at its place in the file while the camera looks at 0, 0. The zoom makes no difference to that.
- With `repeat` it begins again after that distance, as often as it takes to fill the screen. A picture in it may reach one whole repeat to either side.
- Only the drawing changes. Positions stay as they are, and `lookAt` leaves backdrops out.

### Particles

Many small things that fly for a while, such as sparks, dust, leaves or rain:

```json
{ "kind": "Particles", "name": "dust", "from": [400, 200], "rate": 12, "life": [3, 5], "ahead": 5, "toward": [1, 0], "spread": 20, "speed": [4, 10], "alphas": [0, 0.5, 0], "colors": ["#fff2c0"] }
```

| Property | What it is |
|---|---|
| `rate` 10, `life` 1 | How many come in a second, and for how many seconds each is there. So about `rate × life` are there at once, and 1000 at most |
| `from` 0 | Where they come from, around the node: a box `[width, height]`, or the radius of a circle |
| `toward` [0, -1], `spread` 0 | The direction they set off in, and how many degrees to each side of it. 180 is every way |
| `speed` 50, `pull` [0, 0] | Distance per second, and what pulls at them: `[0, 200]` lets them fall |
| `spin` 0 | Degrees per second. They begin at any angle then |
| `slow` 0 | How much speed they lose in a second, until they stand still |
| `orbit` 0 | How fast they are carried around the node, in degrees per second. Each keeps its own direction too, so they go in circles: larger ones when they are fast and `orbit` is low. What pulls at them is carried along |
| `shades` 0 | Each one's hue differs from `colors` by up to so many degrees, to both sides |
| `effects` | Effects of the project, such as one of the kind `light`, which is the only one that dots know |
| `sizes` [1], `alphas` [1], `colors` ["#ffffff"] | From birth to end, evenly spread: `[1, 0]` shrinks to nothing |
| `sheet`, `cells` [0] | Their picture, chosen from these cells. Without a sheet they are round dots, 8 wide. Put the `feet` of the sheet in the middle |
| `ahead` 0 | So many seconds are over already at the start, so that the air is full |
| `active` true | Whether new ones come. Those that fly go on to their end |

- `life`, `speed`, `spin`, `slow` and `orbit` can have two numbers. Each one gets something between them.
- **For a hit or an explosion:** `"active": false`, and `node.burst(20)` in a script. `node.on("end", …)` comes when the last one is gone.
- They only look. Nothing notices them, `look()` doesn't count them one by one, and they have a chance of their own, so a game and its recording go the same way with and without them.
- They move with their node and are in its place of the drawing order.

The example is the chest at `#room`, when it opens.

### Rooms with depth

In a picture of a deep hall or a hill, people get smaller and slower the further they go. A `Ground` says how large things are at each place:

```json
{ "kind": "Ground", "shapes": [[[-320, -90, 0.3], [320, -90, 0.3], [320, 200, 1], [-320, 200, 1]]], "vantage": [0, -400], "lean": 0.3 }
```

- **Places stay points of the picture.** Walls, areas, ways and the camera know nothing about depth. Only sizes and speeds change.
- Each shape has three or four corners, `[x, y, size]`. Between them the size changes evenly, which is exact for flat ground. A hill or stairs are several shapes that share corners. Beside all of them, the nearest edge counts.
- People walk as many times slower as they are smaller. A fourth number at a corner says otherwise: `[0, 0, 0.6, 0.4]`.
- It counts for every `Character`, and for other nodes with `"onGround": true`, with all that is in them: pictures, feet, reach. Their own `scale` stays free for scripts, and `node.depth` is what the ground makes of it.
- With `vantage` everyone leans toward that point, and `lean` says how much: 1 is exactly toward it. Never more than 30 degrees.
- In a script: `world.ground.at(place)` gives `{ size, pace }`. For a program, `look()` has the `size` of everything that the ground makes smaller.
- A board gets the same depth with `corners`, its four corners in the picture (`INTERFACE.md`).

The example is `board/hall.scene` at `#play`.

**Placing it by eye:** run the scene in a project, open **Nodes**, and choose the `Ground` (in the hall it is called `ground`). Then:

- Drag a corner. Pieces that share it stay joined. A figure at each corner shows how large people are there, and everyone in the room changes at once.
- **Size here** is for the corner that was chosen last. With the keyboard, arrows move a corner (10 at a time with Shift), and + and - change its size.
- The blue point is where people lean toward, and **Lean** says how much.
- **Copy for the file** gives the text for the scene's file. Until it is pasted there, Run begins with the old corners.

On a page of your own, `showGroundHandles(view)` does the same with what `showGame` gave, and `destroy()` takes it away. `height` is how high people are at size 1. A handle outside the picture waits at its edge.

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
