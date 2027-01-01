// The scenes below a program, each with the controls that the program gives it.
import { element } from "@lasse-engine/studio/src/parts";
import { callOnLine, changeInCode, type Control, type OpenScene, type SceneCall, type SceneView, type Setting } from "../scenes";
import type { Problem } from "../script";
import type { CodeBox } from "./code-box";

interface Options { box: Pick<CodeBox, "code" | "change">; open: OpenScene; onAgain(): void }
interface Place { node: HTMLElement; title: HTMLElement; controls: HTMLElement; view: SceneView }

export function createScenes(parent: HTMLElement, { box, open, onAgain }: Options) {
  const places: Place[] = [];
  let writing = false, turn = 0;

  function place(call: SceneCall): Place {
    const title = element("p", "nb-scene-title"), stage = element("div"), controls = element("div", "nb-controls"), node = element("section", "nb-scene", title, stage, controls);
    parent.append(node);
    return { node, title, controls, view: open(stage, { title: call.title ?? call.scene, onAgain }) };
  }

  /** Runs the scenes, and gives what is wrong with one of the calls. */
  async function show(calls: SceneCall[], source: string, play: boolean): Promise<Problem | undefined> {
    const now = ++turn;
    for (const { node, view } of places.splice(calls.length)) {
      view.destroy();
      node.remove();
    }
    const results: (Problem | undefined)[] = [];
    // One after the other, so that there is never more than one that is there twice.
    for (const [i, call] of calls.entries()) results.push(await start(call, i));
    if (play && now === turn && places.length === 1 && results[0] === undefined) places[0]!.view.focus();
    return results.find((result) => result !== undefined);

    async function start(call: SceneCall, i: number): Promise<Problem | undefined> {
      if (now !== turn) return undefined;
      const { node, title, controls, view } = (places[i] ??= place(call));
      const name = call.title ?? call.scene;
      node.setAttribute("aria-label", `Scene: ${name}`);
      title.textContent = name;
      title.hidden = calls.length === 1 && call.title === undefined;
      const mistake = await view.run(call.scene, Object.fromEntries(Object.entries(call.settings).map(([key, { value }]) => [key, value])));
      if (now !== turn) return undefined;
      // A mistake in a file of the project is shown by the scene itself.
      if (mistake) return mistake.path === undefined ? { message: mistake.message, ...(call.line !== undefined && { line: call.line }) } : undefined;
      // Where several scenes come from one line, such as in a loop, a control can't write into the code.
      const own = call.line !== undefined && calls.filter(({ line }) => line === call.line).length === 1 ? callOnLine(source, call.line) : undefined;
      controls.replaceChildren(...Object.entries(call.settings).flatMap(([key, setting]) => (setting.control ? [controlFor(key, setting, setting.control, (before, value) => {
        view.set({ [key]: value });
        const changes = own === undefined ? undefined : changeInCode(box.code, own, key, before, value);
        if (!changes) return;
        writing = true;
        box.change(changes);
        writing = false;
      })] : [])));
      return undefined;
    }
  }

  return {
    show,
    /** Whether the code is being changed by a control right now. */
    get writing() { return writing; },
    destroy() {
      turn++;
      for (const { view } of places) view.destroy();
    },
  };
}

function controlFor(name: string, { value: start }: Setting, control: Control, onChange: (before: unknown, value: unknown) => void): HTMLElement {
  let now = start;
  const change = (value: unknown) => {
    if (value === now) return;
    const before = now;
    now = value;
    onChange(before, value);
  };
  const label = element("span", "nb-control-name", name);
  if (control.kind === "slider") {
    const { low, high, step } = control, slider = element("input"), exact = element("input");
    slider.type = "range";
    exact.type = "number";
    for (const input of [slider, exact]) {
      Object.assign(input, { min: String(low), max: String(high), step: String(step) });
      input.value = String(now);
    }
    slider.setAttribute("aria-label", name);
    exact.setAttribute("aria-label", `${name}, as a number`);
    slider.addEventListener("input", () => {
      exact.value = slider.value;
      change(Number(slider.value));
    });
    // While someone types, 1 may be the beginning of 12.
    exact.addEventListener("change", () => {
      const value = exact.value === "" ? (now as number) : Math.min(high, Math.max(low, Number(exact.value)));
      slider.value = exact.value = String(value);
      change(value);
    });
    return element("div", "nb-control", label, slider, exact);
  }
  const input = control.kind === "choice" ? element("select") : element("input");
  if (input instanceof HTMLSelectElement) {
    const { options } = control as Control & { kind: "choice" };
    input.append(...options.map((option, i) => new Option(String(option), String(i), false, option === now)));
    input.addEventListener("change", () => change(options[Number(input.value)]));
  } else if (control.kind === "toggle") {
    input.type = "checkbox";
    input.checked = now === true;
    input.addEventListener("change", () => change(input.checked));
  } else {
    input.type = "color";
    input.value = String(now);
    input.addEventListener("input", () => change(input.value));
  }
  return element("label", "nb-control", label, input);
}
