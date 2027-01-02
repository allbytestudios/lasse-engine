import { AnimatedSprite, Area, Backdrop, Sprite, type AnyNode } from "./nodes";
import { Particles } from "./particles";
import type { World } from "./world";

/** A picture in the room. */
export interface Seen {
  /** Its name, with the names of what it is in: `things/chest/picture`. */
  node: string;
  /** The animation it plays, or its sheet and cell. A text is in quotes, a bar is `12 of 20`, and a button is `button "Attack"`, with `, off` when it can't be tapped. */
  shows: string;
  /** Where its feet are in the room, rounded. */
  x: number;
  y: number;
  /** How many times its own size it is drawn, in a room with depth (`Ground`). Without it, nothing makes it smaller there. */
  size?: number;
  /** Whether its feet are on the screen. A large picture can still be partly there when they aren't. */
  onScreen: boolean;
}

/** What can be read of a conversation. */
export interface Says {
  who?: string;
  /** Only the part that has appeared. */
  text: string;
  /** Whether that is all of this line. */
  whole: boolean;
  /** What the player can answer now, and which of these is chosen. */
  choices?: readonly string[];
  chosen?: number;
}

/** What someone who plays could see now, without backdrops. It is always one whole moment of the game. */
export interface Look {
  step: number;
  /** Seconds of the game. */
  time: number;
  room: string;
  /** While the room changes, nothing can be done, and `sees` is empty. */
  ready: boolean;
  /** Who the keys belong to now: `player`, `talk`, `story`, `loading`, or something of the game's own, such as `fight`. */
  keys: string;
  player?: { x: number; y: number; size?: number };
  sees: Seen[];
  /** The conversation that is open. Until it is over, keys only work for it. */
  says?: Says;
  /** The menu that is open. The keys only work for it. */
  menu?: { menu: string; items: { button: string; name: string; on: boolean; chosen: boolean }[] };
  /** The game waits for any key or button, such as for a player who chooses one. */
  asksForKey?: true;
  /** The music, and what goes on in the room, such as wind. Only what is loud enough to hear. */
  hears: string[];
}

/** What only the inside of the game knows: all nodes, also hidden ones, with the settings of their scripts. It is for finding mistakes, not for playing. */
export interface Inside {
  node: string;
  kind: string;
  x: number;
  y: number;
  visible: boolean;
  /** For an area: who is in it. */
  visitors?: string[];
  scripts?: Record<string, Record<string, unknown>>;
}

const round = (value: number) => Math.round(value * 10) / 10 + 0;

/** How much smaller the ground makes it, or what it is in. */
function sizeOf(node: AnyNode): { size?: number } {
  for (let one: AnyNode | undefined = node; one; one = one.parent) if (one.depth !== 1) return { size: Math.round(one.depth * 100) / 100 };
  return {};
}

/** All nodes. `near` leaves out backdrops, because nobody can go there. */
function* all(node: AnyNode, path = "", visible = true, near = false): Generator<{ node: AnyNode; path: string; visible: boolean }> {
  // What flies there is one thing, and not hundreds.
  if (node instanceof Particles) return;
  for (const child of node.children) {
    if (near && child instanceof Backdrop) continue;
    const here = { node: child, path: path + child.name, visible: visible && child.visible };
    yield here;
    yield* all(child, `${here.path}/`, here.visible, near);
  }
}

/** Its name, with the names of what it is in. The root isn't one of them. */
export const pathOf = ({ parent, name }: AnyNode): string => (parent?.parent ? `${pathOf(parent)}/${name}` : name);

export function lookAt(world: World): Look {
  const { room, steps: step, time, player, view: middle, ready, screen } = world, { zoom } = middle;
  const look: Look = { step, time: Math.round(time * 1000) / 1000, room, ready, keys: world.keysOf, sees: [], hears: world.sound.music ? [world.sound.music.sound] : [] };
  if (player) {
    const { x, y } = player.worldPosition;
    look.player = { x: round(x), y: round(y), ...sizeOf(player) };
  }
  if (!ready) return look;
  const { now } = world.talk;
  if (now) {
    const { line: { who }, text, whole, choices, chosen } = now;
    look.says = { ...(who !== undefined && { who }), text, whole, ...(choices.length > 0 && { choices, chosen }) };
  }
  const { menu } = world;
  if (menu) look.menu = { menu: pathOf(menu.node), items: menu.buttons.map((button) => ({ button: button.label, name: button.name, on: button.enabled, chosen: button === menu.chosen })) };
  if (world.asksForKey) look.asksForKey = true;
  look.hears.push(...world.sound.around.filter(({ volume }) => volume >= 0.01).map(({ sound }) => sound));
  for (const { node, path, visible } of all(world.root, "", true, true)) {
    if (!visible || node.alpha === 0 || !(node instanceof Sprite) || !node.sheet) continue;
    const { x, y } = node.worldPosition;
    const shows = node instanceof AnimatedSprite && node.animation ? node.animation : `${node.sheet} ${node.cell}`;
    const onScreen = Math.abs(x - middle.x) * zoom <= screen.width / 2 && Math.abs(y - middle.y) * zoom <= screen.height / 2;
    look.sees.push({ node: path, shows, x: round(x), y: round(y), ...sizeOf(node), onScreen });
  }
  for (const { node, x, y } of world.interface) {
    const onScreen = Math.abs(x - middle.x) * zoom <= screen.width / 2 && Math.abs(y - middle.y) * zoom <= screen.height / 2;
    look.sees.push({ node: pathOf(node), shows: node.says, x: round(x), y: round(y), onScreen });
  }
  return look;
}

export function lookInside(world: World): Inside[] {
  const paths = new Map<AnyNode, string>([...all(world.root)].map(({ node, path }) => [node, path]));
  return [...all(world.root)].map(({ node, path, visible }) => {
    const { x, y } = node.worldPosition;
    const settings = node.scripts.map((script) => [world.scriptName(script), Object.fromEntries(Object.entries(script).filter(([, value]) => ["number", "string", "boolean"].includes(typeof value)))] as const);
    return {
      node: path, kind: node.kind, x: round(x), y: round(y), visible,
      ...(node instanceof Area && { visitors: [...node.visitors].map((who) => paths.get(who) ?? who.name) }),
      ...(settings.length > 0 && { scripts: Object.fromEntries(settings) }),
    };
  });
}
