// The debugger below a program: it goes through what the program did, step by step, also backward.
import { button, createDebugPanel, element } from "@lasse-engine/studio/src/parts";
import { nextStep, type Move, type Recording } from "@lasse-engine/studio/src/tools";
import { ArrowDownToLine, ArrowUpFromLine, Redo2, StepBack, StepForward, X } from "lucide";
import { stopsAt } from "../debug";
import type { CodeBox } from "./code-box";

const SHORTCUTS: Record<string, Move> = { F8: "continue", F10: "over", F11: "into", "Shift+F11": "out" };

export interface Debugger {
  readonly node: HTMLElement;
  /** Goes to where the program stopped. `lines` are those that can hold a breakpoint. */
  show(recording: Recording, lines: ReadonlySet<number>): void;
  /** Leaves the recording, and says why. */
  end(says?: string): void;
}

const IDLE = "Click left of a line number to set a breakpoint (or press F9 on the line), then press Debug. Without a breakpoint, it stops at the first line.";

export function createDebugger(box: CodeBox, { keysIn, onPrinted, onClose }: {
  /** Where the keys work while it is paused. */
  keysIn: HTMLElement;
  /** How many lines the program had printed at this step. Undefined at the end: all of them. */
  onPrinted(count?: number): void;
  onClose(): void;
}): Debugger {
  /** `index` is the number of steps when the program has ended. */
  let paused: { recording: Recording; lines: ReadonlySet<number>; index: number } | undefined;

  const panel = createDebugPanel({ onFrame: (index) => paused && show(paused.index, index), onGoTo() {} }, { idle: "Shown while the program is paused", placeOf: ({ line }) => `line ${line}` });
  const control = (icon: typeof X, label: string, key: string, how: Move) => button({ icon, label, hint: key ? `${label} (${key})` : label, iconOnly: true, onClick: () => move(how) });
  /** With its name below it, for a screen without a mouse, where nothing tells what a symbol means. */
  const named = (one: HTMLElement, name: string) => {
    const text = element("span", "", name);
    text.setAttribute("aria-hidden", "true"); // the symbol has a name already
    return element("div", "nb-debug-button", one, text);
  };
  const forward = [control(StepForward, "Continue", "F8", "continue"), control(Redo2, "Step over", "F10", "over"), control(ArrowDownToLine, "Step into", "F11", "into"), control(ArrowUpFromLine, "Step out", "Shift+F11", "out")];
  const back = control(StepBack, "Step back", "", "back");
  const bar = element("div", "nb-debug-bar", ...forward.map((one, i) => named(one, ["Continue", "Over", "Into", "Out"][i]!)), named(back, "Back"), button({ icon: X, label: "Close the debugger", hint: "Close the debugger", iconOnly: true, onClick: onClose }));
  const says = element("p", "nb-debug-says");
  says.setAttribute("role", "status");
  const hint = element("p", "nb-debug-says nb-quiet", "To go on to a line of your choice, click left of its number and press Continue.");
  const node = element("div", "nb-debug", bar, says, hint, element("div", "nb-debug-parts", ...panel.nodes.slice(0, 2)));
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "Debugger");

  keysIn.addEventListener("keydown", (event) => {
    const how = SHORTCUTS[`${event.shiftKey ? "Shift+" : ""}${event.key}`];
    if (!paused || !how || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    move(how);
  });

  function enable(): void {
    const ended = paused !== undefined && paused.index === paused.recording.steps.length;
    for (const one of forward) one.disabled = !paused || ended;
    back.disabled = !paused || paused.index === 0;
    hint.hidden = !paused || ended || box.breakpoints.length > 0;
  }

  function show(index: number, shown = index): void {
    const { recording: { steps, error, failed } } = paused!, step = steps[shown]!;
    paused!.index = index;
    box.showCurrent(step.line);
    panel.showStep(steps, index, shown);
    says.textContent = error !== undefined && shown === failed ? `Line ${step.line} stopped the program: ${error}`
      : step.returned ? `Line ${step.line} gives back ${step.returned.text}.` : `Line ${step.line} runs next.`;
    onPrinted(steps[index]!.printed);
    enable();
  }

  const stops = () => new Set(stopsAt(box.breakpoints, paused!.lines));

  function move(how: Move): void {
    if (!paused) return;
    const { recording, index } = paused, { steps, truncated, error } = recording;
    if (index === steps.length) return how === "back" ? show(index - 1) : undefined;
    const next = nextStep(steps, index, how, stops());
    if (next !== undefined) return show(next);
    if (how === "back") return;
    paused.index = steps.length;
    box.showCurrent();
    panel.clear();
    says.textContent = truncated ? "The recording ends here, but the program went on. Set a breakpoint further down to see more."
      : error !== undefined ? `The program stopped with an error: ${error}` : "The program has ended.";
    onPrinted();
    enable();
  }

  function end(text = IDLE): void {
    if (paused) box.showCurrent();
    paused = undefined;
    panel.clear();
    says.textContent = text;
    enable();
  }
  end();

  return {
    node, end,
    show(recording, lines) {
      paused = { recording, lines, index: recording.start };
      show(recording.start);
    },
  };
}

const KEY = "lasse:debugger";

/** Remembers on this device at which programs the debugger is open. */
export function rememberedDebugger(id: string): { open: boolean; onOpen(open: boolean): void } {
  const read = (): string[] => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((one): one is string => typeof one === "string") : [];
    } catch {
      return []; // storage can be off, or hold something else
    }
  };
  return {
    open: read().includes(id),
    onOpen(open) {
      const others = read().filter((one) => one !== id);
      try {
        localStorage.setItem(KEY, JSON.stringify(open ? [...others.slice(-99), id] : others));
      } catch {} // then it is closed next time
    },
  };
}
