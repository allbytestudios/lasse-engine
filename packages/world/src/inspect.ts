// For looking inside a running scene with a tool: its nodes, their values, and where they are in the picture. A game never needs it.
import type { Point } from "@lasse-engine/core";
import { fieldsOf } from "./build";
import { Arrow, Dial, Grid, Polygon } from "./board";
import { Particles } from "./particles";
import { Bar, Box, Button, Check, Drawn, Slider, Text, type Piece } from "./interface";
import { pathOf } from "./look";
import { AnimatedSprite, Area, Backdrop, Camera, Character, Shape, Solid, Sound, Sprite, type AnyNode } from "./nodes";
import type { AnyScript } from "./script";
import type { World } from "./world";

/** A node in the list of all nodes, each followed by what is in it. */
export interface Listed {
  /** Two nodes never have the same one at a time, but a later one can have that of a removed one. */
  id: number;
  /** In how many others it is. The first node of the scene has 0. */
  depth: number;
  name: string;
  kind: string;
  /** It is a scene of its own that was placed here. */
  scene?: string;
  /** Whether it and everything it is in are shown. */
  visible: boolean;
  scripts: string[];
}

export type Simple = number | string | boolean;
export interface Value {
  name: string;
  value: Simple;
  /** The script that it is a setting of. */
  script?: string;
  /** Whether `setValue` can change it. */
  open: boolean;
}

/** The size of one cell of a sheet, and which point of it is where its node is. */
export type CellOf = (sheet: string) => { width: number; height: number; feet: Point } | undefined;

export function listNodes(world: World): Listed[] {
  const found: Listed[] = [];
  const visit = (node: AnyNode, depth: number, above: boolean) => {
    const visible = above && node.visible && node.alpha > 0, scene = depth === 0 ? undefined : world.sceneOf(node);
    found.push({ id: node.id, depth, name: node.name, kind: node.kind, ...(scene !== undefined && { scene }), visible, scripts: own(node).map((script) => world.scriptName(script)) });
    if (!(node instanceof Particles)) for (const child of node.children) visit(child, depth + 1, visible);
  };
  visit(world.root, 0, true);
  return found;
}

/** Without the one that the engine attaches itself, for the events of the room. */
const own = ({ scripts, world }: AnyNode): AnyScript[] => scripts.filter((script) => script !== world.stage);

/** What `prepare` calls a node, or nothing when that name leads to another one: two shapes may both be called "Shape". */
function nameOf(node: AnyNode): string | undefined {
  const { root } = node.world;
  if (node === root) return "";
  const path = pathOf(node);
  return root.find(path) === node ? path : undefined;
}

const common = ["x", "y", "scale", "turn", "alpha", "visible"];
/** In the order of a scene file, under the same names. Those after the bar can only be read. */
const more: [new (...given: never[]) => AnyNode, string][] = [
  [AnimatedSprite, "flipped tint speed | animations animation frame"], [Sprite, "flipped tint | sheet cell"], [Text, "text fontSize color outline outlineColor width | align"],
  [Bar, "value most width height round color background"], [Box, "width height round color background"], [Slider, "text enabled value width height fontSize color background fill | from to step shows"], [Check, "text enabled checked width height color background fill"], [Button, "text enabled fontSize width height color outline outlineColor background | align padding"], [Grid, "columns rows side color background keys | form squares choices"], [Arrow, "width gap color | from to"], [Dial, "parts filled width color background"], [Solid, "active"], [Area, "active"],
  [Polygon, "color"], [Particles, "active rate spread | ahead sheet count"], [Camera, "zoom follow smooth free"], [Sound, "playing volume reach | sound music"], [Backdrop, "| paceX paceY repeatX repeatY"],
];

