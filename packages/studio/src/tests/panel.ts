import type { Check, GameGuide } from "@lasse-engine/games/guides";
import { ChevronDown, ChevronRight, CircleCheck, CircleDashed, CircleX } from "lucide";
import runner from "../checks/run.ts?raw";
import type { CaseResult } from "../checks/run";
import { describe } from "../debug/recorder";
import { STATUS_TEXT, type Page } from "../guide/panel";
import { richText } from "../guide/text";
import { parts, type FunctionInfo } from "../outline";
import type { Progress } from "../progress";
import { element, icon, onceReleased } from "../ui";
import { testCode } from "./code";

interface TestsOptions {
  guide: GameGuide;
  functions: FunctionInfo[];
  progress: Progress;
  onGuide(page: Page): void;
}

/** Every test of every function, as tables: what goes in, what should come out, and how it went. */
export function createTests({ guide, functions, progress, onGuide }: TestsOptions) {
  const node = element("section", "jq-tests");
  node.setAttribute("aria-label", "Tests");
  node.tabIndex = -1;
  /** What is unfolded: functions by name, tests as "name:number", and the code of a test as "name:number:code". */
  const unfolded = new Set<string>();

  /** Shows the tests, unfolding one function, or else everything that is written but doesn't pass. */
  function open(id?: string): void {
    if (id) unfolded.add(id);
    else for (const other of progress.ids) {
      if (["unfinished", "failing"].includes(progress.status(other))) unfolded.add(other);
    }
    render();
    if (id) node.querySelector(`[data-key="${id}"]`)?.scrollIntoView({ block: "start" });
  }

  /** A button that folds something in or out. */
  function fold(key: string, ...content: (Node | string)[]): HTMLButtonElement {
    const isOpen = unfolded.has(key);
    const item = element("button", "jq-fold", icon(isOpen ? ChevronDown : ChevronRight), ...content);
    item.dataset.key = key;
    item.setAttribute("aria-expanded", String(isOpen));
    item.addEventListener("click", (event) => {
      event.stopPropagation(); // the row around it does the same
      toggle(key);
    });
    return item;
  }

  function toggle(key: string): void {
    if (!unfolded.delete(key)) unfolded.add(key);
    render();
    node.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
  }

  /** Draws a value: boards as a grid, objects part by part, and the rest as code. */
  function draw(value: unknown): HTMLElement {
    const { grid } = guide;
    const { text } = describe(value);
    if (grid && Array.isArray(value) && value.length === grid.cells) {
      const cells = value.map((cell) => element("span", "", cell === null ? "" : String(cell)));
      cells.forEach((cell) => (cell.dataset.value = cell.textContent!));
      const box = element("span", "jq-grid", ...cells);
      box.style.gridTemplateColumns = `repeat(${grid.columns}, 1fr)`;
      box.setAttribute("role", "img");
      box.setAttribute("aria-label", text);
      box.title = text;
      return box;
    }
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return named(Object.entries(value));
    return element("code", "", text);
  }

  const named = (values: [name: string, value: unknown][]) =>
    element("div", "jq-values", ...values.map(([name, value]) => element("div", "", element("span", "jq-name", `${name}: `), draw(value))));

  function details(id: string, key: string, names: string[], check: Check, result: CaseResult | undefined): HTMLElement {
    const rich = (text: string) => richText(text, guide, onGuide, id);
    const box = element("div", "jq-case-details");
    if (check.why) box.append(element("p", "", ...rich(check.why)));
    const part = (title: string, ...content: Node[]) => box.append(element("h4", "", title), ...content);
    if (names.length > 0) {
      part("Given", ...names.map((name, i) =>
        element("pre", "", element("span", "jq-name", `${name}: `), describe(check.args[i]).text)));
    }
    part("Should return", element("pre", "", describe(check.returns).text));
    if (result?.detail) {
      part("What happened", element("p", "jq-failing jq-happened", result.detail));
      const returned = result.json === undefined ? undefined : JSON.parse(result.json) as unknown;
      if (typeof returned === "object" && returned !== null) box.append(draw(returned));
    }
    const code = `${key}:code`;
    box.append(fold(code, unfolded.has(code) ? "Hide the test code" : "Show the test code"));
    if (unfolded.has(code)) box.append(element("pre", "jq-test-code", element("code", "", testCode(id, names, check))));
    return box;
  }

  function table(id: string, info: FunctionInfo): HTMLElement {
    const { checks } = guide.functions[id]!;
    const names = parts(info.signature).given.map(({ name }) => name);
    const cases = progress.latest(id)?.cases;
    const body = element("tbody");
    checks.forEach((check, i) => {
      const key = `${id}:${i}`;
      const result = cases?.[i];
      const state = !result ? "blank" : result.detail === undefined ? "passing" : "failing";
      const [picture, label] = { blank: [CircleDashed, "Not run"], passing: [CircleCheck, "Passes"], failing: [CircleX, "Fails"] }[state] as [typeof CircleX, string];
      const row = element("tr", `jq-case jq-${state}`,
        element("td", "", fold(key, icon(picture, `${label}: ${check.name}`))),
        element("td", "", names.length > 0 ? named(names.map((name, at) => [name, check.args[at]])) : element("span", "jq-note", "nothing")),
        element("td", "", draw(check.returns)),
        element("td", "", check.name, ...(result?.detail ? [element("div", "jq-happened", result.detail)] : [])));
      row.addEventListener("click", () => {
        if (getSelection()?.isCollapsed !== false) toggle(key); // not after selecting text to copy
      });
      body.append(row);
      if (!unfolded.has(key)) return;
      const cell = element("td", "", details(id, key, names, check, result));
      cell.colSpan = 4;
      body.append(element("tr", "jq-case-open", cell));
    });
    const heads = ["", "Given", "Should return", "What it tests"].map((text) => element("th", "", text));
    return element("div", "jq-table-box", element("table", "", element("thead", "", element("tr", "", ...heads)), body));
  }

  function section(info: FunctionInfo): HTMLElement {
    const { id } = info;
    const status = progress.status(id);
    const latest = progress.latest(id);
    const count = latest?.cases ? `${latest.passed} of ${latest.total} pass` : STATUS_TEXT[status];
    const box = element("section", "",
      element("h3", "", fold(id, id, element("span", `jq-badge jq-${status}`, count))));
    if (!unfolded.has(id)) return box;
    // Without separate results, one thing went wrong for all of them.
    if (latest?.failure && !latest.cases && status !== "blank") box.append(element("p", "jq-failing jq-happened", latest.failure.detail));
    box.append(table(id, info));
    return box;
  }

  function render(): void {
    const { scrollTop } = node;
    const focused = node.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    node.replaceChildren(
      element("p", "jq-note", "Each line is one test. Click a line to see its data. The results follow along while you type."),
      ...functions.map(section),
      element("h3", "", fold("runner", "How the tests are run")),
      ...(unfolded.has("runner") ? [
        element("p", "jq-note", "This is the code that runs every test. It compares what your function returns with what it should return."),
        element("pre", "jq-test-code", element("code", "", runner)),
      ] : []),
    );
    node.scrollTop = scrollTop;
    if (focused) node.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  progress.onChange(onceReleased(node, render));
  render();
  return { node, open };
}
