import { describe, expect, it } from "vitest";
import { Turns } from "./turns";

const turns = (every: Record<string, number>, rounds = false) => {
  const all = new Turns({ rounds });
  for (const [who, time] of Object.entries(every)) all.add(who, { every: time });
  return all;
};
const play = (all: Turns, count: number) => Array.from({ length: count }, () => all.next()).join("");

describe("turns", () => {
  it("come more often for the quick", () => {
    expect(play(turns({ a: 10, b: 20 }), 7)).toBe("abaabaa");
    // At the same time, whoever just had a turn is last.
    expect(play(turns({ a: 10, b: 10, c: 10 }), 6)).toBe("abcabc");
  });

  it("come once for everyone in a round, the quick ones first", () => {
    expect(play(turns({ slow: 90, a: 10, b: 20 }, true), 6)).toBe("abslowabslow");
  });

  it("let a newcomer go before those who had theirs", () => {
    const all = turns({ a: 10, b: 20, c: 30 }, true);
    expect(play(all, 2)).toBe("ab");
    all.add("d", { every: 500 });
    expect(play(all, 3)).toBe("cda");
  });

  it("can be seen ahead without changing them", () => {
    const all = turns({ a: 10, b: 25 }), seen = all.ahead(9).join("");
    expect(all.ahead(9).join("")).toBe(seen);
    expect([all.now, play(all, 9)]).toEqual([undefined, seen]);
  });

  it("put someone first without an extra turn", () => {
    const all = turns({ a: 10, b: 20, c: 30 }, true);
    all.first("c");
    expect(play(all, 6)).toBe("cabacb");
  });

  it("can be delayed, in a round or without regard to it", () => {
    const all = turns({ a: 10, b: 20, c: 30 }, true);
    all.next();
    all.delay("a", 5);
    expect(all.ahead(3).join("")).toBe("bca");
    all.delay("a", 0, { ignoresRound: true });
    // Due at 25: after b, who has hers at 20, and before c, at 30. That one was extra, and the next round is as always.
    expect(play(all, 3)).toBe("bac");
    expect([...all.ahead(3)].sort().join("")).toBe("abc");
  });

  it("change with someone's speed, and go on without those who left", () => {
    const all = turns({ a: 10, b: 20 });
    all.change("b", { every: 5 });
    expect(play(all, 2)).toBe("ba");
    all.remove("b");
    expect([all.all, all.ahead(2)]).toEqual([["a"], ["a", "a"]]);
    all.remove("a");
    expect([all.next(), all.ahead(3), all.now]).toEqual([undefined, [], undefined]);
  });

  it("can be saved", () => {
    const all = turns({ a: 10, b: 15, c: 40 }, true);
    play(all, 4);
    all.delay("c", 7, { ignoresRound: true });
    const again = Turns.from(JSON.parse(JSON.stringify(all.save())));
    expect([again.now, play(again, 12)]).toEqual([all.now, play(all, 12)]);
  });

  it("say what is wrong", () => {
    const all = turns({ a: 10 });
    expect(() => all.add("a", { every: 1 })).toThrow('"a" takes turns already');
    expect(() => all.add("b", { every: 0 })).toThrow("above 0");
    expect(() => all.delay("x", 1)).toThrow('"x" takes no turns. There is "a"');
    expect(() => all.delay("a", -1)).toThrow("a delay can't be -1");
  });
});
