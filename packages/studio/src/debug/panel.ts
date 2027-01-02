import type { Place } from "../console";
import { element } from "../ui";
import type { Step, Value } from "./steps";

/** The variables, call stack and breakpoints shown beside the code. */
export function createDebugPanel(events: {
  /** Shows another function on the call stack. The number is its position in the recording. */
  onFrame(index: number): void;
  onGoTo(place: Place): void;
}, { idle = "Shown while the game is paused", placeOf = ({ file, line }: Step) => `${file}:${line}` } = {}) {
  const section = (title: string) => {
    const content = element("div", "jq-section-body");
    const node = element("section", "jq-section jq-debug-only", element("h3", "", title), content);
    node.setAttribute("aria-label", title);
    return { node, content };
  };
  const variables = section("Variables");
  const stack = section("Call stack");
  const breakpoints = section("Breakpoints");
  /** Values the user opened, by name, so they stay open from step to step. */
  const opened = new Set<string>();

  function row(name: string, value: Value, path: string): HTMLElement {
    const text = [element("span", "jq-name", name), ": ", element("span", "jq-value", value.text)];
    if (!value.children) return element("div", "jq-variable", ...text);
    const details = element("details", "jq-variable", element("summary", "", ...text));
    const fill = () => {
      if (details.childElementCount === 1) {
        details.append(...value.children!.map(([key, item]) => row(key, item, `${path}.${key}`)));
      }
    };
    if (opened.has(path)) {
      fill();
      details.open = true;
    }
    details.addEventListener("toggle", () => {
      if (details.open) opened.add(path);
      else opened.delete(path);
      fill();
    });
    return details;
  }

  const link = (text: string, onClick: () => void) => {
    const node = element("button", "jq-link", text);
    node.addEventListener("click", onClick);
    return node;
  };
  const note = (text: string) => element("div", "jq-note", text);

  return {
    nodes: [variables.node, stack.node, breakpoints.node],

    /** `top` is the step the game is paused at; `shown` is that step or one of its callers. */
    showStep(steps: Step[], top: number, shown: number): void {
      const step = steps[shown]!;
      const rows = step.variables.map(([name, value]) => row(name, value, name));
      if (step.returned) rows.unshift(row("returns", step.returned, "(returns)"));
      variables.content.replaceChildren(...(rows.length > 0 ? rows : [note("None yet")]));
      stack.content.replaceChildren(...[top, ...steps[top]!.callers].map((index) => {
        const item = link(`${steps[index]!.name}  ${placeOf(steps[index]!)}`, () => events.onFrame(index));
        if (index === shown) item.setAttribute("aria-current", "true");
        return item;
      }));
    },

    clear(): void {
      variables.content.replaceChildren(note(idle));
      stack.content.replaceChildren(note(idle));
    },

    showBreakpoints(places: Place[]): void {
      breakpoints.content.replaceChildren(...(places.length > 0
        ? places.map((place) => link(`${place.path}:${place.line}`, () => events.onGoTo(place)))
        : [note("Click left of a line number to add one")]));
    },
  };
}
