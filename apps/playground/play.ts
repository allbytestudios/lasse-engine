// A small game as a project, with its code and its scenes side by side. Open it at `#play`.
import { browserKeep, browserStore } from "@lasse-engine/notebook";
import { Files, Player } from "@lasse-engine/player";
import { Bench, code, forgetWorkspace, givenIn, mountWorkspace, notebooks, placesIn, readProject, scenes, startAgain } from "@lasse-engine/workspace";
import bear from "./play/animals/bear.scene?raw";
import hall from "./play/board/hall.scene?raw";
import hallScript from "./play/board/hall.ts?raw";
import jump from "./play/board/jump.scene?raw";
import jumpScript from "./play/board/jump.ts?raw";
import march from "./play/board/march.scene?raw";
import marchScript from "./play/board/march.ts?raw";
import field from "./play/field.scene?raw";
import duel from "./play/duel.scene?raw";
import duelScript from "./play/duel.ts?raw";
import fight from "./play/fight.ts?raw";
import game from "./play/game.json?raw";
import list from "./play/project.json";
import notes from "./play/notes.jnote?raw";
import catchScene from "./play/run/catch.scene?raw";
import runGame from "./play/run/game.json?raw";
import runner from "./play/run/runner.ts?raw";
import rules from "./play/rules.ts?raw";

export const texts: Record<string, string> = { "notes.jnote": notes, "rules.ts": rules, "fight.ts": fight, "duel.scene": duel, "duel.ts": duelScript, "field.scene": field, "animals/bear.scene": bear, "board/hall.scene": hall, "board/hall.ts": hallScript, "board/jump.scene": jump, "board/jump.ts": jumpScript, "board/march.scene": march, "board/march.ts": marchScript, "run/game.json": runGame, "run/catch.scene": catchScene, "run/runner.ts": runner, "game.json": game };

export async function mountPlay(page: HTMLElement): Promise<{ destroy(): void }> {
  const project = readProject(list), paths = placesIn(project).flatMap(({ file: { path } }) => path ?? []);
  const files = await Files.start({ paths, given: givenIn(project), load: async (path) => texts[path]!, store: await browserKeep<string>("files/play") }), bench = new Bench(files);
  page.replaceChildren();
  const workspace = mountWorkspace(page, {
    project, files, remember: "play", load: ({ path }) => files.open(path!),
    kinds: [notebooks({ store: await browserStore("play"), bench }), ...code(bench), scenes(bench)],
    actions: [startAgain(bench)],
    home: { label: "Playground", onClick: () => (location.hash = "") },
  });
  Object.assign(window, { play: { workspace, files, Player, forget: () => forgetWorkspace("play") } }); // for the browser checks
  return workspace;
}
