import { button, element } from "@lasse-engine/studio/src/ui";
import { Footprints, ScanLine, Square, X } from "lucide";
import { ENTRY, isDoor } from "./doors";
import type { Shared } from "./editor";
import { nameField, numberField, selectField } from "./fields";
import { namesBeside, removeShape, renameArea, setForm, setPurpose, shapesOf, type ObjectShape } from "./objects";
import { convert, crossesItself, type Form, type FormKind } from "./shapes";

export const signs = { solid: Square, area: ScanLine, feet: Footprints };
export const shapeLabel = ({ purpose, name }: ObjectShape, solid = "Solid") => (purpose === "solid" ? solid : purpose === "feet" ? "Feet" : `Area ${name}`);

interface Options {
  /** The shape that is chosen, by its place in `shapesOf`. */
  chosen(): number | undefined;
  choose(shape: number | undefined): void;
  /** Solids inside a character would be in its own way. */
  onlyAreas?: boolean;
}

export interface ShapeFields {
  readonly element: HTMLElement;
  refresh(): void;
  put(index: number, form: Form, what?: string): void;
  remove(index: number): void;
}

/** The fields for the chosen shape of a scene. */
export function shapeFields(shared: Shared, scene: string, { chosen, choose, onlyAreas = false }: Options): ShapeFields {
  const shapes = () => shapesOf(shared.project, scene);
  const put = (index: number, form: Form, what = "form") => shared.edit((before) => setForm(before, scene, index, form), `${what} of ${scene} ${index}`);
  const change = (edit: (form: Form) => Form, what: string) => {
    const index = chosen(), shape = index === undefined ? undefined : shapes()[index];
    if (shape) put(index!, edit(shape.form), what);
  };
  /** Says so when a shape can't be missed. */
  const isNeeded = (index: number) => {
    const needed = shapes()[index]!.name === ENTRY && isDoor(shared.project, scene) && shapes().filter(({ name }) => name === ENTRY).length === 1;
    if (needed) shared.say(`A door needs its area “${ENTRY}”: that is where someone walks in.`);
    return needed;
  };
  const remove = (index: number) => {
    if (isNeeded(index)) return;
    if (shapes()[index]!.purpose === "feet") return shared.say("A character needs its feet: this circle is what walls stop.");
    choose(undefined);
    shared.edit((before) => removeShape(before, scene, index));
  };

  const purpose = selectField<"solid" | "area">("What it does", [["solid", "Solid: blocks the way"], ["area", "Area: notices people"]], (to) => {
    const index = chosen();
    if (index === undefined || shapes()[index]!.purpose === to) return;
    if (isNeeded(index)) return refresh();
    shared.edit((before) => setPurpose(before, scene, index, to));
    choose(shapes().map((shape) => shape.purpose).lastIndexOf(to));
  });
  const area = nameField("Name of the area", (to) => {
    const index = chosen();
    if (index === undefined) return;
    if (isNeeded(index)) return;
    if (to.includes("/")) return shared.say("A name can't have a / in it.");
    if (namesBeside(shared.project, scene, index).includes(to)) return shared.say(`Something in ${scene} is already called ${to}.`);
    shared.edit((before) => renameArea(before, scene, index, to));
  });
  const form = selectField<FormKind>("Form", [["box", "Rectangle"], ["circle", "Circle"], ["capsule", "Capsule"], ["outline", "Outline"]], (kind) => {
    change((old) => convert(old, kind), "kind");
    shared.endGroup();
  });
  const length = (label: string, key: "x" | "y" | "width" | "height" | "radius") => numberField({
    label, step: 0.5, least: key === "x" || key === "y" ? -Infinity : 0.5, onInput: (value) => change((old) => (key in old ? { ...old, [key]: value } : old) as Form, key),
  });
  const x = length("Middle, across", "x"), y = length("Middle, down", "y"), width = length("Width", "width"), height = length("Height", "height"), radius = length("Radius", "radius");
  const place = element("div", "jq-pair", x.element, y.element), size = element("div", "jq-pair", width.element, height.element);
  const note = element("p", "jq-note"), warning = element("p", "jq-warning");
  const root = element("div", "jq-properties jq-shape-fields", element("h2", "", "Chosen shape"), purpose.element, area.element, form.element, place, size, radius.element, note, warning,
    button({ icon: X, label: "Delete shape", onClick: () => { const index = chosen(); if (index !== undefined) remove(index); } }));

  function refresh(): void {
    const index = chosen(), shape = index === undefined ? undefined : shapes()[index];
    root.hidden = !shape;
    if (!shape) return;
    const { form: now, purpose: what, name } = shape;
    purpose.element.hidden = onlyAreas;
    form.element.hidden = what === "feet"; // the feet have to stay a circle
    area.element.hidden = what !== "area";
    area.set(name);
    if (what !== "feet") purpose.set(what);
    form.set(now.kind);
    place.hidden = now.kind === "outline";
    size.hidden = !("width" in now);
    radius.element.hidden = now.kind !== "circle";
    note.hidden = now.kind !== "outline";
    if (now.kind === "outline") note.textContent = `${now.corners.length} corners. Drag a small circle on a line to add one. Click a corner and press Delete to remove it.`;
    else {
      x.set(now.x);
      y.set(now.y);
    }
    if ("width" in now) {
      width.set(now.width);
      height.set(now.height);
    } else if (now.kind === "circle") radius.set(now.radius);
    warning.textContent = crossesItself(now) ? "The lines cross, so it isn't clear what is inside." : "";
  }
  return { element: root, put, remove, refresh };
}
