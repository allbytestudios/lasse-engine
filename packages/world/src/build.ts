// Makes the nodes that a scene file describes.
import { FileError, list, named, number, object, only, point, text, wholeNumber, yesNo, type NodeFile, type Values } from "./files";
import { Arrow, Dial, Grid, Polygon, type Square, type SquareKind } from "./board";
import { Ground, type GroundCorner } from "./ground";
import { Particles, type Range } from "./particles";
import { Bar, Box, Button, Check, Slider, Text, type Align, type Frame } from "./interface";
import { AnimatedSprite, Area, Backdrop, Camera, Character, Node, Shape, Solid, Sound, Sprite, type AnyNode } from "./nodes";
import type { AnyScript } from "./script";
import type { World } from "./world";

/** The kinds a scene file can use. */
export const kinds = { Node, Sprite, AnimatedSprite, Shape, Solid, Character, Area, Camera, Backdrop, Sound, Ground, Text, Bar, Box, Button, Slider, Check, Grid, Arrow, Dial, Polygon, Particles };

/** Where someone can look up a mistake, and which scenes this one is in. */
interface Place {
  where: string;
  scenes: readonly string[];
}

/** `parent` is the world itself for its first scene. */
export function buildScene(world: World, name: string, parent: AnyNode | World, scenes: readonly string[] = []): AnyNode {
  if (scenes.includes(name)) throw new FileError(name, `this scene is inside itself: ${[...scenes, name].join(" in ")}`);
  const file = object(named(world.project.scenes, name, "scene", scenes.at(-1) ?? "start"), name);
  const node = build(world, { name: lastPart(name), ...file }, parent, { where: name, scenes: [...scenes, name] });
  if (parent !== world) world.markPlaced(node, name);
  return node;
}

/** Puts one node of a scene file in a scene that is already there. */
export const buildNode = (world: World, file: NodeFile, parent: AnyNode): AnyNode => build(world, file, parent, { where: String(file.name ?? file.scene ?? file.kind), scenes: [] });

function build(world: World, file: NodeFile, parent: AnyNode | World, { where, scenes }: Place): AnyNode {
  const inner = file.scene === undefined ? undefined : text(file.scene, `${where}, scene`);
  if (inner !== undefined && (file.kind !== undefined || file.children !== undefined)) {
    throw new FileError(where, `it is the scene "${inner}", so its kind and children are in that file`);
  }
  const kind = inner === undefined ? text(file.kind ?? "Node", `${where}, kind`) : "";
  const name = text(file.name ?? (inner === undefined ? kind : lastPart(inner)), `${where}, name`);
  if (name === "" || name.includes("/")) throw new FileError(where, `a name can't be empty or have a / in it: "${name}"`);
  const node = inner === undefined ? new (named(kinds, kind, "kind", where))(parent, name) : renamed(buildScene(world, inner, parent, scenes), name);
  if (node instanceof Shape && !(parent instanceof Solid || parent instanceof Character || parent instanceof Area)) {
    throw new FileError(where, "a Shape has to be in a Solid, a Character or an Area");
  }
  setProperties(world, node, file, where);
  node.file = file;

  if (file.children !== undefined) {
    const names = new Set<string>();
    for (const [i, value] of list(file.children, `${where}, children`).entries()) {
      const child = object(value, `${where}, child ${i + 1}`) as NodeFile;
      const label = String(child.name ?? child.scene ?? child.kind ?? i + 1);
      const made = build(world, child, node, { where: `${where} › ${label}`, scenes });
      // Two shapes may both be called "Shape", but a name that someone chose has to mean one thing.
      if (child.name !== undefined && names.has(made.name)) throw new FileError(where, `two of its children are called "${made.name}"`);
      names.add(made.name);
    }
  }
  if (node instanceof Character && !node.children.some((child) => child instanceof Shape && child.round)) {
    throw new FileError(where, "a Character needs a Shape with a circle, for its feet");
  }
  for (const [script, settings] of Object.entries(object(file.scripts ?? {}, `${where}, scripts`))) {
    attach(world, node, script, object(settings, `${where}, ${script}`), `${where}, ${script}`);
  }
  if (file.states !== undefined) world.states.add(node, file.states, where);
  return node;
}

