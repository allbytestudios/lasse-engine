# One frame for a project

State on 2026-12-31: built and tested, in `packages/workspace`: files, tabs, breadcrumbs, up to three splits with their own tabs, and notebooks, code and running scenes as kinds of tabs (`PLAYER.md` has the last two). The examples are `#project` and `#play` in the playground. **The form of a project is a draft** until everyone who uses it agrees.

A game is a project, and so is a book of lessons. The frame shows any project, and knows only folders and files. What is in a project decides what can be seen, so someone with only notebooks never sees tools for making games.

## 1. What a project looks like

One list, `project.json`. `readProject` checks it, and every mistake says where it is.

```json
{
  "project": 1,
  "title": "My project",
  "open": ["start"],
  "files": [
    { "id": "start", "title": "Read this first", "path": "start.jnote" },
    { "title": "Loops", "number": "2", "files": [
      { "id": "while", "title": "While", "path": "loops/while.jnote", "number": "2.1" },
      { "id": "for", "title": "For", "number": "2.2", "note": "Coming soon" }
    ] }
  ]
}
```

- **`id` never changes.** Tabs, links and progress are kept under it, whatever happens to the title, the path or the place. For a notebook, use the `id` in the file itself.
- **A file without a `path` isn't there yet.** It is listed with its `note`, and can't be opened.
- **A `link` instead of a `path`** is something that the page around it opens, such as a page elsewhere on the site. The list shows it with its progress, and `onLink` hears when someone chooses it.
- `data` can be on a file, a folder and the project. The page keeps there what it wants to know itself, such as which file is the last one of a chapter. The frame never looks at it. Any other unknown name is a mistake, so that typing errors are noticed.
- Folders can be in folders. With an `id`, which no file or other folder has, the frame remembers whether they are open. They are only for showing; `path` says where a file really is, and links between files use that.
- **`"names": "files"`** shows the files as VS Code does: real names with their endings, in their real folders, folders first and then by name, in the list and on the tabs. `title` and `number` then only matter to the page around it, which gets them in `onShow`. Without it, the list shows the titles in the order of `files`, which is right for a book.
- `number` is only shown. The frame doesn't count.
- The ending of the path decides which view opens a file. `kind` says it for a file where that isn't enough.
- `open` is for someone who comes for the first time. A list for each split puts files next to each other: `[["lesson"], ["rules", "field"]]`.
- A small game at the end of a chapter can be a folder with its files. Whether it can also be a project of its own that another one links to is open.

## 2. Showing it

```ts
import { mountWorkspace, notebooks, readProject } from "@lasse-engine/workspace";

const workspace = mountWorkspace(parent, {
  project: readProject(list),
  load: async ({ path }) => (await fetch(`/book/${path}`)).text(),
  kinds: [notebooks({ store, words })],
  open: "while", at: "try-it",
  progress: { start: { passed: 3, total: 4 } },
  home: { label: "My site", onClick: leave },
  remember: "my-project/person",
  onShow: ({ file, at }) => { … },
  onLink: ({ link }) => { … },
});
workspace.show("for");
workspace.destroy();
```

| | |
|---|---|
| Loading | `load` is asked for a file when it is shown for the first time. Tabs from the last visit wait until someone goes to them. If it fails, the tab offers to try again |
| The address | The frame never touches it. `onShow` says what is in front, and `show` brings a file to the front, such as after Back |
| Tabs of the last visit | Kept in this browser under `remember`. `open` comes to the front, and they stay behind it. Use another name for each person, and `forgetWorkspace(name)` when a person is removed, after closing the frame |
| Progress | The page gives it for all files. Open files keep their own up to date. It is only shown, and nothing is ever locked |
| Leaving | The first breadcrumb calls `home.onClick` |
| The whole project | `actions` are buttons below the list of files. `startAgain(bench)` is one: after a question, it brings back every file as it was at first. Notebooks keep their programs and progress |

It fills `parent`, which needs a height. Going back to a tab finds the same place, programs and results, because its page stays there. Closing a tab ends what runs in it; the notebook keeps the programs.

**Splits:** up to three next to each other, each with its own tabs above what it shows, and any kind of file in each.

- Drag a tab to another row of tabs, into a split, or to the edge of a split to make a new one. The menu on a tab does the same: right-click, Shift+F10, or the button at the end of the row.
- A split goes away with its last tab. The bars between splits can be moved, also with the arrow keys.
- Files open in the split that was used last. A kind can open one next to itself with `openBeside`, as Run does.
- A running scene goes on while its tab moves. Its panel never changes its place in the page, only where it is shown, because a browser loads a frame again when it is moved.
- All of it is remembered. Under 1,100 pixels there are two splits, and the last ones share a place until there is room again.

Under 700 pixels wide, one thing is shown at a time: the files lie behind a button, and a list to choose from takes the place of the tabs. That counts the width of the frame, not of the window.

With the keyboard: arrows, Home and End go from tab to tab, Delete closes one, Escape closes the files on a narrow screen. Ctrl+S does nothing, because everything is saved by itself.

`node scripts/check-notebooks.mjs --project project.json` checks all notebooks of a project, and that their ids and titles are the same in the list. It also runs their tests for the project's files. With `--finished folder`, which only needs the files that are different in the end, each of these tests must fail with the files that the project starts with, and pass with the finished ones.

## 3. A new kind of tab

A `Kind` has a name, the ending of its files, an icon, and `open(place, source, context)`. That is all the frame knows about it, so a new kind doesn't change the frame. `notebooks.ts` is the example.

## 4. Next steps

1. Folding headings, and collapsing all of them, in notebooks.
2. Editing scenes and pictures by eye: the editor in `packages/editor` has a frame and a project file of its own today. This is the largest part.
