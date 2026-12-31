import { button, element, icon } from "@lasse-engine/studio/src/ui";
import { Footprints, Plus, X } from "lucide";
import { isDoor, redirect, roomsWithDoorTo } from "./doors";
import type { Panel, Shared } from "./editor";
import { nameField, numberField } from "./fields";
import {
  addShape, guessBase, guessReach, isCharacter, picturesOf, removeObject, renameObject, setSize, setWalkingSpeed, shapesOf, usesOfObject, visiblePart, type ObjectPicture,
} from "./objects";
import { shapeFields, shapeLabel, signs } from "./shape-fields";
import { ShapeView } from "./shape-view";
import type { OpenPicture } from "./stage";

/** Pictures with what is needed to draw them. */
export const opened = (shared: Shared, pictures: readonly ObjectPicture[]): OpenPicture[] =>
  pictures.map((one) => ({ ...one, cut: shared.project.files.sheets[one.sheet]!, picture: shared.pictures.of(shared.project, one.sheet) }));

/** A field for the name of an object or a room. */
export function sceneName(shared: Shared, scene: string): ReturnType<typeof nameField> {
  return nameField("Name", (to) => {
    if (to.includes("/")) shared.say("A name can't have a / in it.");
    else if (Object.hasOwn(shared.project.files.scenes, to)) shared.say(`There is already an object or a room called ${to}.`);
    else shared.edit((before) => redirect(renameObject(before, scene, to), scene, to, (path) => path), undefined, { kind: "object", name: to });
  });
}

export function deleteScene(shared: Shared, scene: string): void {
  const uses = usesOfObject(shared.project, scene), doors = roomsWithDoorTo(shared.project, scene);
  if (uses.length > 0) shared.say(`${scene} is in ${uses.join(", ")}. Delete it there first.`);
  else if (doors.length > 0) shared.say(`A door in ${doors.join(" and ")} leads to ${scene}. Let it lead somewhere else first.`);
  else shared.edit((before) => removeObject(before, scene));
}

/** The shapes of an object, over its picture. */
export function objectPanel(shared: Shared, object: string, actions: { tryIt(): void }): Panel {
  const shapes = () => shapesOf(shared.project, object);
  const pictures = () => opened(shared, picturesOf(shared.project, object));
  let chosen: number | undefined = shapes().length > 0 ? 0 : undefined;
  const choose = (shape: number | undefined) => {
    shared.endGroup();
    chosen = shape;
    refresh();
  };
  const character = isCharacter(shared.project, object);
  const fields = shapeFields(shared, object, { chosen: () => chosen, choose, onlyAreas: character });
  const view = new ShapeView({ onChoose: choose, onForm: (index, form) => fields.put(index, form), onRemove: fields.remove, onDone: shared.endGroup });

  /** What can be seen of it, to guess from. */
  const filled = () => visiblePart(pictures().map((one) => ({ ...one, pixels: one.picture.pixels }))) ?? { left: -16, top: -32, right: 16, bottom: 0 };
  const add = (purpose: "solid" | "area") => {
    const form = purpose === "solid" ? guessBase(filled()) : guessReach(shapes(), filled());
    shared.edit((before) => addShape(before, object, purpose, form));
    // Areas are added at the end. Solids go to the others, so the new one is the last of those.
    choose(shapes().map((shape) => shape.purpose).lastIndexOf(purpose));
    view.showAll();
  };

  const title = sceneName(shared, object);
  const speed = numberField({ label: "Walking speed", hint: "Pixels in a second.", least: 1, step: 0.5,
    onInput: (value) => shared.edit((before) => setWalkingSpeed(before, object, value!), `speed of ${object}`) });
  const scale = numberField({ label: "Size", hint: "1 is the picture's own size. The shapes grow along.", least: 0.01, step: 0.5,
    onInput: (value) => shared.edit((before) => setSize(before, object, value!), `size of ${object}`) });
  const list = element("div", "jq-list");

  function refresh(): void {
    const all = shapes();
    if (chosen !== undefined && chosen >= all.length) chosen = undefined;
    title.set(object);
    const [first] = picturesOf(shared.project, object);
    scale.set(first?.scale ?? 1);
    scale.element.hidden = !first;
    speed.set((shared.project.files.scenes[object]!.scripts?.Walk?.speed as number | undefined) ?? 100);
    list.replaceChildren(...all.map((shape, i) => {
      const item = element("button", `jq-link jq-purpose-${shape.purpose}`, icon(signs[shape.purpose]), ` ${shapeLabel(shape)}`);
      item.type = "button";
      if (i === chosen) item.setAttribute("aria-current", "true");
      item.addEventListener("click", () => choose(i));
      return item;
    }));
    fields.refresh();
    view.show({ pictures: pictures(), shapes: all, chosen });
  }

  return {
    middle: element("div", "jq-center", element("p", "jq-hint", "Drag a shape or its corners. Everything is measured from the feet, where the red lines meet."), view.element),
    side: element("div", "", element("div", "jq-properties", element("h2", "", character ? "Character" : isDoor(shared.project, object) ? "Door" : "Object"), title.element, scale.element, ...(character ? [speed.element] : []),
      button({ icon: Footprints, label: "Try it", variant: "brand", onClick: actions.tryIt }),
      element("h2", "", "Shapes"), list,
      element("div", "jq-actions", ...(character ? [] : [button({ icon: Plus, label: "Solid", onClick: () => add("solid") })]), button({ icon: Plus, label: "Area", onClick: () => add("area") }))),
      ...(isDoor(shared.project, object) ? [element("p", "jq-note jq-properties", "People leave through the area “entry”. Add an area called “near” to show the picture only while someone is in that area, such as a door that opens. Where it leads is chosen in the room.")] : []), fields.element,
      element("div", "jq-properties", button({ icon: X, label: "Delete object", onClick: () => deleteScene(shared, object) }))),
    refresh,
    destroy: () => view.destroy(),
  };
}
