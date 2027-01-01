import { Circle, CircleCheck, CircleX, ListChecks, LoaderCircle } from "lucide";
import { STATUS_TEXT } from "./guide/panel";
import type { Progress, Status } from "./progress";
import { element, icon, onceReleased } from "./ui";

const ICONS: Record<Status, typeof Circle> = {
  blank: Circle, checking: LoaderCircle, unfinished: Circle, failing: CircleX, passing: CircleCheck,
};

/** The functions to build, in order, with how far each one is. */
export function createChecklist(progress: Progress, onOpen: (id: string) => void, onCheck: (id: string) => void): HTMLElement {
  const title = element("h3");
  const list = element("ol", "jq-checklist");
  const render = () => {
    const focused = [...list.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
    title.textContent = `Functions: ${progress.passing} of ${progress.ids.length} done`;
    list.replaceChildren(...progress.ids.map((id) => {
      const status = progress.status(id);
      const item = element("button", `jq-${status}`, icon(ICONS[status], STATUS_TEXT[status]), id);
      item.addEventListener("click", () => onOpen(id));
      const check = element("button", "jq-check-one", icon(ListChecks, `Check ${id}`));
      check.title = `Check only ${id}`;
      check.addEventListener("click", () => onCheck(id));
      return element("li", "", item, check);
    }));
    list.querySelectorAll("button")[focused]?.focus();
  };
  progress.onChange(onceReleased(list, render));
  render();
  return element("section", "jq-section", title, list);
}
