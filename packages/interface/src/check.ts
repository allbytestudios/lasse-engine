// Checks what a tool was given against the description that it shows. Only the parts of JSON Schema that the tools use.

/** What one value may be. */
export interface Form {
  type?: "string" | "number" | "integer" | "boolean" | "array" | "object";
  description?: string;
  /** One of these. */
  words?: readonly string[];
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  items?: Form;
  minItems?: number;
  maxItems?: number;
  anyOf?: readonly Form[];
  properties?: Readonly<Record<string, Form>>;
  required?: readonly string[];
  additionalProperties?: false;
}

const kindOf = (value: unknown) => (value === null ? "null" : Array.isArray(value) ? "array" : typeof value);
const shown = (value: unknown) => { const text = JSON.stringify(value) ?? String(value); return text.length > 60 ? `${text.slice(0, 60)}…` : text; };
const words = { string: "text", number: "a number", integer: "a whole number", boolean: "true or false", array: "a list", object: "an object" };
const wanted = ({ type, anyOf, items, minItems, maxItems }: Form): string =>
  anyOf ? anyOf.map(wanted).join(" or ") : type === "array" && items ? `a list of ${minItems !== undefined && minItems === maxItems ? `${minItems} ` : ""}${items.type === "string" ? "texts" : "numbers"}` : type ? words[type] : "something else";

/** Says what is wrong, or nothing. */
export function mistakeIn(value: unknown, form: Form, where = ""): string | undefined {
  const begin = where === "" ? "" : `${where}: `, no = (about: string) => `${begin}${about}`;
  if (form.anyOf) return form.anyOf.some((one) => mistakeIn(value, one) === undefined) ? undefined : no(`expected ${wanted(form)}, not ${shown(value)}`);
  const { type } = form, kind = kindOf(value);
  if (type !== undefined && (type === "integer" ? !Number.isInteger(value) : type !== kind || (kind === "number" && !Number.isFinite(value)))) return no(`expected ${wanted(form)}, not ${shown(value)}`);
  if (form.words && !form.words.includes(value as string)) return no(`expected ${form.words.map((word) => `"${word}"`).join(" or ")}, not ${shown(value)}`);
  if (typeof value === "number") {
    if (form.minimum !== undefined && value < form.minimum) return no(`it can't be less than ${form.minimum}, and is ${value}`);
    if (form.exclusiveMinimum !== undefined && value <= form.exclusiveMinimum) return no(`it has to be more than ${form.exclusiveMinimum}, and is ${value}`);
    if (form.maximum !== undefined && value > form.maximum) return no(`it can't be more than ${form.maximum}, and is ${value}`);
  }
  if (Array.isArray(value)) {
    if (value.length < (form.minItems ?? 0) || value.length > (form.maxItems ?? Infinity)) return no(`expected ${form.minItems === form.maxItems ? form.minItems : `at least ${form.minItems ?? 0}`} in the list, not ${value.length}`);
    if (form.items) for (const [i, one] of value.entries()) {
      const mistake = mistakeIn(one, form.items, `${where}[${i}]`);
      if (mistake !== undefined) return mistake;
    }
  }
  if (kind === "object" && form.properties) {
    const given = value as Record<string, unknown>, { properties } = form;
    const unknown = Object.keys(given).find((key) => !Object.hasOwn(properties, key));
    if (unknown !== undefined && form.additionalProperties === false) return no(`"${unknown}" is not something it has`);
    const missing = form.required?.find((key) => given[key] === undefined);
    if (missing !== undefined) return no(`it needs "${missing}"`);
    for (const [key, one] of Object.entries(given)) {
      const mistake = one === undefined || !Object.hasOwn(properties, key) ? undefined : mistakeIn(one, properties[key]!, where === "" ? key : `${where}.${key}`);
      if (mistake !== undefined) return mistake;
    }
  }
  return undefined;
}