/** Changes a node that is there, with the same properties and checks as in a scene file. */
export function changeNode(world: World, node: AnyNode, values: Values, where: string): void {
  const { scripts = {}, ...properties } = values;
  for (const name of ["name", "kind", "scene", "children", "states"]) if (name in properties) throw new FileError(where, `its ${name} can't be changed`);
  const settings = Object.entries(object(scripts, `${where}, scripts`));
  for (const [name] of settings) {
    const kind = named(world.scripts, name, "script", where);
    if (!node.scripts.some((script) => script instanceof kind)) throw new FileError(where, `it has no script ${name}`);
  }
  // With `scene`, nothing that every file needs is missing.
  setProperties(world, node, { ...properties, scene: "" } as NodeFile, where);
  for (const [name, value] of settings) attach(world, node, name, object(value, `${where}, ${name}`), `${where}, ${name}`);
}

/** What can be set on a scene from outside, and how it is now: the settings of the scripts on its first node. Two scripts with the same one have their name before it, such as `Walk.speed`. */
export function settingsOf(world: World, top: AnyNode): Map<string, { script: AnyScript; field: string; value: unknown }> {
  // The engine has a script of its own there, for events.
  const all = top.scripts.filter((script) => script !== world.stage).flatMap((script) => fieldsOf(script).map((field) => ({ script, field, value: (script as unknown as Values)[field] })));
  return new Map(all.map((one) => [all.filter(({ field }) => field === one.field).length > 1 ? `${world.scriptName(one.script)}.${one.field}` : one.field, one]));
}

export function applySettings(world: World, top: AnyNode, settings: Values, where: string): void {
  const known = settingsOf(world, top);
  for (const [name, value] of Object.entries(settings)) {
    const found = known.get(name);
    if (!found) throw new FileError(where, `there is no "${name}". ${known.size === 0 ? "The first node of this scene has no script with settings" : `There is ${[...known.keys()].map((one) => `"${one}"`).join(", ")}`}`);
    assign(found.script, found.field, value, `${where}, ${name}`);
  }
}

/** The fields of a script that count as settings: numbers, texts, yes or no, and arrays. An array that holds something alive, such as nodes, is the script's own business: no file could have it. */
export const fieldsOf = (script: AnyScript) => Object.entries(script).filter(([key, value]) => key !== "node" && key !== "world" && (isSimple(value) || (Array.isArray(value) && isData(value)))).map(([key]) => key);

const isSimple = (value: unknown) => ["number", "string", "boolean"].includes(typeof value);
/** Nothing in a file is nested this deep, but something that holds itself never ends. */
const DEEPEST = 20;
function isData(value: unknown, depth = 0): boolean {
  if (isSimple(value) || value === null || value === undefined) return true;
  if (typeof value !== "object" || depth > DEEPEST) return false;
  if (Array.isArray(value)) return value.every((one) => isData(one, depth + 1));
  const kind: unknown = Object.getPrototypeOf(value);
  return (kind === Object.prototype || kind === null) && Object.values(value).every((one) => isData(one, depth + 1));
}

function assign(script: AnyScript, field: string, value: unknown, where: string): void {
  const before = (script as unknown as Values)[field];
  if (typeof before !== typeof value || Array.isArray(before) !== Array.isArray(value)) throw new FileError(where, `expected something like ${JSON.stringify(before)}, not ${JSON.stringify(value)}`);
  (script as unknown as Values)[field] = value;
}

/** Scenes in folders, such as `animals/bear`, give a node the name `bear`. */
const lastPart = (scene: string) => scene.slice(scene.lastIndexOf("/") + 1);

function renamed(node: AnyNode, name: string): AnyNode {
  return Object.assign(node, { name });
}

/** Attaches a script, or changes the settings of one that the inner scene attached. */
function attach(world: World, node: AnyNode, name: string, settings: Values, where: string): void {
  const kind = named(world.scripts, name, "script", where);
  const known = node.scripts.find((script) => script instanceof kind);
  const script: AnyScript = known ?? new kind();
  only(settings, fieldsOf(script), where);
  for (const [key, value] of Object.entries(settings)) assign(script, key, value, `${where}, ${key}`);
  if (!known) world.attach(node, script);
}

function frame(value: unknown, where: string): Frame {
  const { image, edge = 0, color, ...more } = object(value, where);
  only(more, [], where);
  return { image: text(image, `${where}, image`), edge: wholeNumber(edge, `${where}, edge`, 0), ...(color !== undefined && { color: text(color, `${where}, color`) }) };
}

