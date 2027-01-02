# Text, bars, buttons, menus and boards

State on 2027-01-01: built and tested, in `packages/world/src/interface.ts`. The example is `duel.scene` at `#play` in the playground.

They are nodes like all others: they are in scene files, move and hide with what they are in, and are drawn in order with the pictures. Nobody writes HTML for them.

```json
{ "kind": "Text", "name": "name", "text": "Bear", "x": 70, "y": -92, "align": "left" },
{ "kind": "Bar", "name": "health", "value": 12, "most": 20, "width": 120 },
{ "kind": "Button", "name": "attack", "text": "Attack", "y": 130 }
```

```ts
this.node.find("attack", Button).on("tap", () => this.attack());
this.node.find("name", Text).text = "Owl";
this.tween(this.node.find("health", Bar), { value: 5 }, 0.3);
```

| Node | Properties, with what they are at first |
|---|---|
| `Text` | `text` (needed), `fontSize` 20, `color` white, `align` `center`, `width` 0 (longer lines go on below when it is set), `down` false (true: it begins at the node and goes down), `font`, `outline` 0 (how wide the line around each letter is), `outlineColor` black |
| `Bar` | `value` 1, `most` 1, `width` 100, `height` 12, `round` 4, `color`, `background`. It empties toward its left end |
| `Box` | `width` 200, `height` 100, `round` 8, `background`, `color` for its edge, or `frame`. For windows |
| `Button` | `text` (needed), `width` 140, `height` 44, `fontSize` 18, `color`, `background`, `enabled` true, `align` `center`, `padding` 12 (from the side it is aligned to), `outline`, `outlineColor`, `frame`, `chosenFrame`, `offFrame`, `called`. It says `tap` |

- **A frame is a picture** in place of the color: `"frame": { "image": "window", "edge": 20 }`. Its edges keep their size, so many pixels of the picture, and what is between them is stretched. Without `edge` all of it is. `color` makes it darker. A button can have another one while it is chosen in a menu, and while it is off.
- **A picture alone tells a program nothing.** `"called": "Fire, learned"` says in words what a person sees there, and isn't drawn. `look`, menus, `tap` and screen readers use it in place of the text. A script can change it at any time. Say nothing in it that can't be seen.
- A button can have children, such as an icon. A program reads the texts among them when the button has no text of its own.
- **The middle of a bar or a button is where the node is.** For a text, `align` says which part of it is there.
- Colors are like `"#ff8080"`, or `"#ff808080"` with how much can be seen.
- **A tap belongs to the topmost button there.** `world.taps` only hears of taps that are on no button. A button that is off is pale, and still keeps the tap from what is behind it. During a conversation, a story, or a change of rooms, no button hears anything.
- **What should stay on the screen** while the camera moves goes into a backdrop with `"pace": [0, 0]`.
- `states` can change their texts, colors and values with what the game remembers.

## Menus

A menu is a node with buttons in it and the script `Menu`, which comes with the engine like `Walk`.

```json
{ "name": "main", "scripts": { "Menu": { "opensWith": "cancel" } }, "children": [
  { "kind": "Box", "width": 190, "height": 180 },
  { "kind": "Button", "name": "items", "text": "Items" },
  { "kind": "Button", "name": "save", "text": "Save" }
] }
```

```ts
const menu = this.node.find("main").script(Menu);
menu.on("choose", ({ name }) => { if (name === "items") this.items(); });
list.fill([{ text: "Herb", then: () => this.eat() }, { text: "Key", enabled: false }]);
list.open();
```

A line can have more than its text: `children: [{ kind: "Sprite", sheet: "herb", x: -80 }]`, measured from the middle of its button.

- **The game under it stands still:** scripts, timers, animations and time. Only what is in an open menu goes on. With `"pauses": false` the game goes on.
- The arrows move, also while they are held. `use` presses, `cancel` (Escape, X, Backspace) goes back, and taps work too.
- **A menu can open another one.** Only the top one hears keys and taps. When one closes, those that were opened from it close too.
- **`ways` says where an arrow goes**, in place of the usual way: `"ways": [["sell", "right", "pay"], ["sell", "down", ""]]`. With an empty name it goes nowhere.
- **`key` tells of every key that the menu has no use for:** an arrow without a way, `cancel` with `"closes": false`, and all others. So a game can go from a row of buttons into a list beside it, or do a second thing with a line.
- With `"passes": true`, the buttons of the menu under it can be tapped too. This one closes first.
- It can't open while the room changes, or during a conversation or a story. A conversation can begin in a menu, which waits for it.
- The game can be saved while only menus are open.
- A node called `pointer` goes to the lower right corner of the chosen button. Put a hand or an arrow in it.
- Put it last in its scene, or other pictures are drawn over it. In a backdrop with `"pace": [0, 0]` it stays on the screen.

