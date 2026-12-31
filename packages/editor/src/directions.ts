// Asks which row of which sheet has which direction, and makes the animations of all eight at once.
import "@awesome.me/webawesome/dist/components/dialog/dialog.js";
import type { Direction } from "@lasse-engine/core";
import { element } from "@lasse-engine/studio/src/ui";
import type { AnimationFile } from "@lasse-engine/world";
import { isEmptyCell } from "./cut";
import { nameField, selectField } from "./fields";
import type { Pictures } from "./pictures";
import { directions, mirrorOf, type Project } from "./project";

const names: Record<Direction, string> = {
  down: "Down", downRight: "Down and right", right: "Right", upRight: "Up and right", up: "Up", downLeft: "Down and left", left: "Left", upLeft: "Up and left",
};
/** What a direction shows: a row of a sheet, or what another direction shows, mirrored or not. */
type Source = { sheet: string; row: number } | { like: Direction; mirrored: boolean } | undefined;

export interface DirectionsAnswer { base: string; animations: Partial<Record<Direction, AnimationFile>> }

const longestFirst = [...directions].sort((a, b) => b.length - a.length);
/** The direction that the name of a sheet has in it, as in `IdleDownRight` or `idle_down_right`, and the rest of the name. Not every "up" is one: think of a cup. */
function readName(name: string): { direction?: Direction; rest: string } {
  const words = name.replace(/([a-z])(?=[A-Z])/g, "$1 ").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const direction of longestFirst) {
    for (const length of [2, 1]) {
      const at = words.findIndex((_, i) => words.slice(i, i + length).join("") === direction.toLowerCase());
      if (at >= 0) return { direction, rest: words.filter((_, i) => i < at || i >= at + length).join("-") };
    }
  }
  return { rest: words.join("-") };
}

export const hasDirection = (sheet: string): boolean => readName(sheet).direction !== undefined;

/** With several rows in a sheet, the first ones are down, up and right until someone says otherwise. With a sheet for each direction, their names say it. */
export function guessSources(project: Project, sheet: string): { base: string; sources: Partial<Record<Direction, Source>> } {
  const sources: Partial<Record<Direction, Source>> = {};
  let base = "walk";
  const { rows = 1 } = project.files.sheets[sheet]!;
  if (rows >= 3) for (const [row, direction] of (["down", "up", "right"] as const).entries()) sources[direction] = { sheet, row };
  else {
    const { rest } = readName(sheet);
    for (const name of Object.keys(project.files.sheets)) {
      const other = readName(name);
      if (other.direction && other.rest === rest) sources[other.direction] ??= { sheet: name, row: 0 };
    }
    if (Object.keys(sources).length > 0 && rest !== "") base = rest;
    if (Object.keys(sources).length === 0) sources.down = { sheet, row: 0 };
  }
  const mirrors = Object.entries(mirrorOf) as [Direction, Direction][];
  const drawn = new Set(Object.keys(sources));
  for (const [direction, other] of mirrors) if (drawn.has(other)) sources[direction] ??= { like: other, mirrored: true };
  if (sources.right) {
    sources.downRight ??= { like: "right", mirrored: false };
    sources.upRight ??= { like: "right", mirrored: false };
    for (const left of ["downLeft", "upLeft"] as const) sources[left] ??= { like: mirrorOf[left]!, mirrored: true };
  }
  return { base, sources };
}

/** The animation for a direction. One that is like another follows it, also when that one follows a third. */
export function animationFor(sources: Partial<Record<Direction, Source>>, direction: Direction, cellsOf: (sheet: string, row: number) => number[]): AnimationFile | undefined {
  let source = sources[direction], mirrored = false;
  for (let steps = 0; source && "like" in source && steps < directions.length; steps++) {
    if (source.mirrored) mirrored = !mirrored;
    source = sources[source.like];
  }
  if (!source || "like" in source) return undefined;
  const frames = cellsOf(source.sheet, source.row);
  return frames.length > 0 ? { sheet: source.sheet, frames, ...(mirrored && { mirrored }) } : undefined;
}

export function askDirections(parent: HTMLElement, project: Project, pictures: Pictures, sheet: string): Promise<DirectionsAnswer | undefined> {
  const { sources, base: guessed } = guessSources(project, sheet);
  let base = guessed;
  const { sheets } = project.files;
  const cellsOf = (name: string, row: number) => {
    const { columns = 1 } = sheets[name]!;
    return Array.from({ length: columns }, (_, i) => row * columns + i).filter((cell) => !isEmptyCell(pictures.of(project, name).pixels, sheets[name]!, cell));
  };
  // The sheet that was open comes first.
  const rows = [sheet, ...Object.keys(sheets).filter((name) => name !== sheet)].flatMap((name) =>
    Array.from({ length: sheets[name]!.rows ?? 1 }, (_, row) =>
      [JSON.stringify({ sheet: name, row }), (sheets[name]!.rows ?? 1) > 1 ? `${name}, row ${row}` : name] as const));

  return new Promise((resolve) => {
    let answer: DirectionsAnswer | undefined;
    const name = nameField("Name", (value) => {
      base = value;
      name.set(value);
    });
    name.set(base);
    const fields = directions.map((direction) => {
      const mirror = mirrorOf[direction];
      const likes = [
        ...(mirror ? [[JSON.stringify({ like: mirror, mirrored: true }), `${names[mirror]}, mirrored`] as const] : []),
        ...(direction === "downRight" || direction === "upRight" ? [[JSON.stringify({ like: "right", mirrored: false }), "The same as Right"] as const] : []),
      ];
      const field = selectField(names[direction], [["", "None"], ...likes, ...rows], (value) => (sources[direction] = value === "" ? undefined : JSON.parse(value)));
      field.set(sources[direction] ? JSON.stringify(sources[direction]) : "");
      return field.element;
    });
    const dialog = element("wa-dialog", "jq-directions",
      element("p", "", "Say which row shows which direction. For a direction without a row, another one can be mirrored. Rows are counted from 0."), name.element, element("div", "jq-direction-fields", ...fields));
    dialog.label = "Eight directions";
    const cancel = element("wa-button", "", "Cancel"), make = element("wa-button", "", "Make the animations");
    make.variant = "brand";
    cancel.slot = make.slot = "footer";
    cancel.addEventListener("click", () => (dialog.open = false));
    make.addEventListener("click", () => {
      answer = { base, animations: Object.fromEntries(directions.flatMap((direction) => {
        const animation = animationFor(sources, direction, cellsOf);
        return animation ? [[direction, animation]] : [];
      })) };
      dialog.open = false;
    });
    dialog.append(cancel, make);
    dialog.addEventListener("wa-after-hide", (event) => {
      if (event.target !== dialog) return; // a list inside it closed
      dialog.remove();
      resolve(answer);
    });
    parent.append(dialog);
    dialog.open = true;
  });
}
