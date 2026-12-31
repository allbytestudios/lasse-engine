# Lasse Engine

A TypeScript-first **2D** game engine that is **built in the browser and played in the browser**.

- **Runtime:** rooms built from nodes and small scripts, collision, finding a way, animation, cameras, sound, conversations, input. Drawn with PixiJS.
- **Editor:** sprite sheets, animations, objects with their collision shapes, and rooms, all in the browser.
- **Games that a program can play:** the same steps, keys and seed always give the same game, so it can be recorded, repeated and tested without looking at pictures.
- **Studio:** an in-browser code editor (CodeMirror 6, with an optional Vim mode, a settings file and `.vimrc`
  support) that compiles TypeScript in the browser and runs it in a sandbox.
- **Games:** ready-made games you build by writing their functions one at a time. Hidden unit tests check each
  function, and once they all pass, the game plays using your code. Tic-tac-toe is the first.
- **Notebooks:** text, programs, results and tests in one file, in the style of Jupyter.
- **Performance:** the core (nodes, collision, areas, animation, drawing order) is WebAssembly, and games are written in TypeScript.

> Status: early, and everything can still change. [docs/engine/README.md](docs/engine/README.md) says what is built, what isn't, and which problems are known.

Until the end of 2026 it was called Jacquard Engine. The packages below still have that name and will be renamed together. None of them is on npm yet.

## Packages

| Package | What it is |
|---|---|
| `@jacquard-engine/core` | Game loop, scenes, game objects, events, timers, input, saving |
| `@jacquard-engine/render` | 2D drawing through PixiJS, behind Lasse's own interface |
| `@jacquard-engine/audio` | Sound effects and music |
| `@jacquard-engine/assets` | Loads graphics, sounds and music by name (stock defaults; uploads later) |
| `@jacquard-engine/wasm` | The core in WebAssembly: node tree, collision, animation, drawing order |
| `@jacquard-engine/world` | Nodes, scripts and scenes from JSON files, on top of the core |
| `@jacquard-engine/editor` | The visual editor: sprite sheets, animations, collision shapes and rooms |
| `@jacquard-engine/studio` | The in-browser editor, compiler and sandboxed test runner |
| `@jacquard-engine/notebook` | Notebooks: files, running, tests, and showing them on a page |
| `@jacquard-engine/workspace` | The frame around a project: files, tabs and breadcrumbs |
| `@jacquard-engine/lessons` | Coding lessons, as plain data |
| `@jacquard-engine/games` | Ready-made games split into functions to write, with hidden tests |

## Development

```sh
npm install
npm run dev      # playground app
npm test         # unit tests
```

## License

[MIT](LICENSE), except the lesson texts, which are [CC BY-SA 4.0](packages/lessons/src/texts/LICENSE.md)