| Setting | What it is |
|---|---|
| `opensWith` | A key that opens it while the player walks. `opened`: from the start |
| `columns` 1, `gap` 8, `rowGap`, `rows` 0 | It puts the buttons in rows. With `rows`, only so many are seen and the rest scrolls. Nodes called `before` and `after` are shown when there are more |
| `lines` | Rows of different lengths, by the names of the buttons. They stay where they are then, as with `columns: 0`, where the arrows go to the nearest one |
| `skips` | The arrows pass over buttons that are off |
| `closes` | Whether `cancel` closes it |
| `look` | What buttons made by `fill` look like, as a list with one entry |

It says `open`, `move`, `choose`, `refuse` (a button that is off) and `close`. The example is `room/pause.json` at `#room` in the playground.

### Going on under a menu

Scripts, timers, tweens and animations of nodes **in an open menu** go on while the game under it stands still. So a menu can fade in, and its pointer can move.

The mouse chooses a line by moving to it. A mouse that stays where it is changes nothing, so the keys and a list that scrolls work as always.

## Keys, gamepads and choosing them

- **Everything a player can do has a name,** such as `use`, with any number of keys and buttons behind it. Scripts ask for the name. `keys` in `showGame` has the usual ones.
- **A gamepad works by itself** with `defaultKeys`: it walks, moves through menus and talks. Its buttons are named by their place, because each maker has other letters on them: `PadSouth`, `PadEast`, `PadWest`, `PadNorth`, `PadUp`, `PadDown`, `PadLeft`, `PadRight`, `PadL1`, `PadR1`, `PadL2`, `PadR2`, `PadL3`, `PadR3`, `PadSelect`, `PadStart`. Sticks are `StickUp` and so on, and `Stick2Up` for the right one. A stick points in one of eight directions, without speeds in between.
- It only counts while the page with the game has the focus, as the keys do. Browsers tell of a gamepad once a button on it was pressed.

| In a script | What it does |
|---|---|
| `world.keyMap.codes("use")` | Its keys and buttons now, such as `["KeyE", "PadSouth"]` |
| `world.keyMap.set("use", ["KeyK"])` | Others in their place, at once |
| `world.keyMap.usedBy("KeyK")` | What a key does now, to warn of it |
| `world.keyMap.reset()` | Back to the usual ones |
| `world.keyMap.chosen` | Only what differs from the usual ones, as plain data. `showGame` keeps it with `keep` (see "What belongs to the player") |
| `this.nextKey((code) => …)` | Waits for the next key or button, which then does nothing else. The mouse and taps go on |
| `world.device` | What was used last: `"keyboard"` (also the mouse), `"pad"` or `"touch"`, for showing the right pictures |

```ts
this.nextKey((code) => {
  const { keyMap } = this.world, [other] = keyMap.usedBy(code);
  if (other) return this.warn(other, code);
  keyMap.set("use", [...keyMap.codes("use"), code]);
});
```

- What a player chose isn't part of a saved game.
- `keyMap.on("change", …)` tells when something else was chosen.
- A recording has the chosen keys and each key that was waited for, so it plays the same again.
- In a test, `play.pressCode("KeyK")` presses a key by its own name. For a program, `look().asksForKey` says that the game waits for one, and `press` takes its name then.
- A whole page for it is ready: `ControlsPage`, below.

## Touch screens

On a touch screen a game has the controls of a gamepad: a cross for the left thumb, up to four round buttons in a diamond for the right one, and smaller ones above and between them. **Upright** they are below the picture. **Sideways** the picture has the whole height, and they are beside it, in the empty bars. Where a bar is too narrow for a thumb, they lie over the edge of the picture, as little as possible, and it can be seen through them. They show while `world.device` is `"touch"`, and go when a key, a mouse or a gamepad is used. A script asks for actions as always: `world.keys.isDown("left")` and the press events work the same for a key, a gamepad and a thumb. Recordings and programs only know the actions too.

