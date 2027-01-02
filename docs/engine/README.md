# Lasse Engine: start here

For whoever works on the engine and its editor. The Academy (lessons, studio, website) has its own documents: `../CURRICULUM.md` and `../LESSONS.md`.

## What it is

A 2D engine for games that are **made and played in the browser**. The core is WASM (AssemblyScript), games are written in TypeScript, and there is a visual editor for what has to be judged by eye.

**Priorities, decided by the owner:**
1. Performance and efficiency, with the work done in WASM.
2. Quick and convenient to build with, for people and for AI. AI writes most of a game's code.
3. Not a copy of another engine. Godot and Estella are references.

**Fixed:** 2D only. Browser only. Users write TypeScript, never HTML. The engine has no doors, chests or other ready-made game parts; those are starter scripts. Its core stays small enough to read.

## Documents

| Read | For |
|---|---|
| `DESIGN.md` | How the engine and the editor work, what was measured, and what is built |
| `CHOICES.md` | How to decide between ways to do something, game UI, and where to start for each topic |
| `AI.md` | What AI needs: commands, a game that can be read and played, handing over by scene |
| `LAYERS.md` | **Engine, game, game interface, Autoplay:** how they stay apart, how input is confirmed, and how to tell which one is at fault. Read it before anything that reads or drives a game |
| `NOTEBOOK.md` | The Jupyter-style notebook: what it's for, what it does and doesn't do, and the contract with projects that use it. The engine has no notebooks of its own, except dummy ones for tests |
| `DIALOGUE.md` | What people say and when, as data: conditions, choices, answers, small talk |
| `STORIES.md` | Things that happen one after the other, people who walk by themselves, saving and loading |
| `EVENTS.md` | What happens in a room, as data: what sets it off, its commands, commands inside texts (`@`), and how a game adds its own |
| `REMEMBERING.md` | What the game remembers and for how long, how people and things follow from it, and **who has the keys** |
| `WORKSPACE.md` | One frame for a project: its files, tabs and breadcrumbs, what a project looks like, and how to show one on a page |
| `INTERFACE.md` | Text, bars, buttons, menus and boards as nodes: their properties, who hears a tap, and how tests use them |
| `PLAN.md` | **What comes next, and why.** Ideas from six other engines are in `specs/engines.md` |
| `MCP.md` | **A program plays:** the commands over MCP, how an action ends, the log, and how a game says what can be done in it |
| `PLAYER.md` | Playing a project's scenes from its own files: Run, builds, mistakes, endless loops, who gets the keys, settings and reports of a scene, taps, and which camera counts |
| `LIVE.md` | An open page that follows a folder: an agent saves a file, and the game begins again with it |
| `SAFETY.md` | Running other people's code: the layers that keep it in, what a site has to do, the check before running, what is open, and what sharing games would need |
| `LOOKS.md` | How things look, move over time and sound: turning, see-through, tints, backdrops, tweens, sounds, and pictures that load for each room |
| `TALKING.md` | Conversations: lines, portraits, answers, how the box looks, and why it is HTML |
| `TRIGGERS.md` | Areas and events: the rules, all types of triggers, and what is missing |
| `specs/` | What Godot and Estella do: 3,702 specs with sources. Look things up by number; don't read it from start to end |

Code: `packages/wasm` (core), `packages/world` (nodes, scripts, scenes, rooms), `packages/render` (PixiJS), `packages/core` (keys, events, loop), `packages/audio`, `packages/assets`, `packages/editor`, `packages/workspace` (files and tabs), `packages/player` (running scenes), `packages/notebook`,
and the example at `#room` and `#editor` in `apps/playground`.

## State on 2026-12-31

| Part | State |
|---|---|
| Nodes, scenes from files, collision, areas, animation, drawing order | Built |
| Editor: sheets, animations, objects with shapes, rooms | Built |
| Large rooms, camera that follows, changing rooms, doors as a starter script | Built |
| Areas that notice other areas, capsules, `Walk.locked`, `Emitter.once`, leaves before enters | Built and tested, capsules in the editor included |
| Finding a way (`Character.findWay`) | Built and tested. Slow in very large rooms, see below |
| The clock (`GameLoop`): pause, single steps, slower and faster, going on out of sight, and how much time was lost | Built and tested |
| Timers and chance that belong to the game (`Script.after`, `every`, `world.random`), recordings, and scripts that play a game (`PLAYING.md`) | Built and tested. There is no button for them in the editor yet |
| Turned, see-through, stretched and tinted pictures, backdrops, changes over time (`Script.tween`), sounds and music, pictures loaded for each room (`LOOKS.md`) | Built and tested. The editor shows them, and has no fields for them yet |
| Conversations with portraits and answers (`Script.talk`, `TALKING.md`) | Built and tested. The editor has no fields for their look yet |
| Facts that last for a save, a playthrough or a session, states of people and things, and one owner for the keys (`REMEMBERING.md`) | Built and tested. The editor has no fields for them yet |
| Events from files, made of objects that a game can add to, and commands in the middle of a text (`EVENTS.md`) | Built and tested. The editor keeps them and has no fields for them yet |
| Text, bars and buttons as nodes (`INTERFACE.md`) | Built and tested. The editor doesn't show them yet |
| The frame for a project, with notebooks as tabs (`WORKSPACE.md`) | Built and tested, with code and running scenes as tabs, and up to three splits with their own tabs. The editor isn't in it yet |
| Scenes that run alone from their own files, builds, settings and reports, taps, and stopping endless loops (`PLAYER.md`) | Built and tested, also scenes in notebooks with sliders. A scene's nodes as a tree, with their values, picked and changed while it runs |
| The interface for programs, over MCP (`MCP.md`) | Built and tested, with the room at `?mcp#room` in the playground. Autoplay on top of it explores any game, and plays to win with a plan that is given as data (`AUTOPLAY.md`) |
| Placing the sounds of an animation with sliders, and saving them in the game's files (`LOOKS.md`, section 2) | Built and tested, at `#sounds` in the playground. Not yet inside the editor at `#editor`, which has no sounds |
| An open page and a folder that stay the same, in both directions (`LIVE.md`) | Built and tested, on one computer. Not online yet |
| Menus: lists, arrows, scrolling, menus in menus, the game stands still, pictures as frames (`INTERFACE.md`) | Built and tested, with Escape at `#room` in the playground |
| Everything else | Not built. The owner said yes to the triggers and finding a way (2026-12-31), and decides about the rest |

