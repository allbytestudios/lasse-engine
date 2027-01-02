import { expect, it } from "vitest";
import { putInPlace } from "./put-in-place.mjs";

const failing = (times, code = "EPERM") => {
  const move = async () => { if (move.calls++ < times) throw Object.assign(new Error(code), { code }); };
  move.calls = 0;
  return move;
};

it("tries again while another program has the file open", async () => {
  const move = failing(3);
  expect([await putInPlace("a", "b", () => true, move), move.calls]).toEqual([true, 4]);
});

it("gives up after about a second, and at once for any other reason", async () => {
  await expect(putInPlace("a", "b", () => true, failing(99))).rejects.toThrow("EPERM");
  const move = failing(1, "ENOSPC");
  await expect(putInPlace("a", "b", () => true, move)).rejects.toThrow("ENOSPC");
  expect(move.calls).toBe(1);
});

it("doesn't write over what someone else has changed meanwhile", async () => {
  const move = failing(1);
  expect([await putInPlace("a", "b", async () => false, move), move.calls]).toEqual([false, 1]);
});