A game in which the player walks has the cross and two buttons, for `use` and `cancel`, by itself. Others say what they want, in `game.json` or for `showGame`:

```json
"touch": { "move": ["left", "right"], "buttons": [{ "does": "jump" }] }
```

- The buttons have the symbols of a gamepad. With `"text": "Jump"` one has words in place of its symbol.
- `move` is two actions beside each other (left, right), or four (left, right, up, down) for the cross. Sliding goes from one to the other without lifting.
- `"stick": 4` makes the cross a stick, which comes to wherever the thumb lands. It holds one of the four at a time, each change is a new press, and a thumb on a diagonal doesn't flicker. With `"stick": 8` two beside each other count as well, for someone who walks freely.
- Each button holds its action for as long as a finger is on it. A thumb can slide from one of the four to another. `"touch": false` shows nothing.
- A button can do several things at once, as a key can: `{ "does": ["cancel", "run"] }` goes back in a menu, and runs while it is held on the way. With `"does": []` it is there and pale, and does nothing yet.
- **A button is where its action is on a gamepad**, so `use` is the lower one and `cancel` the right one. Others take the next free place, or the one that `at` names: `{ "does": "menu", "at": "PadStart" }`. The places are `PadSouth`, `PadEast`, `PadWest`, `PadNorth`, above the thumbs `PadL1`, `PadR1`, `PadL2`, `PadR2`, and in the middle `PadSelect` and `PadStart`.
- **Sideways, the game fills the screen without the bar of the browser**, as soon as the phone is turned or with the next tap, and upright it goes back. Whoever leaves it by hand isn't brought back before the next turn. iPhones don't allow it in Safari: there a page has to be on the home screen, with a manifest and `viewport-fit=cover` like the playground's. A page that shows a game in a closed frame calls `fillSideways(element)` itself.
- Everything is let go when the page loses the focus, and under a menu or during a conversation nothing counts as held, as with keys.

| In a script | What it does |
|---|---|
| `world.touch.useful("jump", false)` | The button is pale, because it has nothing to do right now. It can be pressed all the same. Each room begins with everything useful |
| `world.touch.controls = false` | The player would rather touch the game itself, so the controls go |
| `world.touch.swapped = true` | Moving is on the right, for the other hand |
| `world.touch.chosen` | What the player chose of the last two, as plain data. `showGame` keeps it with `keep` |

The examples are `run/catch.scene` at `#play`, and `#room`. The code is `touch.ts` and `touch-pads.ts`. Not yet: walking to where someone taps.

## What belongs to the player

Volumes, keys, the controls on a touch screen, and what a game adds itself are one thing, `world.preferences`. They aren't part of a saved game. The project lists its own, each with its first value:

```json
"preferences": { "fastFights": false }
```

| In a script | What it does |
|---|---|
| `world.preferences.get("fastFights")`, `.set("fastFights", true)` | One of the game's own. A name that isn't in the project is a mistake, and so is another sort of value |
| `world.preferences.volume("music")`, `.setVolume("music", 0.5)` | From 0 to 1, heard at once. The groups are `music`, `effects` and `surroundings` |
| `world.preferences.on("change", (name) => …)` | `name` is one of the game's own, or `volumes`, `keys` or `touch` |
| `world.preferences.chosen` | Only what differs from the start, as plain data |
| `world.fullscreen.can`, `.is`, `.set(true)`, `.on("change", …)` | `is` is how it really is, also after the player left it with Escape. Some phones and pages don't allow it, and then `can` is false. Browsers refuse it right after a button of a gamepad |

- **`showGame(host, { keep: "my-game" })` keeps all of it** in the browser, except fullscreen. If the browser doesn't allow that, everything has its first value each time. While a recording is shown, nothing is kept.
- A recording has the keys, the touch controls and the game's own preferences, because they change what happens. It also has the volumes it began with, because a menu shows them. Whoever watches it hears it with their own.
- Without a page, `chosen` in `Play.start` and `World.open` says what was chosen before.

### Two pages that are ready

`OptionsPage` and `ControlsPage` are scripts that every game has, for a node with a `Menu`. The node is in the middle of the first line.

