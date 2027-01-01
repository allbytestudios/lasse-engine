// The nodes of one running scene, next to its picture. Each view of a scene has its own, because two running scenes can differ.
import { endings, type Inspected, type Listed, type Player, type Value } from "@lasse-engine/player";
import { button, element, icon } from "@lasse-engine/studio/src/parts";
import { ChevronRight, ListTree, SquareDashedMousePointer } from "lucide";

/** With more nodes than this, only the first branch is open at the start. */
const FEW = 30;

/** A node with what the page needs to know it again in the next run. */
export interface Branch extends Listed { key: string; parent: string | undefined; has: boolean }

/** Gives every node a name that stays the same from run to run: the names down to it, with a number when several next to each other have the same. */
export function branchesOf(nodes: readonly Listed[]): Branch[] {
  const above: Branch[] = [], used = new Map<string, number>();
  return nodes.map((node, i) => {
    above.length = Math.min(above.length, node.depth);
    const parent = above.at(-1)?.key, path = parent === undefined ? "" : `${parent}/${node.name}`, count = (used.get(path) ?? 0) + 1;
    used.set(path, count);
    const branch = { ...node, key: count === 1 ? path : `${path}#${count}`, parent, has: (nodes[i + 1]?.depth ?? 0) > node.depth };
    above.push(branch);
    return branch;
  });
}

interface NodesOptions {
  title: string;
  player: Player;
  openFile(path: string, at?: string): void;
}

