import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { kindsWith } from "./events";

it("has every trigger and command in the docs", () => {
  const text = readFileSync("docs/engine/EVENTS.md", "utf8"), { commands, triggers, conditions } = kindsWith({});
  for (const name of [...Object.keys(commands), ...Object.keys(triggers), ...Object.keys(conditions)]) expect(text).toContain(`\`${name}\``);
  const inText = Object.entries(commands).filter(([, kind]) => kind.inText).map(([name]) => `\`${name}\``);
  expect(text).toContain(`In the engine these can be in a text: ${inText.join(", ")}.`);
});
