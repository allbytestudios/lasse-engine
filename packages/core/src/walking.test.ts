import { describe, expect, it } from "vitest";
import { directionOf, isFacing } from "./direction";
import { heldDirection, KeyInput, walkingKeys } from "./keys";

it("knows what is in front of someone", () => {
  const at = { x: 0, y: 0 };
  expect(isFacing(at, "up", { x: 0, y: -10 })).toBe(true);
  expect(isFacing(at, "up", { x: 10, y: -10 })).toBe(true);
  expect(isFacing(at, "up", { x: 10, y: 0 })).toBe(false);
  expect(isFacing(at, "downLeft", { x: -10, y: 10 })).toBe(true);
  expect(isFacing(at, "down", { x: 0, y: -10 })).toBe(false);
});

it("finds the nearest of eight directions", () => {
  expect(directionOf({ x: 0, y: -1 })).toBe("up");
  expect(directionOf({ x: -1, y: 1 })).toBe("downLeft");
  expect(directionOf({ x: 10, y: 1 })).toBe("right");
  expect(directionOf({ x: -10, y: -1 })).toBe("left");
  expect(directionOf({ x: 0, y: 0 })).toBeUndefined();
});

describe("KeyInput", () => {
  const setup = () => {
    const target = new EventTarget();
    const keys = new KeyInput(target, walkingKeys);
    const send = (type: string, code = "", more = {}) => {
      const event = Object.assign(new Event(type, { cancelable: true }), { code, ...more });
      target.dispatchEvent(event);
      return event;
    };
    return { keys, send };
  };

  it("points where the held keys point, and opposite keys cancel out", () => {
    const { keys, send } = setup();
    send("keydown", "KeyD");
    send("keydown", "ArrowUp");
    expect(heldDirection(keys)).toEqual({ x: 1, y: -1 });
    send("keydown", "KeyA");
    expect(heldDirection(keys)).toEqual({ x: 0, y: -1 });
  });

  it("stays held while one of two keys for the same thing is down", () => {
    const { keys, send } = setup();
    send("keydown", "KeyW");
    send("keydown", "ArrowUp");
    send("keyup", "KeyW");
    expect(keys.isDown("up")).toBe(true);
    send("keyup", "ArrowUp");
    expect(keys.isDown("up")).toBe(false);
  });

  it("reports a press once, and leaves shortcuts and other keys to the browser", () => {
    const { keys, send } = setup();
    const pressed: string[] = [];
    keys.on("press", (action) => pressed.push(action));
    expect(send("keydown", "KeyS").defaultPrevented).toBe(true);
    send("keydown", "KeyS", { repeat: true });
    expect(send("keydown", "KeyA", { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(send("keydown", "F5").defaultPrevented).toBe(false);
    expect(pressed).toEqual(["down"]);
  });

  it("lets go of everything when the window loses focus or a menu opens", () => {
    const { keys, send } = setup();
    for (const what of ["blur", "contextmenu", "visibilitychange"]) {
      send("keydown", "KeyS");
      expect(keys.isDown("down")).toBe(true);
      send(what);
      expect(keys.isDown("down")).toBe(false);
    }
  });

  describe("with the mouse", () => {
    const mouse = (browserMenu?: boolean, run = ["ShiftLeft", "MouseRight"]) => {
      const page = new EventTarget(), picture = new EventTarget();
      const keys = new KeyInput(page, { run, down: ["KeyS"] });
      keys.watchMouse(picture, browserMenu);
      const send = (type: string, more = {}, on = picture) => {
        const event = Object.assign(new Event(type, { cancelable: true }), more);
        on.dispatchEvent(event);
        // As in a page, where the picture is inside the window.
        if (on === picture) page.dispatchEvent(event);
        return event;
      };
      return { keys, page, send };
    };

    it("holds a button that went down on the picture, also when it is let go elsewhere", () => {
      const { keys, page, send } = mouse();
      send("mousedown", { button: 2 }, page);
      expect(keys.isDown("run")).toBe(false);
      send("mousedown", { button: 0 });
      expect(keys.isDown("run")).toBe(false);
      send("mousedown", { button: 2 });
      expect(keys.isDown("run")).toBe(true);
      send("mouseup", { button: 2 }, page);
      expect(keys.isDown("run")).toBe(false);
    });

    it("is a key or a tap, and never both", () => {
      const page = new EventTarget(), picture = new EventTarget(), keys = new KeyInput(page, { use: ["MouseLeft"] }), heard: string[] = [];
      let button = true;
      keys.on("press", (action) => heard.push(action));
      keys.watchMouse(picture, undefined, () => button);
      const click = () => { picture.dispatchEvent(Object.assign(new Event("mousedown"), { button: 0 })); page.dispatchEvent(Object.assign(new Event("mouseup"), { button: 0 })); return keys.wasKey; };
      expect([click(), heard]).toEqual([false, []]);
      // Whatever opens now under the mouse doesn't get the same click.
      button = false;
      expect([click(), heard, keys.wasKey]).toEqual([true, ["use"], false]);
    });

    it("keeps the browser's menu closed when the game uses the right button, or wants that", () => {
      const { keys, send } = mouse();
      send("keydown", { code: "KeyS" });
      send("mousedown", { button: 2 });
      expect(send("contextmenu").defaultPrevented).toBe(true);
      expect([keys.isDown("run"), keys.isDown("down")]).toEqual([true, true]);
      expect(mouse(undefined, ["ShiftLeft"]).send("contextmenu").defaultPrevented).toBe(false);
      expect(mouse(false, ["ShiftLeft"]).send("contextmenu").defaultPrevented).toBe(true);
      expect(mouse(true).send("contextmenu").defaultPrevented).toBe(false);
    });

    it("stops watching", () => {
      const { keys, send } = mouse();
      keys.destroy();
      send("mousedown", { button: 2 });
      expect(keys.isDown("run")).toBe(false);
      expect(send("contextmenu").defaultPrevented).toBe(false);
    });
  });

  it("has nothing held for something without a key", () => {
    const { keys } = setup();
    expect(keys.isDown("fly" as "up")).toBe(false);
  });
});