export function createNodes({ title, player, openFile }: NodesOptions) {
  const place = element("div", "ws-nodes"), tree = element("ul", "ws-tree"), details = element("div", "ws-values"), problem = element("p", "ws-naming-problem"), empty = element("p", "ws-quiet", "Run the scene to see its nodes.");
  tree.setAttribute("role", "tree");
  tree.setAttribute("aria-label", `Nodes of ${title}`);
  details.setAttribute("role", "group");
  problem.setAttribute("role", "alert");
  place.hidden = true;

  let branches: Branch[] = [], files: Record<string, string> = {}, values: Value[] = [], shownFor: string | undefined;
  /** What someone opened or closed. Everything else follows from `isOpen`. */
  const turned = new Map<string, boolean>();
  let chosen: string | undefined, picking = false;

  const isOpen = ({ key, depth, scene }: Branch) => turned.get(key) ?? (depth === 0 || (scene === undefined && branches.length <= FEW));
  const shown = () => {
    const open = new Set<string | undefined>([undefined]);
    return branches.filter((one) => {
      if (!open.has(one.parent)) return false;
      if (one.has && isOpen(one)) open.add(one.key);
      return true;
    });
  };
  const branch = () => branches.find(({ key }) => key === chosen);

  function choose(key: string | undefined): void {
    chosen = key;
    problem.textContent = "";
    player.choose(branch()?.id);
    draw();
  }

  function pick(on: boolean): void {
    picking = on;
    player.pick(on);
    target.appearance = on ? "accent" : "plain";
    target.setAttribute("aria-pressed", String(on));
  }

  const rows = new Map<string, HTMLLIElement>();
  function draw(): void {
    const list = shown(), held = tree.contains(document.activeElement), at = list.some(({ key }) => key === chosen) ? chosen : list[0]?.key;
    empty.hidden = branches.length > 0;
    const now = list.map((one) => {
      const { key, depth, name, kind, scene, visible, scripts, has } = one, open = has ? isOpen(one) : undefined, looks = JSON.stringify([name, kind, scene, scripts, has]);
      let row = rows.get(key);
      if (row?.dataset.looks !== looks) {
        row = element("li", "ws-node", has ? icon(ChevronRight) : element("span", "ws-no-arrow"), element("span", "ws-node-name", name), element("span", "ws-note", scene === undefined ? kind : `${scene}${endings.scene}`));
        row.dataset.looks = looks;
        row.setAttribute("role", "treeitem");
        row.addEventListener("click", ({ target }) => {
          if (has && row!.firstElementChild!.contains(target as Node)) turn(key);
          else choose(key);
          row!.focus();
        });
        row.addEventListener("dblclick", () => { if (has) turn(key); });
        rows.set(key, row);
      }
      row.dataset.key = key;
      row.style.setProperty("--depth", String(depth));
      row.setAttribute("aria-level", String(depth + 1));
      row.setAttribute("aria-selected", String(key === chosen));
      if (open === undefined) row.removeAttribute("aria-expanded");
      else row.setAttribute("aria-expanded", String(open));
      row.toggleAttribute("data-hidden", !visible);
      row.title = visible ? "" : "Hidden";
      row.tabIndex = key === at ? 0 : -1;
      return row;
    });
    for (const [key, row] of rows) if (!now.includes(row)) rows.delete(key);
    // Moving a row takes the focus and the scroll position with it, so only what is different is touched.
    if (now.length !== tree.childElementCount || now.some((row, i) => tree.children[i] !== row)) tree.replaceChildren(...now);
    if (held && !tree.contains(document.activeElement)) rows.get(at ?? "")?.focus({ preventScroll: true });
  }

  function turn(key: string, open?: boolean): void {
    const one = branches.find((other) => other.key === key);
    if (!one?.has) return;
    turned.set(key, open ?? !isOpen(one));
    draw();
  }

  tree.addEventListener("keydown", (event) => {
    const list = shown(), key = (document.activeElement as HTMLElement | null)?.dataset.key, i = list.findIndex((one) => one.key === key), one = list[i];
    if (!one || event.ctrlKey || event.metaKey || event.altKey) return;
    const open = one.has && isOpen(one), go = (to: string | undefined) => {
      if (to === undefined) return;
      choose(to);
      rows.get(to)?.focus();
      rows.get(to)?.scrollIntoView({ block: "nearest" });
    };
    if (event.key === "ArrowDown") go(list[i + 1]?.key);
    else if (event.key === "ArrowUp") go(list[i - 1]?.key);
    else if (event.key === "Home") go(list[0]!.key);
    else if (event.key === "End") go(list.at(-1)!.key);
    else if (event.key === "ArrowRight") one.has && !open ? turn(one.key, true) : open && go(list[i + 1]?.key);
    else if (event.key === "ArrowLeft") open ? turn(one.key, false) : go(one.parent);
    else if (event.key === "Enter" || event.key === " ") go(one.key);
    else return;
    event.preventDefault();
  });

  const fields = new Map<string, HTMLInputElement>();
  const link = (text: string, path: string, at?: string) => {
    const node = element("button", "ws-link", text);
    node.type = "button";
    node.addEventListener("click", () => openFile(`/${path}`, at));
    return node;
  };

  /** The values of the chosen node. Only its numbers change while it runs, so a field that someone is in stays. */
  function drawValues(): void {
    const one = branch(), looks = one && JSON.stringify([one.key, one.id, one.scene, one.scripts, files, values.map(({ name, script, open, value }) => [name, script, open, typeof value])]);
    if (looks !== shownFor) {
      shownFor = looks;
      fields.clear();
      details.replaceChildren();
      if (!one) return;
      details.setAttribute("aria-label", `Values of ${one.name}`);
      const folder = player.current?.build.folder ?? "";
      details.append(element("h3", "", one.name), element("p", "ws-note", one.kind, ...(one.scene === undefined ? [] : [", ", link(`${one.scene}${endings.scene}`, `${folder}${one.scene}${endings.scene}`)])));
      for (const script of [undefined, ...one.scripts]) {
        if (script !== undefined) details.append(element("h4", "", files[script] === undefined ? script : link(script, files[script], script)));
        for (const value of values.filter((each) => each.script === script)) {
          const field = element("input"), { name, open } = value;
          field.type = typeof value.value === "boolean" ? "checkbox" : typeof value.value === "number" ? "number" : "text";
          if (field.type === "number") field.step = "any";
          if (field.type === "checkbox") field.disabled = !open;
          else field.readOnly = !open;
          field.addEventListener("change", () => {
            problem.textContent = "";
            if (field.type === "number" && field.value.trim() === "") return fill(true);
            player.change(one.id, name, field.type === "checkbox" ? field.checked : field.type === "number" ? Number(field.value) : field.value, script);
          });
          field.addEventListener("keydown", ({ key }) => {
            if (key === "Escape") fill(true);
          });
          fields.set(`${script ?? ""} ${name}`, field);
          details.append(element("label", "", element("span", "", name), field));
        }
      }
    }
    fill();
  }
  function fill(also = false): void {
    for (const { name, script, value } of values) {
      const field = fields.get(`${script ?? ""} ${name}`);
      if (!field || (!also && field === document.activeElement && field.type !== "checkbox")) continue;
      if (typeof value === "boolean") field.checked = value;
      else if (field.value !== String(value)) field.value = String(value);
    }
  }
  // What the scene made of a value is shown as soon as someone leaves the field.
  details.addEventListener("focusout", () => setTimeout(fill));

  const target = button({ icon: SquareDashedMousePointer, label: "Choose in the picture", hint: "Click something in the picture to choose its node. Click again for what is behind it", iconOnly: true, onClick: () => pick(!picking) });
  target.setAttribute("aria-pressed", "false");
  place.append(element("div", "ws-nodes-top", element("h2", "", "Nodes"), target), empty, tree, problem, details);

  const toggle = button({ icon: ListTree, label: "Nodes", hint: "Show or hide the nodes of this scene", onClick: () => show(place.hidden === true) });
  toggle.setAttribute("aria-pressed", "false");
  function show(open: boolean): void {
    place.hidden = !open;
    toggle.setAttribute("aria-pressed", String(open));
    toggle.appearance = open ? "accent" : "filled";
    if (!open) pick(false);
    player.inspect(open);
    if (open) player.choose(branch()?.id);
  }

  return {
    place, toggle,
    hear(news: Inspected): void {
      if (news.type === "nodes") {
        const before = branch();
        branches = branchesOf(news.nodes);
        ({ files } = news);
        const found = branch();
        // The same place in the tree after a new run, which is another node.
        if (found && found.id !== before?.id) player.choose(found.id);
        draw();
        drawValues();
      } else if (news.type === "node") {
        // One that is gone isn't chosen any more, but its place is still remembered for the next run.
        if (news.id !== undefined && news.id !== branch()?.id) return;
        ({ values } = news);
        drawValues();
      } else if (news.type === "picked") {
        const one = branches.find(({ id }) => id === news.id);
        for (let up = one?.parent; up !== undefined; up = branches.find(({ key }) => key === up)?.parent) turned.set(up, true);
        chosen = one?.key;
        problem.textContent = "";
        draw();
        drawValues();
        rows.get(chosen ?? "")?.scrollIntoView({ block: "nearest" });
      } else problem.textContent = news.message;
    },
    /** Another run is there, or none any more. */
    began(): void {
      branches = [];
      values = [];
      if (place.hidden) return;
      if (player.current) {
        player.inspect(true);
        player.pick(picking);
      } else {
        draw();
        drawValues();
      }
    },
  };
}
