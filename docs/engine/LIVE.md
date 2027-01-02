# Live: an open page that follows a folder

For trying a game while someone else, often an agent, works on it. Whoever saves a file in the folder changes the open page at once, and what is changed in the page is saved in the folder.

```
npm run build          # once, and after a change to the engine itself
npm run live -- <folder of the game>
```

Then open the address that it shows, `http://localhost:8172/#live`. `LASSE_LIVE_PORT` chooses another port.

An agent needs nothing special: it edits files as always. Measured on the owner's computer on 2027-01-01 with the small example game: about 0.2 seconds from saving a script until the scene runs again with it.

## Begin anywhere

`#live/board/jump.scene?most=3` opens the folder, and begins that scene with these settings. They are the settings of the scripts on the scene's own node, as in `PLAYER.md`. Each Run and each change from the folder begins there again. A value is read as JSON when it can be (`3`, `true`, `["a"]`), and is a text otherwise.

So a scene that should be easy to test has its starting point as settings: where the player stands, what has happened, what they carry. A whole saved game can't be given yet.

## What happens when

| | |
|---|---|
| A file changes in the folder | The page has it at once. Scenes that run begin again, from their beginning and with the same settings. The keys stay with whoever had them |
| **Keep my place** is on | They go on from the same moment with the new version (`PLAYER.md`) |
| The new version has a mistake | The mistake is shown, and the scene before it goes on |
| A scene is paused | It stays as it is, and says which files have changed |
| Someone types in the page | It is saved in the folder after 0.4 seconds without typing. A scene that runs doesn't change until Run |
| Files are made, moved or deleted, on either side | The same happens on the other side |
| Both sides changed the same file at once | The page asks which one to keep. Nothing is written until then |
| The program isn't running | The page says so, keeps what was typed, and sends it when the program is back. Closing the page before that asks first |

**Undoing.** Before a change, the old version is copied to `.lasse-history` in the folder, with the time in its name. Git leaves that folder out by itself. While someone types there is one copy a minute, and the newest 1,000 stay.

**Which files.** `.ts`, `.scene`, `.json` and `.jnote`, up to 1 MB each and 2,000 in all. Everything else is left alone, also `node_modules` and whatever begins with a dot. Pictures and sounds have to be inside the files for now, as everywhere in the player.

## Who can reach it

Only its own page, on this computer. Other websites, other local pages and the closed frames that games run in are refused. It never follows a link out of the folder. A phone can't open it yet, and putting it online needs accounts, which it doesn't have: everyone who reaches it can change the files.

## Parts

- `scripts/live.mjs`: watches the folder, serves the page, and writes files. `GET /live` sends everything and then each change; `POST /live` changes one file, and is refused when the page knew an older version.
- `Live` in `packages/workspace/src/live.ts`: keeps the page's `Files` the same. What it needs from the other side is `Line`, so the same page can follow something online later.
- `Files.receive`: takes over changes from outside. `bench.emit("again")` lets scenes begin again.
- `apps/playground/live.ts`: the page.
