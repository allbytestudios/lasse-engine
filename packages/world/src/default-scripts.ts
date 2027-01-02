import { ControlsPage } from "./controls-page";
import { Menu } from "./menu";
import { OptionsPage } from "./options-page";
import type { Scripts } from "./script";
import { Walk } from "./walk";

/** What every game has without adding it. */
export const defaultScripts: Scripts = { Walk, Menu, ControlsPage, OptionsPage };