## Proposed order of work

The owner hasn't approved this order yet.

1. **Finish the triggers** (`TRIGGERS.md`): what was started is done and tested. Next is what is missing.
2. **Fix the known problems** below.
3. **Commands and one file for each scene** (`AI.md`, sections 2 and 7). The editor, AI and tests then use the same ones.
4. **A game that can be read and played by a program** (`LAYERS.md`). Chance from a seed, playing without pictures and recordings are built. Numbered actions, walking and using things over MCP too (`MCP.md`).
5. **The connection over MCP,** then a first Autoplay.
6. **Own scripts in the editor,** then fields for what `LOOKS.md` describes.
7. **Game UI.** For a conversation, HTML was measured and is faster (`TALKING.md`). An inventory still has to be measured (`CHOICES.md`).
8. **Drawing from the core in batches, in a worker,** in place of PixiJS on the page. It was much faster in a test (`DESIGN.md`, section 1).

## Known problems

- **A list as a script's setting is shared** by all copies of a scene: `attach` in `packages/world/src/build.ts` hands over the same array (SCENE-014).
- **Only what changed is drawn.** A picture that is the same as the one before is left on the screen. Without a graphics card (`drawsWithoutCard` in `render`), a game is drawn with one point for each unit and without smooth edges: a small scene took about 70 ms for each picture before, and 17 ms now. `E2E_SOFTWARE=1` runs the browser checks that way, as on GitHub. To read the picture, use `view.picture()`: the canvas is empty between two drawings.
- **Mouse buttons are keys too:** `keys: { ...defaultKeys, run: ["MouseRight", "ShiftLeft"] }` in `showGame`, and they count when they go down on the game's picture. **One click is one thing:** over a button, an open menu or a square that can be chosen, the left button is a tap and never a key. Anywhere else it is the key, if the game uses `MouseLeft`, and then no tap. A game that uses `MouseRight` keeps the browser's right-click menu closed there; `browserMenu: true` or `false` decides it for any game. `Walk.run` says how many times faster someone runs while `run` is held (1: not at all).
- **Gamepads, and keys that a player chooses:** see "Keys, gamepads and choosing them" in `INTERFACE.md`.
- **Keys are heard on the whole window,** so W, A, S and D can't be typed in a field next to a running game (INPUT-066).
- **An error in one script or listener stops the rest of the update** (SIG-030).
- `stopMusic` without a fade may click. Music that is given as samples or bytes is decoded as a whole (about 69 MB for 3 minutes). Music with a `url` is played while it downloads.
- **Music from a `url` may have a short gap** where it starts again. Not measured.
- **Finding a way takes long in very large rooms.** Measured on 2026-12-31 in Node on the owner's computer, feet with a radius of 7.5: 0.3 ms in a room of 500 by 500, 25 ms across one of 2000 by 2000 with 150 solids, and 78 ms there when nothing leads to the goal.
  With 3600 by 3600 and 500 solids it is 63 and 232 ms. Good enough for one character now and then, not for many enemies. Ideas: keep the grid until a solid changes, and spread the work over updates (NAV-116).
- Fast movers can pass through a thin area without being noticed. Godot has the same limit.
- Two tabs with the same project: the last one to change something wins.

## Working next to the Academy

There is one engine, and the lessons run on it. The owner divided the work on 2026-12-31:

| The engine's side | The curriculum's side |
|---|---|
| All packages of the engine, the editor, and the studio with its lesson notebook, `docs/engine/`, the playground | `lessons`, `docs/CURRICULUM.md`, `docs/LESSONS.md`, `docs/TOPICS.md` |

- When a lesson needs something new from the engine or the studio, the curriculum's side asks for it. Small changes in `packages/studio/src/lessons` it may make itself, and says so.
- A change here must keep the lessons working: their tests and browser checks have to pass.
- Tic-tac-toe and the studio use `core`, `render`, `audio` and `assets`. A change there must keep their tests and browser checks passing.
- The website pins one commit of this repo, so nothing goes live by itself.
- A site needs `'wasm-unsafe-eval'` (scripts) and `data:` (pictures) in its security policy before it can show a core game or the editor.
- Work in your own worktree, so that half-finished work of one side never ends up in a commit of the other.

## Rules

- Commit, push and publish only after a clear yes from the owner.
- This repo is public. No personal names, and nothing about private games or sites. A pre-push hook checks for some of it.
- Ideas from other engines, never their code or text.
- Measure before saying that something is faster, and compare the results too, so that a fast but wrong version fails.
- Keep commands under a minute or two: split tests and run the parts side by side. `scripts/e2e.mjs` takes the parts you need as arguments. It uses port 4173, or the one in `E2E_PORT`, so that two working copies can run it at the same time.
- `npm run build:core` after a change in `packages/wasm/core/`, and `npm run build` before browser checks. They test what was built last.
- A game in its own folder that uses this one through Vite may keep an old copy after an update, with errors such as `effectSets[set] undefined`. Delete its `node_modules/.vite` and start Vite again.
