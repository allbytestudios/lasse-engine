import { expect, it } from "vitest";
import { checkNotebook, placeIn } from "./index";
import { nodeRunner } from "./node";

const source = `export interface Creature { health: number }
export abstract class Battle {
  #secret = 1;
  private async attack(strength: number): Promise<void> {
    const inside = 1;
  }
  get show() { return 1; }
}
class Other {
  show() {}
}
export const tools = { help() {} }, after = 2;
enum Side { Left }
function* rounds(first = 1) {}
const label = "attackers";
`;

it("finds what a link into a code file means", () => {
  const lines = Object.fromEntries(["Creature", "health", "Battle", "secret", "Battle.attack", "attack", "Battle.show", "Other.show", "tools", "help", "tools.help", "after", "Left", "Side.Left", "rounds", "label", "3"].map((at) => [at, placeIn(source, at)]));
  expect(lines).toEqual(Object.fromEntries(Object.entries({ Creature: 1, health: 1, Battle: 2, secret: 3, "Battle.attack": 4, attack: 4, "Battle.show": 7, "Other.show": 10, tools: 12, help: 12, "tools.help": 12, after: 12, Left: 13, "Side.Left": 13, rounds: 14, label: 15, 3: 3 }).map(([at, line]) => [at, { line }])));
  expect(placeIn(source, "show")).toEqual({ line: 7, error: "several things in it are called that: `Battle.show`, `Other.show`" });
  for (const none of ["inside", "strength", "first", "Battle.help", "attackers", "99", "0"]) expect(placeIn(source, none).line, none).toBeUndefined();
});

it("the checker names links that lead nowhere", async () => {
  const head = "---\njnote: 1\nid: a\ntitle: A\n---\n\n## One {#one}\n\n";
  const files: Record<string, string> = { "fight.ts": source, "b.jnote": head.replace("#one", "#two") };
  const check = async (text: string) => {
    const { mistakes, unchecked } = await checkNotebook(`${head}${text}\n`, nodeRunner(), { files: { find: (name) => (name in files ? name : undefined), open: (path) => files[path], paths: () => Object.keys(files) } });
    return [mistakes, unchecked].map((all) => all.map(({ line, message }) => `${line} ${message}`));
  };
  expect(await check("[a](#one) [b](fight.ts) [c](fight.ts#Battle.attack) [d](fight.ts#attack) [e](b.jnote#two) [f](https://a.b/c)")).toEqual([[], []]);
  expect(await check("[a](#two)\n\n- [b](no.ts)\n- [c](fight.ts#lookAhead)\n- [d](fight.ts#show)\n- [e](b.jnote#one)\n- [f](later.jnote)")).toEqual([[
    "9 This link leads to `#two`, and no title has that name.", "11 This link leads to `no.ts`, and the project has no such file.", "12 This link leads to `fight.ts#lookAhead`, but nothing in it is called `lookAhead`.",
    expect.stringContaining("13 This link leads to `fight.ts#show`, but several"), "14 This link leads to `b.jnote#one`, and no title there has that name.",
  ], ["15 This link leads to `later.jnote`, and the project has no such file."]]);
});
