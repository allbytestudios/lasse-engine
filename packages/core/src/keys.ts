import { Emitter } from "./events";
import type { Point } from "./input";
import { deviceOf, KeyMap, type Device } from "./key-map";
import { heldOn, type Pad } from "./pads";

/** The keys that do each thing, such as `{ up: ["ArrowUp", "KeyW"] }`. The names are `KeyboardEvent.code`, so WASD keeps its place on every keyboard. `MouseLeft`, `MouseMiddle` and `MouseRight` are the buttons of the mouse, and names such as `PadSouth` and `StickUp` are on a gamepad (`pads.ts`). */
export type KeyBindings<Action extends string> = Record<Action, readonly string[]>;

export const walkingKeys = {
  up: ["ArrowUp", "KeyW"],
  down: ["ArrowDown", "KeyS"],
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
} as const satisfies KeyBindings<string>;

/** A key let go in another window, in another tab or while a menu is open sends no `keyup` here, and would stay held for good. */
const LEAVING = ["blur", "contextmenu", "visibilitychange", "pagehide"];
/** Some phones forget to say that a finger was lifted. When the last one leaves the screen, none can be left. */
const LIFTING = ["touchend", "touchcancel"];
const POINTING = ["pointerdown", "pointermove"];
const BUTTONS = ["MouseLeft", "MouseMiddle", "MouseRight"];

/** Which actions are held down right now, and a `press` event when one starts. */
export class KeyInput<Action extends string> extends Emitter<{ press: Action; /** A key or button went down while `catching`. */ code: string }> {
  private readonly held = new Set<string>();
  /** What is held on the gamepads, also when it does nothing. */
  private pads: ReadonlySet<string> = new Set();
  /** What each finger on the controls of a touch screen holds. */
  private readonly fingers = new Map<string, readonly string[]>();
  private picture?: EventTarget;
  private browserMenu: boolean | undefined;
  /** While it is, keys and buttons do nothing but say their `code`, for a player who chooses one. The mouse goes on as always. */
  catching = false;
  /** What was used last. */
  device: Device = "keyboard";
  readonly map: KeyMap;

  constructor(
    private readonly target: EventTarget,
    bindings: KeyBindings<Action> | KeyMap,
  ) {
    super();
    this.map = bindings instanceof KeyMap ? bindings : new KeyMap(bindings);
    target.addEventListener("keydown", this.onDown);
    target.addEventListener("keyup", this.onUp);
    target.addEventListener("mouseup", this.onButtonUp);
    for (const what of POINTING) target.addEventListener(what, this.onPointer);
    for (const what of LEAVING) target.addEventListener(what, this.onLeaving);
    for (const what of LIFTING) target.addEventListener(what, this.onLifted);
  }

  /** Everything that has a key. */
  get actions(): Action[] { return this.map.actions as Action[]; }

  isDown(action: Action): boolean {
    // A script can ask for something that this game has no key for.
    return this.map.codes(action).some((code) => this.held.has(code)) || [...this.fingers.values()].some((actions) => actions.includes(action));
  }

  /**
   * Mouse buttons only count when they go down on the game's picture, so the rest of the page works as always. With `browserMenu` false, a right-click there doesn't open
   * the browser's menu. One click is one thing: where `isTap` says that there is something to tap, the left button isn't a key, and `wasKey` says whether it was.
   */
  watchMouse(picture: EventTarget, browserMenu?: boolean, isTap: (event: MouseEvent) => boolean = () => false): void {
    this.isTap = isTap;
    this.picture = picture;
    this.browserMenu = browserMenu;
    picture.addEventListener("mousedown", this.onButtonDown);
    picture.addEventListener("contextmenu", this.onMenu);
  }

  private isTap: (event: MouseEvent) => boolean = () => false;
  private clicked = false;
  /** Whether the last click on the picture counted as a key, so that it isn't a tap too. It says so once. */
  get wasKey(): boolean {
    const was = this.clicked;
    this.clicked = false;
    return was;
  }

  /** Gamepads don't say when something is pressed, so they have to be asked before each step. They only count while the page with the game has the focus, as the keys do. */
  askPads(pads: readonly (Pad | null)[], hasFocus: boolean): void {
    const before = this.pads, now = heldOn(pads, before);
    this.pads = now;
    for (const code of before) if (!now.has(code)) this.held.delete(code);
    if (hasFocus) for (const code of now) if (!before.has(code)) this.goesDown(code);
  }

