import { CircleCheck, CircleX, LoaderCircle } from "lucide";
import type { CheckerStatus } from "./checks/checker";
import type { Place } from "./console";
import type { Progress } from "./progress";
import { element, icon, onceReleased } from "./ui";

/** The corner that tells whether the studio is still looking at the code. */
export function createStatus(progress: Progress, onGoTo: (place: Place) => void, onTests: () => void) {
  const syntax = element("span", "jq-status-item");
  const tests = element("span", "jq-status-item");
  const node = element("div", "jq-status", syntax, tests);
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "Code status");
  let status: CheckerStatus = { waiting: false, testing: 0, problems: [] };

  const busy = (text: string) => [icon(LoaderCircle), text];

  function render(): void {
    const { waiting, testing, problems } = status;
    const problem = problems[0];
    syntax.className = "jq-status-item";
    if (waiting) {
      syntax.replaceChildren(...busy("Checking syntax…"));
    } else if (problem) {
      const { path, line = 1, message } = problem;
      const link = element("button", "jq-link", `Syntax error: ${path.split("/").pop()}, line ${line}`);
      link.title = message;
      link.addEventListener("click", () => onGoTo({ path, line }));
      syntax.classList.add("jq-failing");
      syntax.replaceChildren(icon(CircleX), link);
    } else {
      syntax.classList.add("jq-passing");
      syntax.replaceChildren(icon(CircleCheck), "Syntax OK");
    }
    const summary = element("button", "jq-link", `Tests: ${progress.passing} of ${progress.ids.length} pass`);
    summary.title = "Open the list of tests";
    summary.addEventListener("click", onTests);
    if (testing > 0) tests.replaceChildren(...busy(`Testing ${testing} ${testing === 1 ? "function" : "functions"}…`));
    else tests.replaceChildren(summary);
    node.toggleAttribute("data-busy", waiting || testing > 0);
  }

  const redraw = onceReleased(node, render);
  progress.onChange(redraw);
  render();
  return {
    node,
    show(next: CheckerStatus) {
      status = next;
      redraw();
    },
  };
}