/** What a node is like now, with the settings of its scripts. */
export function valuesOf(node: AnyNode): Value[] {
  const named = nameOf(node) !== undefined, [can = "", only = ""] = (more.find(([kind]) => node instanceof kind)?.[1] ?? "").split("|");
  const words = (text: string) => text.split(" ").filter((word) => word !== "");
  const read = (names: string[], open: boolean) => names.map((name) => ({ name, value: simple((node as unknown as Record<string, unknown>)[name]), open: open && named }));
  return [
    ...read([...common, ...words(can)], true), ...read(words(only), false),
    ...(node instanceof Sprite && node.effects.length > 0 ? [{ name: "effects", value: node.world.wornBy(node), open: false }] : []),
    ...(node instanceof Area ? [{ name: "visitors", value: [...node.visitors].map(({ name }) => name).join(", "), open: false }] : []),
    ...own(node).flatMap((script) => fieldsOf(script).map((name) => {
      const value = (script as unknown as Record<string, unknown>)[name];
      return { name, script: node.world.scriptName(script), value: simple(value), open: named && typeof value !== "object" };
    })),
  ];
}

const simple = (value: unknown): Simple => (typeof value === "number" ? Math.round(value * 1000) / 1000 + 0 : typeof value === "string" || typeof value === "boolean" ? value : JSON.stringify(value) ?? "");

/** Changes one of them from outside, with the same checks as for a scene file. It lasts until the scene begins anew, and a recording has it. */
export function setValue(node: AnyNode, name: string, value: Simple, script?: string): void {
  const path = nameOf(node);
  if (path === undefined) throw new Error(`"${node.name}" can't be changed, because something next to it has the same name`);
  node.world.prepare({ do: "set", node: path, values: script === undefined ? { [name]: value } : { scripts: { [script]: { [name]: value } } } });
}

/** How a node is put on the screen. */
interface Spot { x: number; y: number; scale: number; turn: number }

function spotOf(node: AnyNode): Spot {
  const { x, y, zoom } = node.world.view, { width, height } = node.world.screen, at = node.worldPosition;
  // A backdrop moves less than the room when the camera does, or more.
  for (let above: AnyNode | undefined = node; above; above = above.parent) {
    if (!(above instanceof Backdrop) || above === node) continue;
    at.x += x * (1 - above.paceX);
    at.y += y * (1 - above.paceY);
  }
  return { x: (at.x - x) * zoom + width / 2, y: (at.y - y) * zoom + height / 2, scale: node.worldScale * zoom, turn: node.worldTurn };
}

const on = ({ x, y, scale, turn }: Spot, points: readonly Point[]): Point[] => {
  const angle = (turn * Math.PI) / 180, across = Math.cos(angle) * scale, down = Math.sin(angle) * scale;
  return points.map((point) => ({ x: x + point.x * across - point.y * down, y: y + point.x * down + point.y * across }));
};
const box = (left: number, top: number, right: number, bottom: number): Point[] => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];

/** The edges of what a node itself shows or is, as corners on the screen of the game. It has none when it is only a place. */
export function edgesOf(node: AnyNode, cellOf: CellOf): Point[][] {
  if (node.removed) return [];
  const spot = spotOf(node);
  if (node instanceof Sprite) {
    const cell = node.sheet === undefined ? undefined : cellOf(node.sheet);
    if (!cell) return [];
    const { width, height, feet } = cell, wide = node.flipped ? -node.stretchX : node.stretchX, high = node.stretchY;
    return [on(spot, box(-feet.x * wide, -feet.y * high, (width - feet.x) * wide, (height - feet.y) * high))];
  }
  if (node instanceof Drawn) return node.pieces.length === 0 ? [] : [on(spot, around(node.pieces))];
  if (node instanceof Shape) {
    const { radius, corners } = node.form;
    if (radius === 0) return [on(spot, corners)];
    return [on(spot, roundAround(corners.length === 0 ? [{ x: 0, y: 0 }] : corners, radius))];
  }
  if (node instanceof Solid || node instanceof Character || node instanceof Area) return node.children.filter((child) => child instanceof Shape).flatMap((shape) => edgesOf(shape, cellOf));
  return [];
}

