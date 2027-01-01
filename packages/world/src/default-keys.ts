import { walkingKeys, type KeyBindings } from "@lasse-engine/core";

/** The keys a game has if it doesn't choose its own: walking, using what is in front of you, and going back. In the workspace Escape also gives the keys back to the page. */
export const defaultKeys = { ...walkingKeys, use: ["KeyE", "Enter", "Space"], cancel: ["Escape", "KeyX", "Backspace"] } as const satisfies KeyBindings<string>;
