import { expect, it } from "vitest";
import { KeyInput, walkingKeys } from "./keys";
import { KeyMap } from "./key-map";
import { heldOn, type Pad } from "./pads";

const pad = (pressed: number[] = [], ...axes: number[]): Pad => ({ buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })), axes });
const stick = (degrees: number, far = 1) => [...heldOn([pad([], Math.cos((degrees * Math.PI) / 180) * far, Math.sin((degrees * Math.PI) / 180) * far)])].sort();

it("reads buttons, and sticks in eight equally wide directions", () => {
  expect([...heldOn([null, pad([0, 12])])]).toEqual(["PadSouth", "PadUp"]);
  expect([stick(0), stick(20), stick(25), stick(65), stick(70), stick(-90), stick(180)]).toEqual([["StickRight"], ["StickRight"], ["StickDown", "StickRight"], ["StickDown", "StickRight"], ["StickDown"], ["StickUp"], ["StickLeft"]]);
  expect([stick(0, 0.45), [...heldOn([pad([], 0.45, 0)], new Set(["StickRight"]))], [...heldOn([pad([], 0.39, 0)], new Set(["StickRight"]))]]).toEqual([[], ["StickRight"], []]);
  expect([...heldOn([pad([], 0, 0, 0, 1)])]).toEqual(["Stick2Down"]);
});

const setup = () => {
  const target = new EventTarget(), map = new KeyMap({ ...walkingKeys, up: ["KeyW", "PadUp"], use: ["KeyE", "PadSouth"] }), keys = new KeyInput<string>(target, map), heard: string[] = [];
  keys.on("press", (action) => heard.push(action));
  keys.on("code", (code) => heard.push(`code ${code}`));
  const send = (type: string, more: object) => { const event = Object.assign(new Event(type, { cancelable: true }), more); target.dispatchEvent(event); return event; };
  return { map, keys, heard, send };
};

it("presses and holds what a gamepad does, only while the page has the focus", () => {
  const { keys, heard, send } = setup();
  keys.askPads([pad([12])], true);
  keys.askPads([pad([12])], true);
  expect([heard, keys.isDown("up"), keys.device]).toEqual([["up"], true, "pad"]);
  // Let go by leaving the page. A button that stays down doesn't begin again by itself.
  send("blur", {});
  keys.askPads([pad([12])], true);
  expect([heard, keys.isDown("up")]).toEqual([["up"], false]);
  keys.askPads([pad()], true);
  keys.askPads([pad([12])], false);
  keys.askPads([pad([12])], true);
  expect([heard, keys.isDown("up")]).toEqual([["up"], false]);
  send("pointermove", { pointerType: "touch" });
  expect(keys.device).toBe("touch");
  send("keydown", { code: "KeyQ" });
  expect(keys.device).toBe("keyboard");
});

it("uses other keys as soon as they are chosen, and says the next key instead of pressing it", () => {
  const { map, keys, heard, send } = setup();
  keys.catching = true;
  expect(send("keydown", { code: "KeyK" }).defaultPrevented).toBe(true);
  keys.askPads([pad([0])], true);
  expect([heard, keys.isDown("use")]).toEqual([["code KeyK", "code PadSouth"], false]);
  keys.catching = false;
  map.set("use", ["KeyK"]);
  send("keydown", { code: "KeyE" });
  // Still held from before: that doesn't count as pressed.
  send("keydown", { code: "KeyK", repeat: true });
  expect(heard.length).toBe(2);
  send("keydown", { code: "KeyK" });
  expect([heard.at(-1), keys.isDown("use")]).toEqual(["use", true]);
});

it("keeps what was chosen as plain data, and leaves out what doesn't fit", () => {
  const { map } = setup();
  map.set("use", ["KeyK", "KeyK", "KeyW"]);
  expect([map.usedBy("KeyW"), map.codes("use"), map.chosen]).toEqual([["up", "use"], ["KeyK", "KeyW"], { use: ["KeyK", "KeyW"] }]);
  expect(() => map.set("fly", [])).toThrow('there is no key for "fly"');
  const next = new KeyMap(map.usual, JSON.parse(JSON.stringify({ ...map.chosen, fly: ["KeyF"], up: "KeyU", down: [3] })));
  expect(next.chosen).toEqual({ use: ["KeyK", "KeyW"] });
  next.set("use", ["KeyE", "PadSouth"]);
  expect(next.chosen).toEqual({});
  expect(new KeyMap(map.usual, null).chosen).toEqual({});
});

it("holds what fingers are on, several at once, and lets go like keys", () => {
  const { keys, heard, send } = setup(), down = () => ["left", "right", "use"].filter((action) => keys.isDown(action));
  keys.touch("a", ["left"]);
  keys.touch("b", ["use"]);
  keys.touch("a", ["left"], { moves: true });
  expect([heard, down(), keys.device]).toEqual([["left", "use"], ["left", "use"], "touch"]);
  // Sliding to the other side presses that one, and the other finger stays.
  keys.touch("a", ["right"], { moves: true });
  expect([heard, down()]).toEqual([["left", "use", "right"], ["right", "use"]]);
  keys.touch("b", [], { lifted: true });
  expect(down()).toEqual(["right"]);
  // Leaving the page lets go. A finger that is still there has to be lifted first.
  send("blur", {});
  keys.touch("a", ["left"], { moves: true });
  expect([heard.length, down()]).toEqual([3, []]);
  keys.touch("a", [], { lifted: true });
  keys.touch("a", ["left"]);
  expect([heard.length, down()]).toEqual([4, ["left"]]);
  // The browser forgot to say that it was lifted.
  send("touchend", { touches: [{}] });
  expect(down()).toEqual(["left"]);
  send("touchend", { touches: [] });
  expect(down()).toEqual([]);
});
