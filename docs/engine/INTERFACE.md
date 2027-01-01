# Text, bars, buttons and menus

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
| `Button` | `text` (needed), `width` 140, `height` 44, `fontSize` 18, `color`, `background`, `enabled` true, `align` `center`, `padding` 12 (from the side it is aligned to), `outline`, `outlineColor`, `frame`, `chosenFrame`, `offFrame`. It says `tap` |

- **A frame is a picture** in place of the color: `"frame": { "image": "window", "edge": 20 }`. Its edges keep their size, so many pixels of the picture, and what is between them is stretched. Without `edge` all of it is. `color` makes it darker. A button can have another one while it is chosen in a menu, and while it is off.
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

## For programs and tests

- `look().sees` has them as `"Bear"`, `12 of 20` and `button "Attack"`, with `, off` at the end for one that can't be tapped.
- `play.tapOn("Attack")` taps a button by its words, its name, or its name with the names of what it is in. It fails, and says why, when a player couldn't tap it: it is off, not on the screen, or behind another one.
- A recording has the taps as places on the screen, and also notices when a text is different.

## Without a mouse

Each button has a real one of the browser in the same place (`button-keys.ts`), so Tab, Enter and Space work, and a screen reader reads it. It can't be seen until the keyboard is on it.

## Not yet

- A screen reader doesn't read `Text` and `Bar`.
- Buttons with pictures, or a look of their own while they are held down.
- Places measured from an edge of the screen.
- Animations and tweens in a menu stand still too, while it pauses the game.
- Parts of a text with another color or size.
- The editor doesn't show them yet.
