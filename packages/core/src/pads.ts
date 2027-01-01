/** What is needed of a `Gamepad` of the browser. */
export interface Pad { readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[]; readonly axes: readonly number[] }

/** In the order of the browser's standard form. They are named by their place, because each maker has other letters on them. */
const BUTTONS = ["PadSouth", "PadEast", "PadWest", "PadNorth", "PadL1", "PadR1", "PadL2", "PadR2", "PadSelect", "PadStart", "PadL3", "PadR3", "PadUp", "PadDown", "PadLeft", "PadRight"];
/** A stick counts from the first, and until it is back below the second, so that it doesn't flicker at the edge. */
const OUT = 0.5, BACK = 0.4;
/** Half a step between eight directions, so each of them is equally wide. */
const ASIDE = Math.sin(Math.PI / 8);

/** All codes that are held on these gamepads: buttons, and where the sticks point. `before` is what was held until now. */
export function heldOn(pads: readonly (Pad | null)[], before: ReadonlySet<string> = new Set()): Set<string> {
  const held = new Set<string>();
  for (const pad of pads) {
    if (!pad) continue;
    BUTTONS.forEach((code, i) => { const button = pad.buttons[i]; if (button && (button.pressed || button.value > 0.5)) held.add(code); });
    ["Stick", "Stick2"].forEach((stick, i) => {
      const x = pad.axes[i * 2] ?? 0, y = pad.axes[i * 2 + 1] ?? 0, far = Math.hypot(x, y), out = ["Up", "Down", "Left", "Right"].some((way) => before.has(stick + way));
      if (far < (out ? BACK : OUT)) return;
      if (y < -far * ASIDE) held.add(`${stick}Up`);
      if (y > far * ASIDE) held.add(`${stick}Down`);
      if (x < -far * ASIDE) held.add(`${stick}Left`);
      if (x > far * ASIDE) held.add(`${stick}Right`);
    });
  }
  return held;
}

/** The gamepads that the browser knows. It only tells of one after a button of it was pressed. A page can forbid them to a frame, and then there are none. */
export function gamepads(): readonly (Pad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}
