import type { GameGuide } from "@lasse-engine/games/guides";
import type { SourceFile } from "@lasse-engine/games/sources";
import { ArrowLeft, ArrowRight, Code, ListChecks, Table } from "lucide";
import { describe } from "../debug/recorder";
import { imports, parts, type FunctionInfo } from "../outline";
import type { Progress, Status } from "../progress";
import { button, element, onceReleased } from "../ui";
import { drawFlow, drawMap } from "./diagrams";
import { richText } from "./text";

export type Page =
  | { kind: "overview" }
  | { kind: "structure" }
  /** `part` is a named thing in the file, to scroll to. */
  | { kind: "file"; path: string; part?: string }
  | { kind: "function"; id: string };

interface GuideOptions {
  title: string;
  guide: GameGuide;
  files: SourceFile[];
  functions: FunctionInfo[];
  progress: Progress;
  /** Shows a function, a file, or a named part of a file in the editor. */
  onShowCode(target: { id: string } | { path: string; part?: string }): void;
  onCheck(id: string): void;
  onTests(id: string): void;
}

export const STATUS_TEXT: Record<Status, string> = {
  blank: "Not built yet",
  checking: "Checking…",
  unfinished: "Not passing yet",
  failing: "Needs work",
  passing: "Cleared",
};

/** The built-in documentation: an overview, and a page for every file and function. */
export function createGuide(options: GuideOptions) {
  const { guide, functions, progress } = options;
  const node = element("article", "jq-guide");
  node.setAttribute("aria-label", "Guide");
  node.tabIndex = -1;
  let page: Page = { kind: "overview" };

  function open(next: Page): void {
    page = next;
    render();
    node.scrollTop = 0;
    node.querySelector("[data-current]")?.scrollIntoView({ block: "center" });
  }

  // ---- Pieces of pages ----

  const link = (text: string, target: Page) => {
    const item = element("button", "jq-link", text);
    item.addEventListener("click", () => open(target));
    return item;
  };

  const rich = (text: string) => richText(text, guide, open, page.kind === "function" ? page.id : undefined);
  const paragraph = (text: string) => element("p", "", ...rich(text));
  const list = (tag: "ol" | "ul", items: string[]) => element(tag, "", ...items.map((item) => element("li", "", ...rich(item))));
  const badge = (status: Status) => element("span", `jq-badge jq-${status}`, STATUS_TEXT[status]);

  function functionTable(items: FunctionInfo[]): HTMLElement {
    return element("ul", "jq-function-list", ...items.map(({ id }) => element(
      "li", "", link(id, { kind: "function", id }), badge(progress.status(id)), element("p", "", ...rich(guide.functions[id]!.what)),
    )));
  }

  function boardNumbers(): HTMLElement {
    const cells = Array.from({ length: 9 }, (_, cell) => element("span", "", String(cell)));
    const board = element("div", "jq-numbers", ...cells);
    board.setAttribute("role", "img");
    board.setAttribute("aria-label", "The nine cells, numbered 0 to 8 from the top left");
    return board;
  }

  /** Which part of the project a file belongs to: its folder, or "types". */
  const groupOf = (path: string) => (path.includes("/") ? path.split("/")[0]! : path.replace(".ts", ""));
  const flowList = () => list("ol", guide.flow.steps.map((step) => step.text));

  function fileMap(): SVGElement {
    const uses = imports(options.files);
    const packages = [...new Set([...uses.values()].flat())].filter((id) => !uses.has(id));
    return drawMap("Map of the files", [
      ...packages.map((id) => ({ id, uses: [], className: "jq-group-package", description: `Lasse Engine package ${id}` })),
      ...options.files.map(({ path }) => ({
        id: path,
        label: path.split("/").pop()!,
        description: path,
        uses: uses.get(path)!,
        className: `jq-group-${groupOf(path)}`,
        onOpen: () => open({ kind: "file", path }),
      })),
    ]);
  }

  /** A type as code, with the game's own types linked to where they are explained. */
  function typeName(type: string): HTMLElement {
    const types = guide.files["types.ts"]?.parts ?? [];
    return element("code", "", ...type.split(/\b/).map((word) =>
      types.some((part) => part.name === word) ? link(word, { kind: "file", path: "types.ts" }) : word));
  }

  // ---- Pages ----

  function structurePage(): Node[] {
    const { intro, groups, choices } = guide.structure;
    return [
      element("h2", "", "How the code is organised"),
      ...intro.map(paragraph),
      ...groups.map(({ name, question, what }) => element("section", `jq-group jq-group-${name}`,
        element("h3", "", `${name}: `, element("span", "", question)), paragraph(what))),
      element("h3", "", "Map of the files"),
      paragraph("Each file uses the ones above it that a line leads to. The colours match the three kinds above. The grey boxes are packages of Lasse Engine. Pick a file to see what is in it."),
      fileMap(),
      element("h3", "", guide.flow.title),
      drawFlow(guide.flow.title, guide.flow.lanes, guide.flow.steps),
      flowList(),
      element("h3", "", "What is a rule, and what is a choice?"),
      paragraph("**Language rules** are the same for everyone. **Common habits** are what most programmers do, so others can read their code. **Our choices** are just how this game does it."),
      element("ul", "jq-function-list", ...choices.map(({ what, kind, why }) => element(
        "li", "", ...rich(what), element("span", "jq-badge", kind), element("p", "", ...rich(why))))),
    ];
  }

  function overview(): Node[] {
    const map = drawMap("Map of the functions", functions.map(({ id, uses }) => ({
      id,
      uses,
      className: `jq-${progress.status(id)}`,
      description: `${id}: ${STATUS_TEXT[progress.status(id)]}`,
      onOpen: () => open({ kind: "function", id }),
    })));
    const files = options.files.map(({ path, editable }) => element(
      "li", "", link(path, { kind: "file", path }), editable ? "" : element("span", "jq-badge", "engine"),
      element("p", "", ...rich(guide.files[path]!.what)),
    ));
    return [
      element("h2", "", `How ${options.title} works`),
      ...guide.intro.map(paragraph),
      boardNumbers(),
      element("h3", "", guide.flow.title),
      flowList(),
      element("p", "", "See ", link("How the code is organised", { kind: "structure" }), " for this as a diagram, and for the difference between types, functions and engine."),
      element("h3", "", "What you build, and what is ready-made"),
      paragraph(`You build the insides of the ${functions.length} functions below. Their names, what they are given and what they return are already decided, because the engine and the other functions count on them.`),
      paragraph("Everything marked **engine** is ready-made: drawing, sound, clicks and the types. You can read those files, but you can't change them."),
      element("h3", "", "Map of the functions"),
      paragraph("Each function uses the ones above it that a line leads to. Build from the top down, and pick a box to read more."),
      map,
      element("h3", "", "The functions, in the order to build them"),
      functionTable(functions),
      element("h3", "", "The files"),
      element("ul", "jq-function-list", ...files),
      element("h3", "", "How to work"),
      list("ol", [
        "Pick a function and read its page.",
        "Write the code in the editor, between the function's curly braces.",
        "When you stop typing, the studio tests your function by itself. It turns green when everything works.",
        "Not green yet? Press **Check** on the function's page to find out why. Each function is checked on its own, so a mistake in one doesn't spoil another.",
        "When every function is built, press **Run** to play the game with your code.",
        "If something goes wrong in the game, press **Debug**. Click left of a line number to add a breakpoint, and the game stops there so you can look at the values.",
      ]),
    ];
  }

  function filePage(path: string, current?: string): Node[] {
    const inside = functions.filter((item) => item.path === path);
    const { editable } = options.files.find((file) => file.path === path)!;
    const { what, parts: contents = [] } = guide.files[path]!;
    const uses = imports(options.files);
    const own = (paths: string[]) => paths.filter((other) => uses.has(other));
    const usedBy = [...uses].filter(([, used]) => used.includes(path)).map(([other]) => other);
    const names = (paths: string[]) => (paths.length > 0 ? list("ul", paths.map((other) => `\`${other}\``)) : element("p", "jq-note", "None."));
    return [
      element("h2", "", path),
      ...(editable ? [] : [element("p", "", element("span", "jq-badge", "engine"), " You can read this file, but not change it.")]),
      paragraph(what),
      button({ icon: Code, label: "Show the code", onClick: () => options.onShowCode({ path }) }),
      ...(inside.length > 0 ? [element("h3", "", "Functions in this file"), functionTable(inside)] : []),
      ...(contents.length > 0 ? [element("h3", "", "What is in this file"), element("ul", "jq-function-list", ...contents.map((part) => {
        const show = element("button", "jq-link", part.name);
        show.title = "Show the code";
        show.addEventListener("click", () => options.onShowCode({ path, part: part.name }));
        const item = element("li", "", element("code", "", show), element("p", "", ...rich(part.what)));
        item.toggleAttribute("data-current", part.name === current);
        return item;
      }))] : []),
      element("h3", "", "Files it uses"),
      names(own(uses.get(path)!)),
      element("h3", "", "Files that use it"),
      names(usedBy),
    ];
  }

  function functionPage(id: string): Node[] {
    const info = functions.find((item) => item.id === id)!;
    const { what, when, steps, hints, checks } = guide.functions[id]!;
    const names = (ids: string[], none: string) =>
      ids.length > 0 ? list("ul", ids.map((other) => `\`${other}\``)) : element("p", "jq-note", none);
    const { given, returns } = parts(info.signature);
    const examples = checks.filter((check) => check.example).map(({ args, returns }) => element(
      "li", "", element("code", "", `${id}(${args.map((value) => describe(value).text).join(", ")})`),
      " returns ", element("code", "", describe(returns).text),
    ));
    return [
      element("h2", "", id, " ", badge(progress.status(id))),
      element("pre", "", element("code", "", info.signature)),
      result(id),
      element("div", "jq-actions",
        button({ icon: Code, label: "Show the code", onClick: () => options.onShowCode({ id }) }),
        button({ icon: ListChecks, label: "Check", variant: "brand", hint: `Check only ${id}`, onClick: () => options.onCheck(id) }),
        button({ icon: Table, label: "See the tests", onClick: () => options.onTests(id) })),
      element("h3", "", "What it does"),
      paragraph(what),
      element("h3", "", "What it is given, and what it returns"),
      element("ul", "", ...given.map(({ name, type }) => element("li", "", "Given ", element("code", "", name), ": ", typeName(type))),
        element("li", "", "Returns ", typeName(returns))),
      element("h3", "", "When the game uses it"),
      paragraph(when),
      element("h3", "", "Examples"),
      element("ul", "jq-examples", ...examples),
      element("h3", "", "How to build it"),
      list("ol", steps),
      ...hints.map((hint, i) => element("details", "jq-hint",
        element("summary", "", `Hint ${i + 1} of ${hints.length}`), paragraph(hint))),
      element("h3", "", "Functions it can use"),
      names(info.uses, "None. This one stands on its own."),
      element("h3", "", "Functions that use it"),
      names(info.usedBy, "None. The engine calls it directly."),
    ];
  }

  /** How the last check went. */
  function result(id: string): HTMLElement {
    const box = element("div", `jq-result jq-${progress.status(id)}`);
    box.setAttribute("role", "status");
    const last = progress.result(id);
    if (progress.status(id) === "blank") {
      box.append("Write this function, then press Check.");
    } else if (progress.status(id) === "unfinished") {
      box.append("Not passing yet. Press Check to see why.");
    } else if (!last) {
      box.append("Checking…");
    } else {
      box.append(element("strong", "", `${last.passed} of ${last.total} checks pass`));
      if (last.failure) {
        box.append(element("p", "", `Not yet: ${last.failure.name}.`), element("p", "", last.failure.detail));
      }
    }
    return box;
  }

  function navigation(): HTMLElement {
    const at = page.kind === "function" ? functions.findIndex((item) => item.id === (page as { id: string }).id) : -1;
    const path = page.kind === "file" ? page.path : functions[at]?.path;
    const trail = element("div", "jq-trail",
      link("Overview", { kind: "overview" }), " · ", link("How the code is organised", { kind: "structure" }));
    if (path) trail.append(" · ", link(path, { kind: "file", path }));
    if (at >= 0) trail.append(` › ${functions[at]!.id}`);
    const nav = element("nav", "jq-guide-nav", trail);
    nav.setAttribute("aria-label", "Guide");
    const go = (label: string, icon: typeof ArrowLeft, target: FunctionInfo | undefined) => {
      const item = button({
        icon, iconOnly: true, label, hint: target ? `${label}: ${target.id}` : label,
        onClick: () => target && open({ kind: "function", id: target.id }),
      });
      item.disabled = !target;
      return item;
    };
    nav.append(
      go("Previous function", ArrowLeft, at > 0 ? functions[at - 1] : undefined),
      go("Next function", ArrowRight, functions[at + 1]),
    );
    return nav;
  }

  function render(): void {
    // Keep the hints that are open, unless this is another page.
    const key = JSON.stringify(page);
    const openHints = node.dataset.page === key
      ? [...node.querySelectorAll<HTMLDetailsElement>(".jq-hint")].map((hint) => hint.open)
      : [];
    const content = page.kind === "overview" ? overview() : page.kind === "structure" ? structurePage() : page.kind === "file" ? filePage(page.path, page.part) : functionPage(page.id);
    node.replaceChildren(navigation(), element("div", "jq-guide-body", ...content));
    node.dataset.page = key;
    node.querySelectorAll<HTMLDetailsElement>(".jq-hint").forEach((hint, i) => (hint.open = openHints[i] ?? false));
  }

  progress.onChange(onceReleased(node, () => {
    const { scrollTop } = node;
    render();
    node.scrollTop = scrollTop;
  }));
  render();

  return { node, open };
}
