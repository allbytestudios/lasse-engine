# Text, bars and buttons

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
| `Text` | `text` (needed), `fontSize` 20, `color` white, `align` `center`, `width` 0 (longer lines go on below when it is set), `font` |
| `Bar` | `value` 1, `most` 1, `width` 100, `height` 12, `color`, `background`. It empties toward its left end |
| `Button` | `text` (needed), `width` 140, `height` 44, `fontSize` 18, `color`, `background`, `enabled` true. It says `tap` |

- **The middle of a bar or a button is where the node is.** For a text, `align` says which part of it is there.
- Colors are like `"#ff8080"`, or `"#ff808080"` with how much can be seen.
- **A tap belongs to the topmost button there.** `world.taps` only hears of taps that are on no button. A button that is off is pale, and still keeps the tap from what is behind it. During a conversation, a story, or a change of rooms, no button hears anything.
- **What should stay on the screen** while the camera moves goes into a backdrop with `"pace": [0, 0]`.
- `states` can change their texts, colors and values with what the game remembers.

## For programs and tests

- `look().sees` has them as `"Bear"`, `12 of 20` and `button "Attack"`, with `, off` at the end for one that can't be tapped.
- `play.tapOn("Attack")` taps a button by its words, its name, or its name with the names of what it is in. It fails, and says why, when a player couldn't tap it: it is off, not on the screen, or behind another one.
- A recording has the taps as places on the screen, and also notices when a text is different.

## Without a mouse

Each button has a real one of the browser in the same place (`button-keys.ts`), so Tab, Enter and Space work, and a screen reader reads it. It can't be seen until the keyboard is on it.

## Not yet

- A screen reader doesn't read `Text` and `Bar`.
- Buttons with pictures, or a look of their own while they are held down.
- Places measured from an edge of the screen, and parts that arrange themselves in rows or lists.
- Parts of a text with another color or size.
- The editor doesn't show them yet.