/** A node and everything in it. For one that shows nothing itself, this is what someone who chooses it wants to see. */
export function edgesWithin(node: AnyNode, cellOf: CellOf): Point[][] {
  const edges = edgesOf(node, cellOf);
  return edges.length > 0 ? edges : node.children.flatMap((child) => edgesWithin(child, cellOf));
}

/** Where a node is on the screen of the game. */
export const placeOf = (node: AnyNode): Point => {
  const { x, y } = spotOf(node);
  return { x, y };
};

/** What can be seen at a place on the screen, the topmost first, and then the shapes that are there, the smallest first. */
export function nodesAt(world: World, at: Point, cellOf: CellOf): AnyNode[] {
  const seen: AnyNode[] = [], shapes: { node: AnyNode; size: number }[] = [];
  const visit = (node: AnyNode) => {
    if (!node.visible || node.alpha === 0) return;
    const hit = edgesOf(node, cellOf).find((edge) => inside(edge, at));
    if (hit && (node instanceof Sprite || node instanceof Drawn)) seen.push(node);
    else if (hit && !(node instanceof Shape)) shapes.push({ node, size: areaOf(hit) });
    const children = node.sorted ? [...node.children].sort((a, b) => a.worldPosition.y - b.worldPosition.y) : node.children;
    for (const child of children) visit(child);
  };
  visit(world.root);
  return [...seen.reverse(), ...shapes.sort((a, b) => a.size - b.size).map(({ node }) => node)];
}

function around(pieces: readonly Piece[]): Point[] {
  const sides = pieces.map((piece) => {
    if (piece.kind === "shape") {
      const across = piece.corners.filter((_, i) => i % 2 === 0), down = piece.corners.filter((_, i) => i % 2 === 1), top = Math.min(...down), bottom = Math.max(...down);
      return { left: piece.x + Math.min(...across), right: piece.x + Math.max(...across), high: (bottom - top) / 2, y: piece.y + (top + bottom) / 2 };
    }
    if (piece.kind !== "words") return { left: piece.x - piece.width / 2, right: piece.x + piece.width / 2, high: piece.height / 2, y: piece.y };
    // Only whoever draws the letters knows how wide they really are. This is close enough to find them.
    const { text, size, align, x, y } = piece, longest = Math.max(...text.split("\n").map((line) => line.length)) * size * 0.56, width = piece.width > 0 ? Math.min(piece.width, longest) : longest;
    const lines = text.split("\n").reduce((count, line) => count + Math.max(1, Math.ceil((line.length * size * 0.56) / (piece.width || Infinity))), 0);
    const left = align === "left" ? x : align === "right" ? x - width : x - width / 2;
    const high = (lines * size * 1.25) / 2;
    return { left, right: left + width, high, y: piece.down ? y + high : y };
  });
  return box(Math.min(...sides.map(({ left }) => left)), Math.min(...sides.map(({ y, high }) => y - high)), Math.max(...sides.map(({ right }) => right)), Math.max(...sides.map(({ y, high }) => y + high)));
}

/** A line with round ends, or a circle when it has one point. */
function roundAround(line: readonly Point[], radius: number): Point[] {
  const [from, to] = [line[0]!, line.at(-1)!], along = Math.atan2(to.y - from.y, to.x - from.x);
  const half = (middle: Point, start: number) => Array.from({ length: 13 }, (_, i) => ({ x: middle.x + Math.cos(start + (i * Math.PI) / 12) * radius, y: middle.y + Math.sin(start + (i * Math.PI) / 12) * radius }));
  return [...half(to, along - Math.PI / 2), ...half(from, along + Math.PI / 2)];
}

function inside(corners: readonly Point[], { x, y }: Point): boolean {
  let is = false;
  for (const [i, a] of corners.entries()) {
    const b = corners.at(i - 1)!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) is = !is;
  }
  return is;
}

const areaOf = (corners: readonly Point[]): number => Math.abs(corners.reduce((sum, a, i) => sum + corners.at(i - 1)!.x * a.y - a.x * corners.at(i - 1)!.y, 0)) / 2;
