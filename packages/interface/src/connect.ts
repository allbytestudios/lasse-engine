// Connects a game on a page with the relay on the same computer (`scripts/mcp.mjs`). A page can't be called from outside, so it asks there for work.
import type { GameView } from "@lasse-engine/world";
import { GameInterface } from "./game-interface";
import { callTool, tools, type Around } from "./tools";

export interface ConnectOptions {
  /** Where the relay is. Default http://127.0.0.1:8170. */
  relay?: string;
  /** What is playing, such as a commit. */
  build?: string;
}

/** Gives a program the way into a game. Without this call, nothing listens. */
export function connectGame(view: GameView, { relay = "http://127.0.0.1:8170", build = "unknown" }: ConnectOptions = {}): { game: GameInterface; close(): void } {
  const { world, hands, loop } = view, game = new GameInterface(world, hands);
  const around: Around = {
    build,
    clock: { get paused() { return loop.paused; }, get speed() { return loop.speed; }, set speed(speed) { loop.speed = speed; }, pause: () => loop.pause(), resume: () => loop.resume() },
    save: () => world.save(),
    picture: () => {
      // Only right after drawing is there something to read.
      loop.advance(0);
      return view.canvas.toDataURL("image/png");
    },
  };
  const send = (path: string, data: object) => fetch(`${relay}/game/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(() => {});
  const calls = new EventSource(`${relay}/game/calls`);
  // Also after the relay was started again.
  calls.addEventListener("hello", (event) => void send("hello", { game: JSON.parse((event as MessageEvent<string>).data).game, build, tools }));
  calls.addEventListener("call", (event) => {
    const { id, name, given } = JSON.parse((event as MessageEvent<string>).data) as { id: number; name: string; given: Record<string, unknown> };
    void callTool(game, around, name, given).then((answer) => send("answer", { id, answer }));
  });
  // Another page plays now. Without this, both would take it back from each other for ever.
  calls.addEventListener("over", () => calls.close());
  // Nobody is at the controls any more.
  calls.addEventListener("error", () => game.release());
  const failed = (event: ErrorEvent | PromiseRejectionEvent) => game.failed("reason" in event ? event.reason : event.error ?? event.message);
  addEventListener("error", failed);
  addEventListener("unhandledrejection", failed);
  return {
    game,
    close() {
      calls.close();
      removeEventListener("error", failed);
      removeEventListener("unhandledrejection", failed);
      game.destroy();
    },
  };
}
