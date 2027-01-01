import { walkingKeys, type Codes, type KeyBindings } from "@lasse-engine/core";

/** The keys a game has if it doesn't choose its own: walking, using what is in front of you, and going back, also on a gamepad. In the workspace Escape also gives the keys back to the page. */
export const defaultKeys = {
  up: [...walkingKeys.up, "PadUp", "StickUp"], down: [...walkingKeys.down, "PadDown", "StickDown"], left: [...walkingKeys.left, "PadLeft", "StickLeft"], right: [...walkingKeys.right, "PadRight", "StickRight"],
  use: ["KeyE", "Enter", "Space", "PadSouth"], cancel: ["Escape", "KeyX", "Backspace", "PadEast"],
} as const satisfies KeyBindings<string>;

/** The usual keys for what a game has, where they are known. */
export const usualFor = (actions: readonly string[] = Object.keys(defaultKeys)): Codes => Object.fromEntries(actions.map((action) => [action, (defaultKeys as Codes)[action] ?? []]));
