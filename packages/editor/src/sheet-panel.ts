import { cellSize } from "@lasse-engine/core";
import { button, element } from "@lasse-engine/studio/src/ui";
import type { SheetFile } from "@lasse-engine/world";
import { Compass, DoorClosed, Film, House, Shapes, X } from "lucide";
import { countThatFits } from "./cut";
import type { Panel, Shared } from "./editor";
import { nameField, numberField, switchField } from "./fields";
import { canCut } from "./pictures";
import { cutSheet, removeSheet, renameSheet, usesOfSheet } from "./project";
import { SheetView } from "./sheet-view";

/** How a sheet is cut into frames, and where its feet are. */
export function sheetPanel(shared: Shared, name: string, actions: { animate(): void; directions(): void; object(): void; room(): void; door(): void }): Panel {
  const sheet = (): SheetFile => shared.project.files.sheets[name]!;
  const picture = () => shared.pictures.of(shared.project, name);
  const cut = (changes: Partial<SheetFile>, group: string) => {
    if (canCut(picture(), { ...sheet(), ...changes })) shared.edit((before) => cutSheet(before, name, changes), `${group} of ${name}`);
  };
  const whole = (label: string, key: "columns" | "rows" | "margin" | "gap", least: number) =>
    numberField({ label, least, onInput: (value) => cut({ [key]: value }, key) });

  const title = nameField("Name", (to) => {
    if (Object.hasOwn(shared.project.files.sheets, to)) shared.say(`There is already a sheet called ${to}.`);
    else shared.edit((before) => renameSheet(before, name, to), undefined, { kind: "sheet", name: to });
  });
  const columns = whole("Columns", "columns", 1), rows = whole("Rows", "rows", 1);
  const margin = whole("Margin", "margin", 0), gap = whole("Gap", "gap", 0);
  const width = numberField({ label: "Frame width", least: 1, onInput: (value) => cut({ columns: countThatFits(picture().image.width, value!, sheet().margin, sheet().gap) }, "columns") });
  const height = numberField({ label: "Frame height", least: 1, onInput: (value) => cut({ rows: countThatFits(picture().image.height, value!, sheet().margin, sheet().gap) }, "rows") });
  const feetAt = (feet: [number, number]) => shared.edit((before) => cutSheet(before, name, { feet }), `feet of ${name}`);
  const middle = (): [number, number] => {
    const size = cellSize(picture().image, sheet());
    return sheet().feet ?? [size.width / 2, size.height / 2];
  };
  const feetX = numberField({ label: "Feet, from the left", least: -Infinity, step: 0.5, onInput: (value) => feetAt([value!, middle()[1]]) });
  const feetY = numberField({ label: "Feet, from the top", least: -Infinity, step: 0.5, onInput: (value) => feetAt([middle()[0], value!]) });
  const smooth = switchField("Smooth pixels", (on) => shared.edit((before) => cutSheet(before, name, { smooth: on })));
  const note = element("p", "jq-note"), warning = element("p", "jq-warning");

  const view = new SheetView({ label: "The sheet. Click where the feet are, or move them with the arrow keys.", onFeet: feetAt, onDone: shared.endGroup });
  const remove = () => {
    const uses = usesOfSheet(shared.project, name);
    if (uses.length > 0) shared.say(`This sheet is used by ${uses.slice(0, 3).join("; ")}${uses.length > 3 ? ` and ${uses.length - 3} more` : ""}. Delete those first.`);
    else shared.edit((before) => removeSheet(before, name));
  };

  return {
    middle: element("div", "jq-center", element("p", "jq-hint", "Click a frame where its feet touch the floor."), view.element),
    side: element("div", "jq-properties", element("h2", "", "Sheet"), title.element, note,
      element("div", "jq-pair", columns.element, rows.element), element("div", "jq-pair", width.element, height.element), warning,
      element("div", "jq-pair", margin.element, gap.element), element("div", "jq-pair", feetX.element, feetY.element), smooth.element,
      element("div", "jq-actions",
        button({ icon: Film, label: "New animation", variant: "brand", onClick: actions.animate }),
        button({ icon: Compass, label: "Eight directions", onClick: actions.directions }),
        button({ icon: Shapes, label: "New object", hint: "Something with this picture, and its shapes", onClick: actions.object }),
        button({ icon: DoorClosed, label: "New door", hint: "Something with this picture that leads to another room", onClick: actions.door }),
        button({ icon: House, label: "Room with this floor", hint: "A new room as large as this picture", onClick: actions.room }),
        button({ icon: X, label: "Delete sheet", onClick: remove }))),
    refresh() {
      const now = sheet(), { image } = picture(), size = cellSize(image, now);
      title.set(name);
      note.textContent = `The picture is ${image.width} by ${image.height} pixels.`;
      columns.set(now.columns ?? 1);
      rows.set(now.rows ?? 1);
      margin.set(now.margin ?? 0);
      gap.set(now.gap ?? 0);
      width.set(size.width);
      height.set(size.height);
      feetX.set(middle()[0]);
      feetY.set(middle()[1]);
      smooth.set(now.smooth ?? true);
      const uneven = [["wide", size.width], ["high", size.height]].filter(([, length]) => !Number.isInteger(Math.round((length as number) * 1e6) / 1e6));
      warning.textContent = uneven.map(([word, length]) => `A frame is ${(length as number).toFixed(2)} pixels ${word}. The picture doesn't divide evenly this way.`).join(" ");
      view.show({ sheet: now, picture: picture() });
    },
    destroy: () => view.destroy(),
  };
}
