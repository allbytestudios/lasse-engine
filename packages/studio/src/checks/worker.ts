// Runs in a Web Worker inside a sandboxed frame. The learner's function follows this code as a call to `__jqCheck`.
import { guides } from "@lasse-engine/games/guides";
import { runChecks } from "./run";

type Module = (require: () => unknown, exports: Record<string, unknown>, finished: unknown) => void;

Object.assign(self, {
  __jqCheck(gameId: string, id: string, module: Module) {
    const { guide, finished } = guides[gameId]!;
    const checks = guide.functions[id]!.checks;
    const exports: Record<string, unknown> = {};
    let result;
    try {
      // Whatever file is imported, every taught function in it is the finished one.
      module(() => finished, exports, finished);
      result = runChecks(id, exports[id], checks);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      result = { passed: 0, total: checks.length, failure: { name: "the file can be loaded", detail } };
    }
    postMessage(result);
  },
});
