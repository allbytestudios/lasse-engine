# Time, chance, recordings, and scripts that play

State on 2027-01-02: built and tested, in `packages/core` and `packages/world`.

## 1. Time

A game moves in steps of 1/60 second, whatever the screen does. `showGame` gives its clock as `loop`:

| Use | For |
|---|---|
| `loop.pause()`, `resume()`, `stepOnce(count)` | Standing still, and going on step by step. The picture is still drawn |
| `loop.speed = 0.5` | Slower or faster. There are fewer or more steps, and each stays as long as it is |
| `background: true` | Goes on while the page can't be seen. Browsers wake such a page only now and then, so its steps come in bursts |
| `loop.lost`, `onLost` | Time that wasn't played, because the computer was too slow or the page out of sight |

This pause is for tools. A game's own pause, with a menu, is part of the game.

In a script, `this.after(2, call)` and `this.every(0.5, call)` wait in the time of the game. They stop with their node, and while the room changes. Don't use `setTimeout`: it goes on during a pause.

## 2. Chance

`world.random` has `between`, `whole`, `chance`, `pick` and `shuffled`. The same seed gives the same game. `branch("loot")` gives one part of the game its own chance, so that a change elsewhere doesn't alter it. Don't use `Math.random` in a script: a recording can't repeat it.

## 3. Recordings

Every game records itself: `world.recording` is plain data with the seed, what the game remembered at the start, and what reached it in which step. `World.replay` plays it again without pictures, and `showGame` with `replay` shows it. After its last step the player can go on from there.

- **Exact:** keys only change between two steps, also on a page.
- **It notices when the game is another one.** Once a second it notes how the game looks: what is drawn, where the characters are, and where chance is. `differs` is the first of these steps that isn't the same. The project has changed since, or a script uses something from outside, such as `Math.random` or the clock of the computer.
- **It also notes what the game knows,** in the same steps: what it remembers, the values of its scripts, and where everyone is. Only what has changed is written down. So a difference that can't be seen is found too, and it has names: `foe, Bear.health: expected 4, came 6`. Numbers are rounded to three places.
- **It says what it was made from** (`made`): a short number for each scene, script and other part of the project, and the names of the builds, if the game gives them: `showGame(host, { build: { engine: "4850d0d", game: "1.2" } })`. Only these names say that everything is the same, because a script can use code from other files. After a build that shortens names, more scripts may count as changed than someone wrote.
- **Older recordings can still be read.** They have no notes and no build, so only how they look is compared.
- **Not noted:** fields with a `#`, and what is in a `Map`, a `Set` or another object of a script. After about 100,000 values (3 MB) the notes stop, and the rest only has marks. In a room with 300 busy characters they take about 1 ms, once a second.
- **`world.prepare` is for tools and tests:** it sets properties, goes to a room, or makes the game remember something. It is marked as a change in the recording, so nobody takes it for something a player did. What a tool changes without it is missing in the recording.
- A recording belongs to one browser engine. Sine and cosine can differ in the last digit in others. This hasn't been tried.
- Taps are recorded, as places on the screen (`world.taps`, `Play.tap`). Moving the mouse isn't.

### Is it still the same game?

`checkRecording(options, recording)` plays all of it without pictures. In a game on a page, `view.check(recording)` does the same with that game. `describeChecked` puts the answer in sentences.

| `verdict` | Meaning |
|---|---|
| `same` | Nothing is different |
| `not repeatable` | The same build gave another game, so something doesn't come from its steps, keys and seed. This is always a fault |
| `changed` | The build is another one (`changed` lists the parts), and so is the game. A person or a test says whether that is right |
| `different` | Another game, and the recording doesn't say enough about its build to know why |
| `stopped` | The game had an error, or the recording doesn't fit it any more |

`first` is the first moment that differs, with what was expected and what came. `end` is what differs in the room and the memory after the last step: when it is empty, the player still came to the same end. A setting that only a changed script has isn't a difference.

## 4. Scripts that play

```ts
const play = await Play.start({ project, scripts, start: "room", seed: "test" });
const player = () => play.look().player!;
// Around the table, in the room of the playground.
play.hold("up", { what: "above the table", until: () => player().y < -25 });
play.hold("right", { what: "beside the chest", until: () => player().x > 115 });
play.hold("up", 0.1);
play.press("use");
play.wait(0.1);
play.check("the chest is open", play.look().sees.some(({ shows }) => shows.startsWith("chest-open")));
```

- It presses the same keys as a person, without a page, and as fast as the computer can.
- `look()` says what a player could see. `inside()` also says what only the game knows, and is for finding mistakes.
- It waits for something, with a limit in seconds of the game. `wait` with a time is there too.
- When something isn't as expected, the error says the step, the room and the place, and has the recording, so that it can be watched.

Not there yet: `walkTo`, actions with numbers and their moments (`LAYERS.md`, section 3), and running these from the editor.
