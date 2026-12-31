// A dummy project with several files, for trying the frame around them. Open it at `#project`.
import { browserStore, wordsFrom } from "@jacquard-engine/notebook";
import { forgetWorkspace, mountWorkspace, notebooks, readProject } from "@jacquard-engine/workspace";
import dummy from "./dummy.jnote?raw";
import other from "./other.jnote?raw";
import list from "./project.json";

const texts: Record<string, string> = { "dummy.jnote": dummy, "other.jnote": other };
const project = readProject(list);
const words = wordsFrom({ const: { title: "const", what: "A dummy text about `const`.", topic: "other.jnote#two" }, let: { title: "let", what: "A dummy text about `let`.", topic: "nowhere.jnote" } });

export async function mountProject(page: HTMLElement): Promise<{ destroy(): void }> {
  const store = await browserStore("playground");
  page.replaceChildren();
  const events: string[] = [], state = { failing: false };
  const workspace = mountWorkspace(page, {
    project, remember: "playground", progress: { other: { passed: 0, total: 1 }, outside: { passed: 2, total: 3 } },
    kinds: [notebooks({ store, words })],
    home: { label: "Playground", onClick: () => (location.hash = "") },
    onLink: ({ link }) => events.push(`link ${link}`),
    load: async ({ path }) => {
      events.push(`load ${path}`);
      if (state.failing) throw new Error("no connection");
      return texts[path!]!;
    },
    onShow: ({ file, at }) => events.push(`show ${file.id}${at === undefined ? "" : `#${at}`}`),
  });
  Object.assign(window, { workspace: { view: workspace, events, state, forget: () => forgetWorkspace("playground") } }); // for the browser checks
  return workspace;
}
