# Roadmap

## Milestone 1: tic-tac-toe in the studio
- `core`: loop, scenes, input, events.
- `render`: PixiJS behind Lasse's interface (2D only).
- `studio`: CodeMirror 6 editor; Vim on/off at runtime; settings file + `.vimrc` section; one function at a time with
  a read-only signature; TypeScript compiled in the browser; hidden tests run in a sandboxed worker with a timeout;
  results as "n of m checks pass" with hints; **Play** unlocks when every function passes.
- `games/tictactoe`: game structure prebuilt; learner functions (e.g. `isCellEmpty`, `nextPlayer`, `placeMark`,
  `isBoardFull`, `getWinner`, `isGameOver`); stock graphics and sounds.
- Storage behind an interface (localStorage by default) so host sites can save to their own backend.

## Later
- **Asset manager:** every game ships default graphics, sound effects and background music; users upload
  replacements, chosen per game.
- **Type checking:** the TypeScript compiler in a worker for errors and autocomplete in the editor.
- **More in the WASM core:** physics, pathfinding, large tile maps. The core itself is built (see engine/README.md).
- **Multiplayer:** turn-based and real-time, chosen per game.
- **More games**, and opening up the game structure (classes, not just functions) for advanced builders.
- Optionally exposing the tests to learners.
