# Lasse Engine: notes for Claude

Read this first. It records the decisions made while designing the project (2026-12-28, in a planning session
held in the owner's private repo for another site). Update it when decisions change.

## What this is

**Lasse Engine**: an open-source (MIT), TypeScript-first **2D** game engine that is **built in the browser and
played in the browser**. It was called Jacquard Engine until
2026-12-31, when the owner chose the new name because another engine already had the old one. Plain names for everything inside it.

It is an engine, not only a framework: runtime (loop, rendering, input, audio, scenes, assets) **plus** tooling
(in-browser studio/editor, asset management, game templates).

Long-term: a full web game framework/engine (think RPG Maker's templates + swappable assets, MakeCode Arcade's
learn-by-coding, Phaser's openness), all running in a browser tab. The educational studio is one aspect of it.

## Decisions (with the owner)

| Topic | Decision |
|---|---|
| Dimensions | **2D only**, no 3D. |
| Rendering | **PixiJS** (v8) behind Lasse's own `render` package/interface, so it can be swapped later. |
| Language for builders | **TypeScript**. Compiled to JS in the browser on every Run (fast transpile; currently `sucrase` is installed, esbuild-wasm is the alternative). Real type checking (TypeScript compiler in a worker) for errors/autocomplete is planned. |
| WASM | **Performance first** (2026-12-30): the engine's core is WASM, written in AssemblyScript (`packages/wasm/core/`), and users write **TypeScript only** to start with. Faster scripts for users come later, if a game needs them. Design and measurements: `docs/engine/DESIGN.md`. |
| Choosing how | **Performance and efficiency in WASM first, quick and convenient building second** (the owner, 2026-12-30). Godot and Estella are references, not models to copy: `docs/engine/specs/` lists what they do, `docs/engine/CHOICES.md` has the rules. Game UI is built from nodes; nobody writes HTML to make a game. |
| AI | **The engine works with AI throughout** (the owner, 2026-12-30): AI writes most of a game's code, over MCP and with a game it can read and play. People get visual tools for what needs an eye: collision shapes, event positions, art scale, placing things. No visual menu builder. Requirements: `docs/engine/AI.md`. The Academy's lessons stay without AI answers. |
| Layers | **A delivered game can be seen, played and tested by a program, without looking at pictures** (the owner, 2026-12-31). Engine, game, game interface (MCP) and Autoplay are separate layers, and it must be clear which one is at fault. Read `docs/engine/LAYERS.md` first. |
| Building | **Everything builds in the browser.** Only the engine core / WASM modules are prebuilt. |
| Editor | **CodeMirror 6** + **`@replit/codemirror-vim`**. VS Code-like feel (autocomplete, diagnostics, command palette, multi-cursor, VS Code-ish theme). Vim **toggleable at runtime**. Settings: **both** a settings file (theme, font size, tab size, vim on/off, keymaps; like VS Code `settings.json`) **and** a `.vimrc` section (map/noremap/nnoremap/inoremap/vnoremap, `let mapleader`, some `set`), applied via `Vim.map`/`Vim.noremap`. Monaco was rejected: ~5 MB, poor on mobile. |
| Studio UI | **Web Awesome** (MIT web components, successor to Shoelace; no framework, so host pages can use it too) with **Lucide** icons, dark theme. Import only the theme and the components used, and nothing that loads from a CDN (e2e fails on outside requests). Build shared pieces in `packages/studio/src/ui.ts`. |
| Debugger | **Record and replay**, because a page can't block a function halfway. Debug mode instruments the code (`debug/instrument.ts`); each event is recorded (`debug/recorder.ts`), and at a breakpoint or uncaught error the game freezes while the studio steps through the recording, also backward. Variables can't be changed while paused. |
| Learning model (v1) | The game's structure is already written with proper OO/abstraction. The learner writes **functions one at a time** ("fill in the function body"; the signature is fixed/read-only). Each function has **unit tests**, shown in the Tests tab when someone opens it (the owner's choice; they were hidden at first). Progress = functions passing their tests (e.g. "60% built"). **When all functions pass, the game is playable using the learner's functions.** More flexibility (editing classes/structure) later. |
| Curriculum | Draft in `docs/CURRICULUM.md`; read it before planning lessons. For anyone, plain JavaScript/TypeScript, no gamifying, no AI, everything optional and nothing locked (2026-12-31), no extra accounts. Each topic: explain, examples, use it, final test mixed with earlier topics. **The owner approves every topic** before it is written; its status is in section 3.0. **Key reference for topics:** MIT 6.102 Software Construction (CC BY-SA 4.0: adapted text must stay in its own folder under that licence, apart from the MIT code; OpenCourseWare is non-commercial, so link only). |
| First game | **Tic-tac-toe.** Expand to more games later. |
| Multiplayer | Depends on the game; decide per game (turn-based fits easily, real-time needs a live connection). |
| Assets | A general **asset manager** is planned (default assets make every game playable; users can upload replacements for graphics, sound effects and background music). **Postponed**: v1 uses stock/procedural assets only, but everything loads through the `assets` package by name so replacements can slot in later. |
| Website | **Its own standalone site**, jacquardacademy.com (decided 2026-12-29, live since that day), in its own repo, which pins one commit of this one. App builds and hosts it, Ward reviews, and this repo owns the content (`docs/LESSONS.md`). **No server accounts**: progress stays in the browser (IndexedDB). Names are optional and only separate people who share a device. |
| License | **MIT.** |
| Repo | `allbytestudios/lasse-engine` (public, since 2026-12-31). The old one, `allbytestudios/jacquard-engine`, stays as it is for as long as the website pins a commit of it. **Still under the old name:** the npm names `@jacquard-engine/*`, and what browsers save (the database `jacquard`, `.jacquard.json`). The packages are renamed in one step together with the website. What is saved keeps its name, or people lose their progress. |

## Packages (planned layout, npm workspaces, source-first `src/index.ts`)

| Package | What it is |
|---|---|
| `core` | Game loop (fixed time step), scenes, game objects, events, timers, input (pointer, touch, keyboard, gamepad), saving |
| `render` | 2D drawing through PixiJS behind Lasse's interface |
| `audio` | Sound effects and music (Web Audio): volume, fades, loops, mute |
| `assets` | Loads graphics/sounds/music by name; stock defaults now, uploads later |
| `wasm` | The core: the node tree, collision, areas, animation, drawing order. `npm run build:core` compiles `core/`; `core/layout.ts` describes its memory for both sides |
| `world` | Nodes, scripts, and scenes from JSON files, on top of the core |
| `editor` | The visual editor. Sprite sheets, animations, objects with their shapes, and rooms (`docs/engine/DESIGN.md`, sections 3 and 5) |
| `notebook` | Notebooks: files, running, tests, and showing them on a page (`docs/engine/NOTEBOOK.md`) |
| `workspace` | One frame for a project: files, tabs, breadcrumbs (`docs/engine/WORKSPACE.md`). The scene editor isn't in it yet |
| `lessons` | The course: topics, lesson texts and tasks, as plain data |
| `studio` | In-browser editor + compile + test runner + "Play" |
| `games` | Ready-made games split into learner functions with hidden tests; tic-tac-toe first |
| `apps/playground` | Local dev app: games list + studio |

## Security model for running learner code (important)

The studio may be embedded in other sites (Code Lab, on a private site, ships a copy, behind its login).
Learner code must never be able to read that site's cookies/login or call its API.

- Run learner code in a **sandboxed iframe without `allow-same-origin`** (`sandbox="allow-scripts"`, opaque origin),
  e.g. via `srcdoc` with the runner bundle inlined (an opaque-origin frame can't load same-site scripts with the
  host's credentials, so inline or postMessage everything it needs).
- Run **tests in a Web Worker** created inside that frame from a Blob, with a **timeout** (terminate on infinite loops).
- Communicate only via `postMessage`. The host page (editor) is trusted code; the frame is not.
- "Hidden" tests ship to the browser, so a determined user can read them. Fine for now; truly secret tests would
  need server-side checking.

## Integration with a private site (not in this repo)

**Changed 2026-12-29:** the course gets its own site instead (see Website above). Code Lab still ships a copy of the studio;
what happens to it is not decided. The rest of this section is the earlier plan.

Code Lab (on a private site) is a site built **on** Lasse Engine: it hosts the studio
and games and adds per-person logins, saving each person's code (server-side), and progress chips per game per
person (e.g. "60% · Player 1"). Keep the studio's storage behind an interface (e.g. `ProjectStore` with a localStorage
default) so the host can plug in its own API. **No personal names, and nothing that identifies the private site, belong in this public repo**
(files, commit messages or authors). A local pre-push hook checks for them.

## Status

- 2026-12-28: repo created with skeleton + dependencies only. Next: first milestone = core, render (PixiJS), studio
  (CodeMirror + vim toggle + settings/vimrc, in-browser TS compile, sandboxed test runner), tic-tac-toe with ~6
  learner functions (e.g. `isCellEmpty`, `nextPlayer`, `placeMark`, `isBoardFull`, `getWinner`, `isGameOver`)
  and hidden tests, playable once all pass, stock assets.
- 2026-12-28: finished tic-tac-toe built (two players, one screen). The owner approved 12 learner functions, now in
  `packages/games/src/tictactoe/functions/`; `functionIds` there gives the teaching order, each using only earlier
  ones. `engine/scene.ts` wires them to the engine and takes them as a parameter. Each function is to be tested
  alongside the finished versions of the others. A computer opponent (`chooseMove`) is a later bonus.
- Stock art is SVG text and stock sounds/music are synthesized in code, so the sandbox needs no downloads.
- 2026-12-28: studio built: games list, file tree (engine files read-only), tabs, editor beside the game with Code /
  Split / Game views, Run, Debug (breakpoints, variables, call stack, stepping), console, Reset. Changes are kept in
  localStorage per game and `draftKey`. It shows the finished functions for now (the owner's chosen starting point).
  Code runs in sandboxed frames; `npm run build:sandbox` bundles their scripts to
  `packages/studio/src/generated/` (other scripts run it first). Not yet: `ProjectStore`,
  type checking, Vim, settings.
- 2026-12-28: guide and checks built. `packages/games/src/tictactoe/guide.ts` holds the explanations, steps, hints and
  checks for every file and function; every new game needs one (`packages/games/src/guide.ts` is its shape). Signatures,
  "uses" links and the map are read from the code (`studio/src/outline.ts`). The map is our own SVG: Mermaid would
  be a very large download and can't show progress. Reset offers blank functions or the finished code; **finished is still
  the default** until the owner says otherwise. Checks run per function in a worker inside a sandboxed frame, with the
  other functions replaced by the finished ones. The studio shows how many pass and the first failure. The game is
  locked while any function is still blank; written but wrong functions do run, so they can be debugged. Signatures are
  not locked in the editor yet.
- For host sites, `npm run build:studio` writes `dist/studio/` (studio.js, studio.css, version.json). Commit first, so
  the version is exact. The owner prefers working straight on `main`, without pull requests.
- 2026-12-28: the guide also explains how the code is organised: types / functions / engine, a map of the files (from
  their imports), a diagram of a click, language rules vs habits vs our choices, and every named part of the engine files.
  A test fails when the guide names a part that no longer exists, so update `guide.ts` along with engine files.
- 2026-12-28: "Explain this" built: right-click a word in the code (or F1, or the Explain button) for a short card from the
  guide's own texts (`studio/src/guide/explain.ts` finds the text, `card.ts` shows it); "Tell me more" opens the guide there.
  The guide is **closed by default** and opens and closes with its button or Shift+F1; the choice is remembered per person
  and game. With blank functions it opens by itself. Hints stay out of the card. Agreed next steps: a syntax glossary shared by all
  games, then a call diagram and object tree, then "show me it running" using the debugger's recording. No AI answers for now.
- 2026-12-28: checking while typing built (`studio/src/checks/checker.ts`). After a pause in typing, the studio looks for syntax
  errors (red underline; no types yet) and tests the functions in the edited files. It is **quiet**, as the owner chose:
  passing turns a function green, not passing shows nothing. Only a Check button (one function, or "Check all") says what is
  wrong. Opening, Run and Debug test quietly too. The bottom corner (`status.ts`) shows when it is still checking or testing.
  Agreed for later: "Try it yourself", calling one function with your own values.
- 2026-12-28: Tests tab built (`studio/src/tests/`), next to the Guide on the right; opened from the corner or a function's page.
  A table per function: given, should return, what it tests. A line unfolds to its data, then to the test as code
  (`tests/code.ts` writes it from the check and must match `checks/run.ts`). Give special cases a `why` in `guide.ts`.
- 2026-12-29: first lesson built (D2, lists). `packages/lessons` holds content only, as plain data; its `src/texts/` folder is
  CC BY-SA 4.0. `studio/src/lessons/` runs programs, checks them and keeps progress. Ward builds the
  pages for the website (App since then): `docs/LESSONS.md` is the agreement between the two sides, so keep it true. `#lesson/D2` in the playground
  shows a lesson without the website around it. Checks change a program's starting values, so a fixed answer fails.
- 2026-12-29: lessons are shown as a notebook, like Jupyter (`mountNotebook`, `lessons/notebook.ts` and `cells.ts`): breadcrumbs, the
  group's topics as files, a tab for each open lesson, a toolbar, headings that fold. Syntax in predictions is not judged, only
  corrected. `explain.ts` and the glossary in `lessons/src/texts/` explain every word and sign; a test fails when one is missing.
- 2026-12-29: following names built for lessons and games (`studio/src/names.ts` reads the code, `name-tools.ts` is the editor part):
  Ctrl+click, F12, Shift+F12, and suggestions after a dot. It knows variables, functions and types, not properties. TypeScript 7
  can't run in a browser, so type checking uses an older one (below). The loop is given in the first problem of a final test.
- 2026-12-29: the course is divided into four books, each with chapters and a milestone as its last one (`lessons/src/course.ts`).
  First steps is the first book, with six lessons (E1, E2, Q1 to Q4). Programs in Explain share variables
  (`studio/src/lessons/share.ts`): nothing stays in memory, a run brings along the programs above that it needs. Books, chapters and lessons are numbered like versions (1.0, 1.1, 1.1.3).
  The first milestone is built: Rock, paper, scissors (`lessons/play.ts` has the game, `Project` in `lesson.ts` is its shape). Each step starts from the learner's
  own program, checks fix every choice, and when playing, `playerChooses()` waits for a button. Book 2.0 has its five lessons and its game, Guess the word. What differs per game (its functions, its table) is in `studio/src/lessons/tables.ts`; `play.ts` runs any of them.
  All texts follow the writing style in CURRICULUM.md, section 1. The milestones and their places are in CURRICULUM.md, section 3.0.
- 2026-12-29: the owner checks new lessons on the live site before they are released. `packages/lessons/src/drafts.ts` lists what is unreleased; it only
  shows with `?preview=on`. New lessons and milestones start in that list, and only the owner decides what leaves it. F1 (inputs and results) and F4 (scope)
  are written and wait there, with Guess the word. F5 and F6 still need a way to check the learner's own tests.
- 2026-12-30: type checking built for lessons (`studio/src/types/`), and T1 written, also a draft. It is TypeScript 5.9 (`typescript-js` in package.json), the last
  one written in JavaScript, next to TypeScript 7 for this repo's own types. A lesson asks for it with `typed: true`; it is a download of about 1 MB, so
  nothing else may load it. `types` in a task has lines that must be allowed and refused (`docs/LESSONS.md`, Type errors). T2 to T6, F2 and F3 can be written now.
- 2026-12-30: the owner's new direction, only in the preview until released: one book, **Software Development Fundamentals** (101; called Programming 101 until 2026-12-31), with the books as its six chapters (`programming101` in
  `lessons/src/course.ts`; `showDrafts` swaps it into `course`, with the new titles and step names), and steps called Spec, Test cases, Development, Verify. Decisions: CURRICULUM.md, 3.0.
  A red line always means that the program doesn't run (`lessons/read.ts`, also for type errors and a single `&`); never add warnings. `news.shown` tells if the new version is on.
  Still to write: the spec boxes, "array" for "list" in the texts, primitive types, "null, undefined and NaN", specs for milestones, checking the learner's own test cases.
- 2026-12-30: chapter 3 written, as drafts: T3, T4, T6, F2, F5 and the milestone Guess the number. T6, F2 and F5 are adapted from MIT 6.102, with their
  sources in `lessons/src/texts/LICENSE.md`. **Checking learners' own test cases:** they end in a boolean `allPass`, and `versions` in a check
  (`lesson.ts`) puts in a function with a mistake, which must make it false. A milestone can be `typed`. `lessons/src/arrays.ts` changes "list" to
  "array" in the preview; when that is released, change the texts themselves and delete it.
- 2026-12-30: the engine and its editor have their own documents, with their state and next steps: **`docs/engine/README.md`, read it before engine work**. A separate agent works on them; other sessions work on the Academy. That page says who owns which package.
  **Doors aren't part of the engine** (the owner's decision). The editor isn't in the bundle for host sites (`build:studio`) yet.
- Shortcuts: write them as on Windows (`Ctrl+Z`, `F1`). `studio/src/keys.ts` shows them as they are on a Mac, in all texts (`rich`) and button hints.
- **Port 8140 is reserved for the local private-site preview** (8060 and its neighbours belong to other projects):
  `npm run preview:host -- <site folder>` serves the site, with its own `/lab/` page and the copy of the
  studio it ships, and this repo's playground at `/playground/`. This computer only. `/api` is refused, so it never touches live data.
- Edge is installed on the owner's PC (`playwright-core` with `channel: 'msedge'` works for browser tests without
  downloading browsers).
