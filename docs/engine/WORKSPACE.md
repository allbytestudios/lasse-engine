# One frame for a project

State on 2027-01-02: built and tested, in `packages/workspace`: files, tabs, breadcrumbs, up to three splits with their own tabs, and notebooks, code and running scenes as kinds of tabs (`PLAYER.md` has the last two). The examples are `#project` and `#play` in the playground. **The form of a project is a draft** until everyone who uses it agrees.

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
- **`"given": true`** on a file or a folder says that it is ready-made (section 4). A folder counts for everything in it, and the nearest mark counts, so `"given": false` makes an exception.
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

`node scripts/check-notebooks.mjs --project project.json` checks all notebooks of a project, and that their ids and titles are the same in the list. It also runs their tests for the project's files. With `--finished folder`, which only needs the files that are different or new in the end, and an empty file for each one that should be gone, each of these tests must fail with the files that the project starts with, and pass with the finished ones.

**On a phone held sideways** a running game takes the whole page (`turned.ts`), because there is no room for it and its tools. Turning the phone upright or the button in the corner brings the tools back, and another button in the bar fills the page again. In a notebook it only happens to a game that someone is playing. A mistake also brings the tools back. A tablet has room for both and keeps its tools. The bar of the browser goes when the phone turns, or else with the next tap. iPhones don't let a page do that: there a game only has no bar when the page was added to the home screen.

## 3. Files that move

With `files` (`PLAYER.md`), and `"names": "files"`, people can arrange the project in the list. Right-click, Shift+F10 or the button on a row opens the menu; F2 renames and Delete deletes. A file or a folder can also be dragged into a folder. A `/` in a name makes folders: `battle/rules.ts`. All of it is kept in the browser like changed code, and "Start the project again" undoes it.

**Whatever names a file is changed with it:**

| | |
|---|---|
| Imports | In every file, also `import type` and `export … from`. They keep their form, with or without `.ts` |
| Scenes | `scene` and `room` in scene files and `game.json`, its `start`, and `world.go("…")` and `world.add("…")` in code. Names count from the folder of the game |
| Names of nodes | A node that had its name from its scene gets it written down, so `find("bear")` still works |
| Notebooks | **They aren't changed.** The project remembers where each file went, so tests, links and `scene("…")` still find it. Tests and links mean the file that was there at first, before one that is there now. A program means the one that is there now |
| Everything else | Another text that is the same as the name of a scene may mean something else. It stays, and a message says where to look: the file, the line and the text |

- **Tabs stay with their files,** with their place, their undo and what runs in them. A scene that runs goes on with its old build until the next Run.
- **Start again** on one file brings back its first version, with the names as they are now, so its imports still work.
- Names have letters from a to z, digits, `-`, `_` and an ending that something can open. Two names that only differ in capital letters are the same file on many computers, so that isn't allowed.
- A folder that has become empty stays until someone deletes it.
- Deleting asks first, and says which files still use it.
- If the project itself gets a new file where someone has made one, theirs gets another name, and nothing is lost.

`names.ts` in `packages/player` finds and repairs the names, and needs no page. A kind of tab can have `moved`, to stay open when its file moves, and `fresh`, for what a new file begins with.

Not yet: undoing a single move or deletion, moving several files at once, pictures and sounds as files, and hints about the structure.

## Following names

Ctrl+click or F12 on a name goes to where it is made, also in another file of the same game, and there it lists where the name is used. It works in ready-made files too. It knows variables, functions, classes and types, and not the properties of something, such as `this.health`. A name from the engine leads to its import. After a dot, it suggests what a value has when its type is in one of the game's files.

## 4. Ready-made files

A project can come with files that aren't someone's task. They can be read, selected, copied and run, and the files that are someone's own stand out from them.

- In the list and on the tabs they are quieter, with a small lock. A folder has the lock when everything in it is ready-made.
- They can't be changed, renamed, moved or deleted by accident. Typing only says why nothing happens. When a file that they name moves, they are still repaired.
- **Edit anyway**, above the text and in the file's menu, unlocks one file. It is remembered. **Start again** brings back the ready-made version and locks it.
- Someone who changed a file before the project marked it keeps their version, unlocked.
- New files can be made anywhere.
- Mark code, data and scenes. A notebook is for writing in, and the mark only keeps it from being moved or deleted.

The page passes the marks on: `Files.start({ paths, given: givenIn(project), … })`. Forgetting it is an error. The lock is against accidents, and isn't protection.

## 5. A new kind of tab

A `Kind` has a name, the ending of its files, an icon, and `open(place, source, context)`. That is all the frame knows about it, so a new kind doesn't change the frame. `notebooks.ts` is the example.

## 6. Next steps

1. Folding headings, and collapsing all of them, in notebooks.
2. Editing scenes and pictures by eye: the editor in `packages/editor` has a frame and a project file of its own today. This is the largest part.
