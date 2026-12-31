# How we choose

**Decided by the owner (2026-12-30):** Lasse is its own engine and doesn't copy Godot or Estella. They are references: we know what they do, and then choose.

1. **Highest priority: performance and efficiency, with the work done in WASM.**
2. **Second: quick and convenient to build with,** in TypeScript and in the editor. Nobody has to write HTML to make a game.

AI writes most of a game's code, so "quick to build with" counts for an AI too: `docs/engine/AI.md`.

## The rules that follow from it

Ask these in order. The first one that gives an answer decides.

1. **Is it correct?** This is a limit, not a priority: the same result at every frame rate, one leave for every enter, nothing lost without a message. A fast way that breaks this is out.
2. **Which is faster and smaller?** Work done for many things or in every frame belongs in the WASM core, with few calls between TypeScript and WASM. Also count memory and the download.
   Where the difference matters, measure both in a small test. Neither engine's word counts as proof.
3. **Which is quicker and easier to build with?** Less to write, errors that say where and why, and visible in the editor.
4. **Is it a ready-made part?** Then it is a starter script or an optional part that is only downloaded when a game uses it, not the core.
5. **Still equal?** The one that people already know.

## Game UI

**Decided:** it is built from nodes, like everything else, in the editor or in TypeScript. No HTML to write.

**What draws it** is hidden behind those nodes, so it can change without changing a game. Proposal, to be measured first:

- What moves or changes in every frame, or belongs to the world (name tags, damage numbers, bars over characters): the WASM core, in the same drawing as the game.
- Screens that mostly stand still (menus, dialogue, inventory): the engine makes HTML by itself. The browser only works when something changes, and no text layout has to be downloaded.
- **Measured for a dialogue box on 2026-12-31:** HTML takes about half the script time of text drawn by PixiJS, so that is what it uses (`TALKING.md`, section 4). The inventory is still open.
- The test: one dialogue box and one full inventory, drawn both ways. Compare the time per frame, the time to open, the download, and the look of pixel art. If the core wins or HTML looks wrong, the core draws everything.

## Where to start, by topic

Numbers such as `TIME-004` refer to the specs in `specs/`.

A proposal. "Start from" means: whose behaviour to look at first. The rules above still decide, so a faster way replaces it.

| Topic | Start from | Why, and the exceptions |
|---|---|---|
| Nodes, scenes, life of a node | Godot | We already have a tree of nodes, with its data in the core. Keep our own strictness: a mistake in a file is an error with its place, while both others load what they can (SCENE-011). |
| Signals | Godot | One exception from Estella: an error in one listener doesn't stop the others (SIG-030). |
| Game loop and time | Both | The same 8 steps at most (TIME-004). From Estella: slow motion runs fewer steps of the same size, so a game behaves the same (TIME-036), and a hidden tab pauses the game and tells it (TIME-038). |
| **Areas and triggers** | Godot, with our own timing | From Godot: one enter and one leave per visitor, one-directional layers, noticing walls and tiles, signals per shape if needed. Our own: noticed in the same update, leaves before enters. Not Estella's: it can drop a leave (AREA-155) and repeat an enter (AREA-154). |
| Collision and layers | Godot | One side is enough (LAYER-002). |
| Moving characters | Godot's building block | Give speed, get back what was touched (CHAR-001). Estella's complete controllers become starter scripts (CHAR-049). |
| Rays and shape queries | Godot | The nearest hit (QUERY-001). A list of all hits, as in Estella (QUERY-024), as a second function. |
| Finding a way | Estella | Grid without cutting corners (NAV-104), the size of the body per question (NAV-107), and a reason when there is no way (NAV-119). |
| Sorting front to back | Godot | One list through nested nodes (SORT-016), and an origin per tile (TILE-060). Estella's named layers (SORT-028) as names for Godot's numbers. |
| Tile maps | Godot | A character can walk behind one row of tiles and in front of the next. In Estella a tile layer sorts as a whole (TILE-157 to 159). Except the walls: Estella merges them into rectangles, which leaves fewer seams (TILE-131 against TILE-076). |
| Camera | Estella | Same movement at every frame rate and a dead zone (CAM-066). Godot's smoothing isn't even (CAM-035). Limits as in Godot. |
| Pixel art and screen size | Estella | Whole-number zoom at full size (SCREEN-032). Godot's small picture that is enlarged (SCREEN-004) as an option. |
| Sprite animation | Estella | Frames with a time in seconds (FRAME-058) and named events on a frame (FRAME-064). We already have the first. |
| Animation timeline and states | Both | Tracks as in Godot. Named events instead of calling a method by name (ANIM-094), and transitions from any state (TREE-042), as in Estella. |
| Tweens | Godot | Nothing is lost between steps (TWEEN-026 against TWEEN-048). |
| Particles | Estella | An amount per second is easier to understand (PART-055). |
| Shaders and effects | Estella | Ready-made effects first, own shaders later. |
| Input | Both | Actions and handing on an event as in Godot. Estella for a press that is never lost between steps (PERF-022). |
| Sound | Both | Buses as in Godot. Estella for the browser, and volume from 0 to 1 in place of decibels (AUDIO-042). |
| Interface in games | Our own | See Game UI above. Rows, columns and grids as people know them from both. |
| Typing text | Estella | The page's own field does the work (UI-152). |
| Saving | Estella | Slots, versions, and upgrades for old saves (SAVE-021, SAVE-022). Godot has only a how-to. |
| Behaviour, senses, conversations | Neither, in the engine | Starter scripts, with Estella's as examples. |
| Editor: tree, snapping, undo, inspector | Godot | Its source shows every detail. Of Estella's editor we only have the guides. |
| Editor: playing | Estella | Keep the values you changed while playing (RUN-016). Our debugger that steps back stays ours. |
| Export and download size | Estella | Only what the game can reach (SET-027). Its weakness, names made up in code, needs a message in the editor. |
| Performance | Estella | The same kind of core, with measurements. |

**How sure are we?** Godot's behaviour was read in its source code. Estella's was read partly in its code and partly in its guides, in two passes; what wasn't read is at the end of `estella.md`. Nothing was run in either engine,
so a choice that depends on one detail should first be tried out.