```json
{ "name": "options", "y": -130, "scripts": { "Menu": {}, "OptionsPage": { "sound": "tick", "lines": [
  ["Sound"], ["volume", "music", "Music volume"],
  ["Game"], ["fullscreen", "Fullscreen"], ["check", "fastFights", "Combat speed-up"], ["button", "controls", "Controls"]
] } } }
```

- A line with one text is a heading. `button` is for whatever the game does then: the `Menu` tells of it with `choose`, and `name` is the second text. Fullscreen isn't there where it isn't possible.
- Left and right move a volume by `step` (default 0.05), and a mouse or a finger puts it somewhere. `sound` is heard after each change.

```json
{ "name": "controls", "y": -190, "scripts": { "Menu": {}, "ControlsPage": { "rows": 11, "actions": [["Walking"], ["up", "Up"], ["Doing"], ["use", "Use, talk"]] } } }
```

- It has a column for the keyboard and one for the gamepad. `+` adds a key, and a key can be changed or removed. A key that is taken is only used after a question. **No action ever stays without one:** the last key of a column can't be removed, and if another action takes it, they swap.
- Someone who has only touched the screen sees a note in place of the keys, and below them whether there are controls on the screen and on which side.
- Mouse buttons are shown, but can't be changed here. `"pictures": [["PadSouth", "buttons", 3]]` shows a cell of a sheet in place of a name.

Both have these:

| Setting | |
|---|---|
| `words` | Other words, such as `[["title", "Steering"]]`. `{key}` and `{action}` in them are filled in |
| `looks` | How a part looks, as in a scene file: `[["key", { "frame": { "image": "key", "edge": 8 } }]]`. The parts are `title`, `group`, `label`, `button`, `window`, `question`, `answer`, and `slider` and `check` or `key` |
| `width`, `gap`, `rows` | `rows` lines are seen at once. Children of the node called `before` and `after` show that there are more, and one called `pointer` goes to the chosen thing |
| `open()`, `close()`, `isOpen` | For scripts. `opensWith` of the `Menu` works too |

A wrong word, part or action is a mistake that says which ones there are. For another page of this sort, extend `Page`. Both are in the menu at `#room` in the playground (`room/pause.json`).

### Sliders and check boxes

They are buttons, so they work in a menu, and have the same frames. `text` isn't drawn: it tells programs and screen readers what they are for.

- `{ "kind": "Slider", "text": "Size", "from": 0, "to": 10, "step": 1, "value": 5, "shows": "value" }`. `shows` writes the `value` or the `percent` beside it. `fill` is the color of the full part.
- `{ "kind": "Check", "text": "Hard", "checked": true }`, with `checkedFrame` for a picture of it.
- Both say `change` when a player changed them, and not when a script did.
- Any button can have `called`, for when its words alone don't say enough to a program or a screen reader: a key `E` is called `Use: E`.

## Boards

A `Grid` is a board of squares, in `packages/world/src/board.ts`. The example is `board/jump.scene` at `#play` in the playground. A square is `[column, row]`, counted from 0 at the upper left, and y goes down as everywhere.

```json
{ "kind": "Grid", "name": "board", "columns": 6, "rows": 6, "side": 56, "children": [
  { "name": "fox", "square": [0, 5], "children": [{ "kind": "Sprite", "name": "picture", "sheet": "fox" }] }
] }
```

```ts
board.choices = ways;                                                // what can be chosen now
board.mark("ways", ways, { fill: "#4f7a45", edge: "#a8e08f" });      // again with the same name takes its place
board.on("choose", (square) => board.move(board.find("fox"), square));
```

| | |
|---|---|
| Form | `columns` 8, `rows` 8, `side` 48 (of one square), `color` of the lines, `background`. The node is in the middle of the board |
| Places | `placeOf(square)` and `squareAt(place)`, measured from the middle of the board, as its children are. `has(square)` says whether there is one |
| Things | `put(node, square)` and `move(node, square, { seconds: 0.2, curve, then })`. **A node that moves is on its new square at once**, so rules never wait for the picture. `squareOf(node)`, `nodesOn(square)`, `things` |
| Marks | `mark(name, squares, { fill, edge, around, text, color, picture })`, `unmark(name)`, `unmark()` for all, `marks`. Where several are on one square, their colors mix, and their edges are inside each other. With `around: true` the edge goes around all squares of the mark together |
| Choosing | `choices`, `canChoose(square)`. `choose` tells of a choice, whether it came from a finger, a mouse, the keys or a program. `tap` tells of all other squares |
| Pointing | `point` tells of the square under the mouse, and of none when it leaves. A touch screen has no pointing, so nothing important may depend on it |
| Keys | With `"keys": true` the arrows move a bright edge (`chosen`, and `point` tells of it), and `use` chooses. Without it the arrows are free for the game. Tab and Enter always go through the choices |