  /** A finger holds these actions from now on. With `moves` it is one that was there already, so one that was let go by leaving the page stays so until it is lifted. Without actions it is in the middle. */
  touch(finger: string, actions: readonly string[], { moves = false, lifted = false }: { moves?: boolean; lifted?: boolean } = {}): void {
    const before = this.fingers.get(finger);
    if (lifted) return void this.fingers.delete(finger);
    if (this.catching || (moves && !before)) return;
    this.device = "touch";
    this.fingers.set(finger, actions);
    for (const action of actions) if (!before?.includes(action)) this.emit("press", action as Action);
  }

  /** Lets go of everything. */
  readonly release = (): void => {
    this.held.clear();
    this.fingers.clear();
  };

  destroy(): void {
    this.target.removeEventListener("keydown", this.onDown);
    this.target.removeEventListener("keyup", this.onUp);
    this.target.removeEventListener("mouseup", this.onButtonUp);
    for (const what of POINTING) this.target.removeEventListener(what, this.onPointer);
    for (const what of LEAVING) this.target.removeEventListener(what, this.onLeaving);
    for (const what of LIFTING) this.target.removeEventListener(what, this.onLifted);
    this.picture?.removeEventListener("mousedown", this.onButtonDown);
    this.picture?.removeEventListener("contextmenu", this.onMenu);
    this.release();
    this.clear();
  }

  private readonly onDown = (event: Event): void => {
    const { code, repeat, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
    if (ctrlKey || metaKey || altKey) return;
    // Otherwise the arrow keys also scroll the page.
    if (this.catching || this.uses(code)) event.preventDefault();
    if (!repeat) this.goesDown(code);
  };

  private goesDown(code: string): void {
    this.device = deviceOf(code);
    if (this.catching && !BUTTONS.includes(code)) return this.emit("code", code);
    const actions = this.map.usedBy(code) as Action[];
    if (actions.length === 0 || this.held.has(code)) return;
    this.held.add(code);
    for (const action of actions) this.emit("press", action);
  }

  private uses(code: string): boolean { return this.map.usedBy(code).length > 0; }

  private readonly onPointer = (event: Event): void => void (this.device = (event as PointerEvent).pointerType === "touch" ? "touch" : "keyboard");

  private readonly onButtonDown = (event: Event): void => {
    const code = BUTTONS[(event as MouseEvent).button];
    if (code === "MouseLeft") {
      this.clicked = this.uses(code) && !this.catching && !this.isTap(event as MouseEvent);
      if (!this.clicked) return;
    }
    if (code === undefined || !this.uses(code)) return;
    // Otherwise the page starts to scroll along with the mouse. The other buttons also give the page the focus, so they keep what they do.
    if (code === "MouseMiddle") event.preventDefault();
    const { device } = this;
    this.goesDown(code);
    // After a tap, the browser also tells of a mouse that isn't there.
    if (device === "touch") this.device = device;
  };

  private readonly onLifted = (event: Event): void => { if ((event as TouchEvent).touches.length === 0) this.fingers.clear(); };

  private readonly onButtonUp = (event: Event): void => void this.held.delete(BUTTONS[(event as MouseEvent).button] ?? "");

  private readonly onMenu = (event: Event): void => {
    if (!(this.browserMenu ?? !this.uses("MouseRight"))) event.preventDefault();
  };

  private readonly onLeaving = (event: Event): void => {
    // No menu opened, so every key is still seen.
    if (event.type === "contextmenu" && event.defaultPrevented) return;
    this.release();
  };

  private readonly onUp = (event: Event): void => void this.held.delete((event as KeyboardEvent).code);
}

/** Where the held keys point: -1, 0 or 1 each way. Opposite keys cancel out. y grows downward. */
export function heldDirection(keys: Pick<KeyInput<"up" | "down" | "left" | "right">, "isDown">): Point {
  return {
    x: Number(keys.isDown("right")) - Number(keys.isDown("left")),
    y: Number(keys.isDown("down")) - Number(keys.isDown("up")),
  };
}
