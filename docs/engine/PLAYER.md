# Playing a project's scenes on a page

State on 2026-12-31: two steps are built and tested, in `packages/player`, `packages/workspace` and `packages/notebook`. Code and a running scene stand side by side, and Run shows the scene with the code as it is now. Programs in a notebook can show scenes too. The example is `#play` in the playground. **The form of the files is a draft.**

## 1. The files

There are only scenes. Any of them can be run alone, and any of them can be a part of another one.

| File | What it is |
|---|---|
| `fight.scene`, `animals/bear.scene` | One scene each, as JSON: a node with everything in it. Its name is its path without the ending, seen from the folder of the game: `"scene": "animals/bear"` |
| `rules.ts`, `fight.ts` | Code. Every exported class that extends `Script` can be used in scenes by its name, and so can the project's own commands, triggers and conditions. `Walk` is always there. Files can import each other, `@lasse-engine/world` and `@lasse-engine/core` |
| `game.json` | Everything else, and all of it can be left out: `start` (the scene that Run begins with), `screen`, `images`, `recordings` (the sounds themselves), `keys`, and what a project has: `sheets`, `animations`, `sounds`, `facts`, `people`, `dialogues`, `events` |

A folder with a `game.json` is a game of its own, so one project can have several. Without any, the whole project is one.

## 2. What goes in, and what comes out

- **In:** the settings of the scripts on the scene's first node. Their values in the code or in the file are the ones for trying it out. `World.open({ start: "fight", settings: { enemy: "wolf" } })` gives others, and a name that isn't there is a mistake that lists the ones that are. If two scripts have the same one, it is `Fight.health`. `world.prepare({ do: "settings", values })` changes them while it runs. Fields with numbers, texts, yes or no, and arrays of such data count as settings. An array that holds nodes or functions doesn't.
- **Out:** `this.report("finished", { winner: "fox" })` in a script. Whoever shows the scene hears it with `world.on("report", …)`, and the scene's tab lists it.

## 3. Run

1. **Build.** All files of the game are compiled and read. A mistake ends it there, and nothing else changes. A build has a number, which only counts up when something has changed.
2. **Start.** The new scene starts in a closed frame of its own, out of sight. When it is there, it takes the place of the old one. If it can't start, the old one goes on.
3. **Play.** After a mistake in a step or while drawing, the scene stands still, and the message names the file and the line.

Code is never exchanged in a running scene, and nothing happens while someone types. The tab says which files have changed since the run.

**Endless loops:** every loop counts its rounds (`studio/src/debug/guard.ts`). When code goes on for 2 seconds without a pause, the loop is stopped and named. It can't stop a single slow call of the language itself, or functions that call each other for a long time.

### Keep my place

With this button on (beside Pause), Run doesn't go back to the beginning. The game so far is played again with the new files, very quickly and without pictures or sound, and goes on from there. It is off at first.

- After a mistake, the corrected code goes on right where it happened.
- It is the same keys at the same moments. When people walk faster with the new code, they end up somewhere else. If that is another room, the output says so.
- When the way doesn't work with the new code, or takes more than 8 seconds, the scene begins anew and the output says why.
- On a page of your own: `showGame(host, { …, replay: recording, ahead: true })`. `world.recording` has the game so far.

## 4. Who gets the keys

- Each scene has its own frame, so the browser gives the keys to one of them at a time. A click in the scene, Run, and a click on its tab give them to it, and a yellow edge shows it. Escape gives them back.
- Only the scene with the keys is heard. The others go on, also behind another tab of the project. When the browser's own tab can't be seen, all of them stand still.
- **Taps** come through `world.taps`, as a place in the room: `this.world.taps.on("tap", ({ x, y }) => …)`. They wait for the next step like keys, and a recording has them. During a conversation or a story, and while the room changes, they don't arrive.

## 5. Cameras

The camera in the fewest scenes inside each other moves the picture, so a room's own camera comes before one in a scene that is placed in it. Folders don't count. **Without a camera, the point 0, 0 is in the middle of the screen.** Until 2026-12-31, it was at the top left. `world.view` says what is in the middle, and how much larger it is.

## 6. Showing it on a page

```ts
const files = await Files.start({ paths, given: givenIn(project), load: (path) => …, store: await browserKeep("files/my-project") });
const bench = new Bench(files);
mountWorkspace(parent, { project, files, load: ({ path }) => files.open(path), kinds: [notebooks({ store, bench }), ...code(bench), scenes(bench)] });
```

`Files` has every file as it is now, so the tabs, the runs and the tests in notebooks use the same text. Only what someone changed is kept. With `files`, people can also make, rename, move and delete files (`WORKSPACE.md`, section 3). `Player` is the place for one running scene, for pages that need no tabs.

The page's content security policy has to allow `blob:` and `'wasm-unsafe-eval'` for scripts, and should have `frame-src 'self'`. The frame has no access to the page, its cookies or its login, and a scene that stops answering is closed: [SAFETY.md](SAFETY.md).

## 7. Scenes in a notebook

```ts
scene("animals/bear", { health: slider(20, 1, 40), armor: 2 }, { name: "A strong bear" });
```

| Word | What it gives |
|---|---|
| `scene(name, settings, { name })` | Shows the scene below the program. The name is seen from the notebook's folder, or else from the project |
| `slider(value, low, high, step)` | A number with a slider and a field |
| `toggle(true)` | Yes or no |
| `choice("club", "claws")` | One of several. The first one is chosen |
| `color("#ffcc00")` | A colour |

- **Moving a control changes the running scene at once,** without starting it again, and writes the new value into the code. The code stays as it is when the value isn't written right there, or when one line makes several scenes, as in a loop.
- Several scenes of one program stand next to each other. One of them has the keys.
- A scene that can't be seen on the screen stands still.
- **At most 6 scenes in one program.** A browser has about 16 drawing surfaces for all its pages. When more than 10 scenes are open, those that nobody sees are closed, the one seen longest ago first, and Run starts them again.
- A program of one's own can use these words as names for other things.
- A page without `bench` has no scenes in its notebooks.

## 8. Measured

On the owner's computer, with the example: from Run to the running scene 0.11 to 0.15 s, and 0.36 s the first time, when the engine itself is loaded. In a notebook, 3 scenes were there after 0.3 s and 6 after 0.6 s, and the page kept about 58 pictures a second with 6 of them.

## 9. Looking at the nodes

The Nodes button beside a running scene shows its nodes as a tree, in a tab and in a notebook alike.

- Choose one in the tree, or pick it in the picture. Its outline is drawn over the game.
- Its values can be changed while it runs, also while it is paused. They go through `World.prepare`, so a recording has them too. Nothing is written to the files: the next Run starts from them.
- The frame with the game sends its nodes only while someone looks (`packages/player/src/inspector.ts`).

## 10. Not yet

- Types aren't checked in code tabs, and following a name stays in its file.
- The number of a build begins at 1 again after the page is loaded again.
- "From here", "from a marked moment" and "same moves again"; choosing a scene that Run always starts; a window of its own; slower and faster.
- Tests in a notebook can't try a file that uses the engine itself, such as a `Script`. Files that only use its types are fine.