- A button that is over a board gets the tap. Taps on a board don't reach `world.taps`. Under a menu, and during a conversation or a story, a board hears nothing.
- A square that the board doesn't have is a mistake that says so. Use `has` to leave out those beside it.
- **Rules and who wins belong to the game.** They need no board, so they can be tested without one. Whose turn it is, `Turns` can work out (below).

### Slanted boards, holes, and squares that differ

```json
{ "kind": "Grid", "name": "field", "form": "diamond", "cell": [76, 44], "sorted": true,
  "kinds": { "#": { "name": "rock", "blocks": true, "hides": true, "fill": "#5b6070" }, "~": { "name": "mud", "cost": 2 } },
  "squares": ["  ....", "..#~~.", "......"],
  "children": [{ "name": "bear", "square": [0, 1], "size": [2, 2] }] }
```

The example is `board/march.scene` at `#play`.

- `form: "diamond"` draws the board as if seen from a corner: columns go down to the right, rows down to the left. `cell` is how wide and high a square is drawn. Rules, squares and the arrow keys stay the same.
- Without a form, `"cell": [64, 42]` makes squares that are less high than wide, for pictures where the ground is seen from in front and above. The lower the second number, the flatter the ground. A script can change `cell` at any time, and everything on the board goes along.
- `squares` has one line for each row, instead of `columns` and `rows`: "." is an empty square, a space is none, and the other signs are in `kinds`. `kindAt(square)` says what one is, and `setKind(square, "#")` changes it.
- With `size` something covers more squares, and its `square` is the upper left of them. `squaresOf(node)` has them all. The node is in the middle of them. `put` and `move` can change it.

### Ways, sight and areas

These only answer a question, and change nothing.

| | |
|---|---|
| `reach(node, most)` | Everywhere it can get to for at most so much, cheapest first: `{ square, size, cost }` |
| `way(node, to)` | The cheapest way, step by step, without the start. Undefined when there is none |
| `distance(a, b, { firstDiagonalFree })` | Steps between two things or squares, from the nearest squares of large ones |
| `sees(a, b)` | Whether no square that hides is in a straight line between them. It is the same in both directions |
| `plus(square, long)`, `line(square, [1, 0], long)`, `block(square, [2, 2])` | The squares of an area, without those that the board doesn't have |
| `hits(squares)` | Each thing on these squares, with those it covers |

- A step costs 1, or what the dearest square costs that it covers then. `cost: (square, usual) => ...` has the last word, where `usual` is Infinity for a square that blocks.
- Everything on the board is in the way. `through: (thing) => ...` says otherwise: true for something to stand on, `"pass"` for someone to walk through but not to stay with.
- `steps: ({ square, size, facing }) => [...]` replaces up, down, left and right, for what turns, jumps, or is long. The board still looks after free squares. `facing` is any word.
- Between two ways that cost the same, the one with the smaller sum of `tie` is taken. A step can have one, such as 1 for each turn.
- `put` and `move` don't look whether a square is free, because some things may share one. `reach` and `way` only give places that are.

### A board in a room with depth

`"corners": [[-82, -70], [82, -70], [227, 150], [-227, 150]]` lays the board between four points of the picture: the corner of the first square, then along its row, and around. Squares get narrower and shorter far away, and taps, marks, ways and everyone on it follow. It takes the place of `side` and `form`. How large the people on it are is for the `Ground` of the room (`LOOKS.md`).

### Walking a way

```ts
board.walk(fox, board.way(fox, square)!, {
  before: (from, to) => (board.distance(bear, from.square) === 1 ? (then) => this.story(this.swipe, { then }) : undefined),
  after: (at) => this.pickUp(at),
  then: (arrived) => this.next(),
});
```