function square(value: unknown, where: string): Square {
  const [column, row, ...more] = list(value, where);
  if (row === undefined || more.length > 0) throw new FileError(where, "expected [column, row]");
  return [wholeNumber(column, where, 0), wholeNumber(row, where, 0)];
}

function squareKinds(value: unknown, where: string): Record<string, SquareKind> {
  return Object.fromEntries(Object.entries(object(value, where)).map(([sign, one]) => {
    const at = `${where}, "${sign}"`, { name, blocks, hides, cost, fill, ...more } = object(one, at);
    only(more, [], at);
    return [sign, {
      ...(name !== undefined && { name: text(name, at) }), ...(blocks !== undefined && { blocks: yesNo(blocks, at) }), ...(hides !== undefined && { hides: yesNo(hides, at) }),
      ...(cost !== undefined && { cost: number(cost, at) }), ...(fill !== undefined && { fill: text(fill, at) }),
    }];
  }));
}

const everyNode = ["kind", "scene", "name", "children", "scripts", "uses", "states", "x", "y", "scale", "turn", "alpha", "visible", "sorted"];

function setProperties(world: World, node: AnyNode, file: NodeFile, where: string): void {
  const known = [...everyNode];
  /** Reads a property if it is there. */
  const set = <T>(key: string, read: (value: unknown, where: string) => T, use: (value: T) => void) => {
    known.push(key);
    if (file[key] === undefined) return;
    const place = `${where}, ${key}`;
    const value = read(file[key], place);
    try {
      use(value);
    } catch (error) {
      throw error instanceof FileError ? error : new FileError(place, (error as Error).message);
    }
  };
  const names = (value: unknown, place: string) => list(value, place).map((name) => text(name, place));

  if (file.uses !== undefined) for (const sheet of names(file.uses, `${where}, uses`)) named(world.project.sheets, sheet, "sheet", `${where}, uses`);
  set("x", number, (value) => (node.x = value));
  set("y", number, (value) => (node.y = value));
  set("scale", number, (value) => (node.scale = value));
  set("turn", number, (value) => (node.turn = value));
  set("alpha", (value, place) => {
    const alpha = number(value, place);
    if (alpha < 0 || alpha > 1) throw new FileError(place, `it has to be from 0 to 1, not ${alpha}`);
    return alpha;
  }, (value) => (node.alpha = value));
  set("visible", yesNo, (value) => (node.visible = value));
  set("sorted", yesNo, (value) => (node.sorted = value));
  const { parent } = node;
  if (parent instanceof Grid) {
    const size = file.size === undefined ? undefined : square(file.size, `${where}, size`);
    if (size && file.square === undefined) throw new FileError(where, "a size needs a square");
    known.push("size");
    set("square", square, (value) => parent.put(node, value, { ...(size && { size }) }));
  }
  if (node instanceof Grid) {
    set("columns", number, (value) => (node.columns = value));
    set("rows", number, (value) => (node.rows = value));
    if (file.squares !== undefined && (file.columns ?? file.rows) !== undefined) throw new FileError(where, "`squares` says how many columns and rows there are, so it can't have both");
    set("side", number, (value) => (node.side = value));
    set("form", text, (value) => (node.form = value as Grid["form"]));
    set("cell", point, ({ x, y }) => (node.cell = [x, y]));
    set("corners", (value, place) => list(value, place).map((corner) => point(corner, place)), (value) => (node.corners = value));
    set("kinds", squareKinds, (value) => (node.kinds = value));
    set("squares", names, (value) => (node.squares = value));
    set("keys", yesNo, (value) => (node.keys = value));
    set("choices", (value, place) => list(value, place).map((one) => square(one, place)), (value) => (node.choices = value));
  }
  if (node instanceof Arrow) {
    set("from", point, (value) => (node.from = value));
    set("to", point, (value) => (node.to = value));
    set("gap", number, (value) => (node.gap = value));
  }
  if (node instanceof Dial) {
    set("parts", number, (value) => (node.parts = value));
    set("filled", number, (value) => (node.filled = value));
  }
  set("onGround", yesNo, (value) => (node.onGround = value));
  if (node instanceof Ground) {
    const corner = (value: unknown, place: string): GroundCorner => {
      const [x, y, size, pace, ...more] = list(value, place).map((one) => number(one, place));
      if (size === undefined || more.length > 0) throw new FileError(place, "a corner of the ground is [x, y, size], or [x, y, size, pace]");
      return { x: x!, y: y!, size, ...(pace !== undefined && { pace }) };
    };
    set("shapes", (value, place) => list(value, place).map((piece) => list(piece, place).map((one) => corner(one, place))), (value) => (node.shapes = value));
    set("vantage", point, (value) => (node.vantage = value));
    set("lean", number, (value) => (node.lean = value));
  }
  if (node instanceof Particles) {
    const range = (value: unknown, place: string): Range => (Array.isArray(value) ? [number(value[0], place), number(value[1], place)] : number(value, place));
    const numbers = (value: unknown, place: string) => (Array.isArray(value) ? value : [value]).map((one) => number(one, place));
    set("active", yesNo, (value) => (node.active = value));
    set("effects", names, (value) => (node.effects = value));
    for (const name of ["rate", "ahead", "spread", "shades"] as const) set(name, number, (value) => (node[name] = value));
    for (const name of ["life", "speed", "spin", "orbit", "slow"] as const) set(name, range, (value) => (node[name] = value));
    for (const name of ["toward", "pull"] as const) set(name, point, (value) => (node[name] = value));
    for (const name of ["sizes", "alphas"] as const) set(name, numbers, (value) => (node[name] = value));
    set("colors", names, (value) => (node.colors = value));
    set("from", (value, place) => (Array.isArray(value) ? { box: point(value, place) } : { circle: number(value, place) }), (value) => (node.from = value));
    set("cells", (value, place) => list(value, place).map((cell) => wholeNumber(cell, place, 0)), () => {});
    set("sheet", text, (value) => node.show(value, file.cells as number[] | undefined));
  }
  if (node instanceof Polygon) {
    if (file.corners === undefined && file.scene === undefined) throw new FileError(where, "a Polygon needs its corners, such as [[0, 0], [40, 0], [20, 30]]");
    set("corners", (value, place) => list(value, place).map((corner) => point(corner, place)), (value) => (node.corners = value));
  }
  if (node instanceof Grid || node instanceof Arrow || node instanceof Dial || node instanceof Polygon) set("color", text, (value) => (node.color = value));
  if (node instanceof Grid || node instanceof Dial) set("background", text, (value) => (node.background = value));
  if (node instanceof Arrow || node instanceof Dial) set("width", number, (value) => (node.width = value));
  if (node instanceof Sprite) {
    set("flipped", yesNo, (value) => (node.flipped = value));
    set("stretch", point, ({ x, y }) => ([node.stretchX, node.stretchY] = [x, y]));
    set("tint", text, (value) => (node.tint = value));
    set("effects", names, (value) => (node.effects = value));
  }
  if (node instanceof Text || node instanceof Button) {
    set("text", text, (value) => (node.text = value));
    set("fontSize", number, (value) => (node.fontSize = value));
    set("outline", number, (value) => (node.outline = value));
    set("outlineColor", text, (value) => (node.outlineColor = value));
    if (file.text === undefined && file.scene === undefined && !(node instanceof Slider || node instanceof Check)) throw new FileError(where, `a ${node.kind} needs a text. It can be "" when a script sets it`);
  }
  if (node instanceof Text || node instanceof Bar || node instanceof Box || node instanceof Button) {
    set("width", number, (value) => (node.width = value));
    set("color", text, (value) => (node.color = value));
  }
  if (node instanceof Box || node instanceof Button) set("frame", frame, (value) => (node.frame = value));
  if (node instanceof Box || node instanceof Bar) set("round", number, (value) => (node.round = value));
  if (node instanceof Bar || node instanceof Box || node instanceof Button) {
    set("height", number, (value) => (node.height = value));
    set("background", text, (value) => (node.background = value));
  }
  if (node instanceof Text || node instanceof Button) set("align", text, (value) => (node.align = value as Align));
  if (node instanceof Text) {
    set("down", yesNo, (value) => (node.down = value));
    set("font", text, (value) => (node.font = value));
  }
  if (node instanceof Bar) {
    set("most", number, (value) => (node.most = value));
    set("value", number, (value) => (node.value = value));
  }
  if (node instanceof Button) {
    set("enabled", yesNo, (value) => (node.enabled = value));
    set("called", text, (value) => (node.called = value));
    set("padding", number, (value) => (node.padding = value));
    set("chosenFrame", frame, (value) => (node.chosenFrame = value));
    set("offFrame", frame, (value) => (node.offFrame = value));
  }
  if (node instanceof Slider) {
    let { from, to, step } = node;
    set("from", number, (value) => (from = value));
    set("to", number, (value) => (to = value));
    set("step", number, (value) => (step = value));
    node.setRange(from, to, step);
    set("value", number, (value) => (node.value = value));
    set("shows", text, (value) => (node.shows = value as Slider["shows"]));
  }
  if (node instanceof Check) {
    set("checked", yesNo, (value) => (node.checked = value));
    set("checkedFrame", frame, (value) => (node.checkedFrame = value));
  }
  if (node instanceof Slider || node instanceof Check) set("fill", text, (value) => (node.fill = value));
  if (node instanceof Backdrop) {
    set("pace", point, ({ x, y }) => ([node.paceX, node.paceY] = [x, y]));
    set("repeat", point, ({ x, y }) => ([node.repeatX, node.repeatY] = [x, y]));
  }
  if (node instanceof AnimatedSprite) {
    set("animations", text, (value) => (node.animations = value));
    set("play", text, (value) => node.play(value));
    set("speed", number, (value) => (node.speed = value));
  } else if (node instanceof Sprite) {
    set("cell", (value, place) => wholeNumber(value, place, 0), () => {});
    set("sheet", text, (value) => node.show(value, file.cell as number | undefined));
    if (file.sheet === undefined && file.scene === undefined) throw new FileError(where, "a Sprite needs a sheet");
  }
  if (node instanceof Shape) {
    set("circle", number, (value) => node.setCircle(value));
    set("outline", (value, place) => list(value, place).map((corner) => point(corner, place)), (value) => node.setOutline(value));
    set("box", (value, place) => point(value, place), ({ x, y }) => node.setOutline(
      [{ x: -x / 2, y: -y / 2 }, { x: x / 2, y: -y / 2 }, { x: x / 2, y: y / 2 }, { x: -x / 2, y: y / 2 }]));
    set("capsule", (value, place) => point(value, place), ({ x, y }) => node.setCapsule(x, y));
    const forms = ["circle", "capsule", "outline", "box"].filter((form) => file[form] !== undefined).length;
    if (forms > 1 || (forms === 0 && file.scene === undefined)) throw new FileError(where, "a Shape needs one of circle, capsule, outline or box");
  }
  if (node instanceof Sound) {
    const notBelow = (value: unknown, place: string) => {
      if (number(value, place) < 0) throw new FileError(place, "it can't be below 0");
      return value as number;
    };
    set("sound", text, (value) => {
      world.sound.file(value);
      node.sound = value;
    });
    set("volume", notBelow, (value) => (node.volume = value));
    set("reach", notBelow, (value) => (node.reach = value));
    set("playing", yesNo, (value) => (node.playing = value));
    set("music", yesNo, (value) => (node.music = value));
    if (file.sound === undefined && file.scene === undefined) throw new FileError(where, "a Sound needs a sound");
  }
  if (node instanceof Solid || node instanceof Area) set("active", yesNo, (value) => (node.active = value));
  if (node instanceof Solid) set("layer", text, (value) => (node.layer = value));
  if (node instanceof Character || node instanceof Area) set("layer", (value, place) => (typeof value === "string" ? value : names(value, place)), (value) => (node.layer = value));
  if (node instanceof Character) set("blockedBy", names, (value) => (node.blockedBy = value));
  if (node instanceof Area) set("notices", names, (value) => (node.notices = value));
  if (node instanceof Camera) {
    const above = (least: number) => (value: unknown, place: string) => {
      if (number(value, place) < least) throw new FileError(place, `it has to be at least ${least}`);
      return value as number;
    };
    set("zoom", above(0.01), (value) => (node.zoom = value));
    set("follow", yesNo, (value) => (node.follow = value));
    set("smooth", above(0), (value) => (node.smooth = value));
    set("free", (value, place) => {
      if (number(value, place) < 0 || (value as number) > 1) throw new FileError(place, "it has to be from 0 to 1");
      return value as number;
    }, (value) => (node.free = value));
    set("limits", (value, place) => {
      const [left, top, right, bottom, ...more] = list(value, place).map((edge) => number(edge, place));
      if (bottom === undefined || more.length > 0 || left! > right! || top! > bottom) throw new FileError(place, "expected [left, top, right, bottom]");
      return { left: left!, top: top!, right: right!, bottom };
    }, (value) => (node.limits = value));
  }
  only(file, known, where);
}
