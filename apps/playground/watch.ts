// A program plays a game on the page, and someone watches. It knows nothing of the game: see docs/engine/AUTOPLAY.md.
import { describeTour, explore } from "@lasse-engine/autoplay";
import { playOnPage, type Action } from "@lasse-engine/interface";
import { button, element } from "@lasse-engine/studio/src/ui";
import type { GameView } from "@lasse-engine/world";
import { FastForward, Square, X } from "lucide";
import "./watch.css";

const SPEEDS = [1, 2, 4];

function inWords(action: Action): string {
  switch (action.do) {
    case "use": return `Goes to ${action.thing}: ${action.does ?? "use"}`;
    case "next": return "Reads on";
    case "answer": return `Answers: ${action.choice}`;
    case "choose": return "item" in action ? `Chooses: ${action.item}` : `Chooses the square ${action.square.join(", ")}`;
    case "tap": return "button" in action ? `Taps ${action.button}` : "Taps the screen";
    case "press": return `Presses ${[action.keys].flat().join(" and ")}`;
    case "walk": return "Walks";
    case "game": return `Does: ${action.action}`;
    case "wait": return "Waits";
  }
}

export function watch(view: GameView): { destroy(): void } {
  const now = element("p", "watch-now", "Looks around"), report = element("pre", "watch-report"), player = playOnPage(view);
  now.setAttribute("role", "status");
  report.hidden = true;
  let stopped = false, speed = 0;
  const stop = button({ icon: Square, label: "Stop", variant: "brand", onClick: () => {
    stopped = true;
    // It would finish what it's doing first, and that can take a while.
    player.game.cancel("someone stopped it");
  } });
  const faster = button({ icon: FastForward, label: "Speed 1×", hint: "Once, twice or four times as fast", onClick: () => {
    speed = (speed + 1) % SPEEDS.length;
    view.loop.speed = SPEEDS[speed]!;
    faster.lastChild!.textContent = `Speed ${SPEEDS[speed]}×`;
  } });
  const panel = element("div", "watch wa-dark", element("div", "watch-bar", now, faster, stop), report);
  document.body.prepend(panel);
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    player.close();
    view.loop.speed = 1;
  };
  void explore(player, { patience: 15, most: 300, stop: () => stopped, onAction: (action) => void (now.textContent = inWords(action)) }).then((tour) => {
    close();
    now.textContent = stopped ? "Stopped. The controls are yours." : tour.findings.length === 0 ? "Done, and nothing was wrong. The controls are yours." : `Done. It found ${tour.findings.length === 1 ? "one thing" : `${tour.findings.length} things`} to look at.`;
    report.textContent = describeTour(tour);
    report.hidden = false;
    for (const one of [stop, faster]) one.remove();
    panel.firstElementChild!.append(button({ icon: X, label: "Close", onClick: () => panel.remove() }));
  }, (error: unknown) => {
    close();
    if (!stopped) now.textContent = `It can't go on: ${error instanceof Error ? error.message : String(error)}`;
  });
  return { destroy() {
    stopped = true;
    close();
    panel.remove();
  } };
}