- `before` is called ahead of each step and `after` on each square. The walk stands still until what they give is over: seconds, or anything that a story can wait for. With `false` it ends there.
- It also ends when something else moves or removes the walker. `then` says whether it got to the end.
- It gives a function that cancels it, and then `then` isn't called. In a story: `yield (then) => board.walk(fox, way, { then })`.

### People of the room on a board

For a fight in the middle of a room, the people who walk there become the pieces, and nothing is copied.

```ts
const square = board.nearest(player.worldPosition)!;        // free, and with `size` also for someone large
board.take(player, square, { seconds: 0.6 });                // glides there, and is on the board from now on
board.walk(player, way, { then });                           // turns and plays the animations of its `Walk`
board.leave(player);                                         // stands where it is, and walks in the room again
```

- It stays the same node in the same place of the tree, with its scripts, children and effects. Furniture is still in front of it or behind it.
- The player's keys don't move someone on a board, and the way they were on ends, with `then(false, true)`. So does one that they are sent on later with `walk.to`, such as by a click: use `board.walk` there.
- `Walk` shows each step: `walk-left` and so on, and `stand-left` at the end. `walk.standing = "ready"` makes that `ready-left`. Between steps it changes nothing, so the fight can play what it wants. A script of a game's own hears of steps too, if it has `goes(toward)`, where undefined means standing still.
- If there is no way back from where a character stands, such as behind a wall, `leave` puts them where they came from. Solids don't stop anyone on a board, because its squares say where one can go.
- Areas still notice them, but doors and events that begin by walking into something wait for the keys to be the player's.
- When the board is removed, everyone who was taken is let go first.

### Turns

```ts
const turns = new Turns({ rounds: true });
turns.add("fox", { every: 10 });      // the time between two turns
turns.next();                         // whose turn it is now
turns.ahead(5);                       // whose turns come then, for showing them
```

- With `rounds`, everyone has one turn before anyone has a second. Without it, the quick ones just come more often. At the same time, whoever had a turn last is last.
- `change(who, { every })`, `delay(who, time)`, `first(who)` and `remove(who)`. With `delay(who, time, { ignoresRound: true })` that one turn comes at its time, whatever the round.
- `save()` gives plain data, and `Turns.from(data)` goes on from it.

Three drawings that also work without a board:

| Node | Properties |
|---|---|
| `Arrow` | `from`, `to` (places, measured from the node), `width` 4, `gap` 0 (stays free at both ends), `color` |
| `Dial` | `parts` 4, `filled` 0, `width` 24, `color`, `background`. It fills clockwise from the top |
| `Polygon` | `corners`, such as `[[0, 0], [40, 0], [20, 30]]`, at least three in order around it, and `color` |

## For programs and tests

- `look().sees` has them as `"Bear"`, `12 of 20` and `button "Attack"`, with `, off` at the end for one that can't be tapped.
- `play.tapOn("Attack")` taps a button by its words, its name, or its name with the names of what it is in. It fails, and says why, when a player couldn't tap it: it is off, not on the screen, or behind another one.
- `look().boards` of a program has what is on which square, the marks, and the choices. `{ do: "choose", square: [2, 4] }` chooses one, as a tap. One that isn't a choice is refused.
- `play.tapSquare("board", [2, 4])` taps a square, and `play.point(x, y)` points with a mouse.
- A recording has the taps as places on the screen, and also notices when a text is different.

## Without a mouse

Each button, and each square of a board that can be chosen, has a real one of the browser in the same place (`button-keys.ts`), so Tab, Enter and Space work, and a screen reader reads it. It can't be seen until the keyboard is on it.

## Not yet

- A screen reader doesn't read `Text` and `Bar`.
- Buttons with pictures, or a look of their own while they are held down.
- Places measured from an edge of the screen.
- Parts of a text with another color or size.
- The editor doesn't show them yet.

## Cues of animations, for programs

The log has each cue with a name as `{ "happened": "cue", "cue": "hit", "of": "...", "animation": "swing", "frame": 2 }`, and `look().cue` is the last one with its step.
`{ "do": "wait", "cue": "hit" }` lets the game go on until the next one with that name, for at most 10 seconds, or `seconds`. How they are written: [LOOKS.md](LOOKS.md), section 2.
