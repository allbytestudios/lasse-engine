// Views, questions and actions that a game adds itself, as they look from outside.
import { optional, type Given, type Need, type Needs, type World } from "@lasse-engine/world";
import { mistakeIn, type Form } from "./check";
import type { Result, Sight } from "./contract";

const forms: Record<string, Form> = { text: { type: "string" }, number: { type: "number" }, "yes or no": { type: "boolean" }, square: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } };
const formOfOne = (need: Need): Form => (typeof need === "string" ? forms[need.replace(/\?$/, "")]! : { type: "string", words: need });

/** What has to be given along, as a form that can be checked. */
export const formOf = (needs: Needs): Form => ({
  type: "object", additionalProperties: false, required: Object.keys(needs).filter((key) => !optional(needs[key]!)),
  properties: Object.fromEntries(Object.entries(needs).map(([key, need]) => [key, formOfOne(need)])),
});

/** A copy, so that nobody holds something of the running game. Also says it when there is more in it than plain data. */
function plain(read: () => unknown, what: string): unknown {
  let value: unknown;
  try {
    value = read();
  } catch (error) {
    throw new Error(`${what} has a mistake in the game's own code: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    return structuredClone(value);
  } catch {
    throw new Error(`${what} has to give plain data: texts, numbers, lists and { }, and no nodes, scripts or functions`);
  }
}

export function ownIn({ own }: World): Pick<Sight, "views" | "actions" | "questions"> {
  const { views, actions, questions } = own;
  return {
    ...(views.length > 0 && { views: Object.fromEntries(views.map(({ name, read }) => [name, plain(read, `the view "${name}"`)])) }),
    ...(actions.length > 0 && { actions: actions.map(({ name, about, needs, now }) => ({ name, about, needs, now: now() })) }),
    ...(questions.length > 0 && { questions: questions.map(({ name, about, needs }) => ({ name, about, needs })) }),
  };
}

export function askIn({ own: { questions } }: World, question: string, given: Readonly<Record<string, unknown>>): Result {
  const found = questions.find(({ name }) => name === question);
  if (!found) return { ok: false, why: "unknown", about: `this game has no question "${question}" here. There is ${questions.map(({ name }) => `"${name}"`).join(", ") || "none"}` };
  const wrong = mistakeIn(given, formOf(found.needs));
  return wrong === undefined ? { ok: true, answer: plain(() => found.answer(given as Given<Needs>), `the question "${question}"`) } : { ok: false, why: "bad command", about: `${question}: ${wrong}` };
}
