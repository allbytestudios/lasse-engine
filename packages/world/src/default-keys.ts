import { walkingKeys, type KeyBindings } from "@lasse-engine/core";

/** The keys a game has if it doesn't choose its own: walking, and using what is in front of you. */
export const defaultKeys = { ...walkingKeys, use: ["KeyE", "Enter", "Space"] } as const satisfies KeyBindings<string>;
