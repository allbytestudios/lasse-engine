// The controls in the panels. `set` shows a new value, unless someone is typing in the field.
import "@awesome.me/webawesome/dist/components/input/input.js";
import "@awesome.me/webawesome/dist/components/number-input/number-input.js";
import "@awesome.me/webawesome/dist/components/option/option.js";
import "@awesome.me/webawesome/dist/components/select/select.js";
import "@awesome.me/webawesome/dist/components/switch/switch.js";
import { element } from "@lasse-engine/studio/src/ui";

export interface Field<T> {
  readonly element: HTMLElement;
  set(value: T): void;
}

const isTyping = (field: Element) => document.activeElement === field;
const rounded = (value: number) => String(Math.round(value * 100) / 100);

interface NumberOptions {
  label: string;
  hint?: string;
  least?: number;
  step?: number;
  /** Allows an empty field, which gives `undefined`. */
  optional?: boolean;
  onInput(value: number | undefined): void;
}

export function numberField({ label, hint = "", least = 0, step = 1, optional = false, onInput }: NumberOptions): Field<number | undefined> {
  const field = element("wa-number-input", "jq-field");
  Object.assign(field, { label, hint, size: "s", min: least, step: step === 1 ? 1 : "any", withoutSteppers: true });
  field.addEventListener("input", () => {
    const text = field.value ?? "";
    if (text === "") {
      if (optional) onInput(undefined);
      return;
    }
    const value = Number(text);
    // While someone is typing, a value may be impossible for a moment. It is put right when they leave the field.
    if (Number.isFinite(value) && value >= least && (step !== 1 || Number.isInteger(value))) onInput(value);
  });
  return { element: field, set: (value) => { if (!isTyping(field)) field.value = value === undefined ? "" : rounded(value); } };
}

/** For names. `onChange` is called when the field is left, or with Enter, and only for something new. */
export function nameField(label: string, onChange: (name: string) => void): Field<string> {
  const field = element("wa-input", "jq-field");
  Object.assign(field, { label, size: "s", autocomplete: "off", spellcheck: false });
  let shown = "";
  field.addEventListener("change", () => {
    const name = (field.value ?? "").trim();
    if (name !== shown && name !== "") onChange(name);
    field.value = shown;
  });
  return {
    element: field,
    set(value) {
      shown = value;
      if (!isTyping(field)) field.value = value;
    },
  };
}

export function selectField<T extends string>(label: string, choices: readonly (readonly [value: T, label: string])[], onChange: (value: T) => void): Field<T> {
  const field = element("wa-select", "jq-field");
  Object.assign(field, { label, size: "s" });
  // Names may have spaces, so the options are numbered.
  field.append(...choices.map(([, text], i) => Object.assign(element("wa-option", "", text), { value: String(i) })));
  field.addEventListener("change", () => {
    const choice = choices[Number(field.value)];
    if (choice) onChange(choice[0]);
  });
  return { element: field, set: (value) => void (field.value = String(choices.findIndex(([known]) => known === value))) };
}

export function switchField(label: string, onChange: (on: boolean) => void): Field<boolean> {
  const field = element("wa-switch", "jq-field", label);
  field.size = "s";
  field.addEventListener("change", () => onChange(field.checked));
  return { element: field, set: (on) => void (field.checked = on) };
}
