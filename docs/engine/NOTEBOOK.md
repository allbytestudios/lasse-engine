# The notebook

An editor in the browser, in the style of Jupyter but not tied to it: text, code and results together, in cells that run one by one. It is a general tool of the engine.
**This page is its spec. The engine has the tool, never the notebooks:** those belong to the projects that use it.

State on 2026-12-31: steps 1 to 3 and 5 of section 7 are built, in `packages/notebook`. The course still uses the older code in `packages/studio/src/lessons`.

| For | Use |
|---|---|
| Showing a file on a page | `mountNotebook(parent, source, options)` from `@lasse-engine/notebook/src/view`. Options: `store`, `at`, `words`, `books`, `file`, `onProgress`, `onOpen` |
| Keeping what people do | `browserStore(person)`, `memoryStore()`, or an own `{ load, save }` |
| Reading files without a page | `readNotebook`, `programsOf`, `progressIn` from `@lasse-engine/notebook` |
| Checking files | `npm run check:notebooks -- one.jnote two.jnote`, with `--words words.json` also whether every word and sign has an explanation, and with `--books books.json` whether every book in `{later 205}` is in that list |
| Explaining words and signs | `wordsFrom(texts)` as the option `words`. The texts belong to the project. Its `topic` can be a link such as `maps.jnote#total`. The keys `method` and `constructor` have the texts for those in a class or an object |
| Trying it | `#notebook` in the playground, also with a file of your own |

Not there yet: editing a file (N1, N19), a run limit that can be set (N2), sorting and charts (N4), a seed (N10), stepping (N12).

## 1. What people use it for

| Use | What someone does |
|---|---|
| **Explore** | Try a few lines, look at the result, change them, run them again |
| **Analyze** | Load results or logs, filter and group them, see them as a table or a chart |
| **Simulate and balance** | Run something many times with other numbers, compare, and keep the numbers that work |
| **Explain** | Tell a story in text with code that the reader can run and change |
| **Teach** | The same, with test cells that say whether the reader's code does what it should |
| **Report** | Keep the question, the code and the answer in one file, so that someone else gets the same result |

People and AI use the same notebooks, with the same results.

## 2. What it does

| | Requirement |
|---|---|
| **N1** | Cells with text and cells with TypeScript, in one order. Add, move, change and delete them |
| **N2** | Run one cell, all of them, or all up to here. Stop at any time. A run that never ends stops by itself and says why; the limit is a setting, so that long simulations still work |
| **N3** | A cell can use what the cells above it made. **The order of running never matters:** the result is the same as running everything from the top. Which cells "above" are is set in the file: under the same title, or in the whole file (section 5) |
| **N4** | Output under its cell: printed lines, values, errors in plain words with their line and JavaScript's own message, tables, charts, and progress of a long run |
| **N5** | A result says when it is out of date, because something above it changed |
| **N6** | A notebook is a file of our own format, `.jnote`. It can be read, compared and written without the editor. Results aren't mixed into the code |
| **N7** | The editor of the studio: following names, suggestions, explanations, type checking on request |
| **N8** | Code runs in the sandbox, always. It can't reach the page, its storage or its cookies. It gets only the data and functions that the project hands to it |
| **N9** | It also runs without a page, with the same results: for tests, and for AI, which reads them as text |
| **N10** | Chance comes from a seed that is shown, so that a run can be repeated |
| **N11** | Code can be run again with other starting values, or with a function, object or class swapped for another one, without changing its text. Balancing tries out numbers this way, and a project can check code with it |
| **N12** | Stepping through a run, forward and back, with its variables. **Debug**, beside Run, opens the debugger below the program: closed at first, and remembered on the device. A click left of a line number sets a breakpoint (F9), and without one it stops at the first line, or where an error came from. In a method, `this` is among the variables, with its private fields. F8 continues, F10 and F11 step over and into, Shift+F11 steps out. It is a recording (`debug.ts`, `view/debugger.ts`), so variables can't be changed, async functions aren't followed, and scenes don't open. Not yet: files of a project, and tests |
| **N13** | A red line only where the code can't run. No warnings and no style advice |
| **N14** | Works under a strict security policy and makes no requests to other sites. Heavy parts, such as the type checker, load only when a notebook needs them |
| **N15** | A run gives its results as data too: the printed lines, the error with its line, and what the program's own variables hold at the end, maps included |
| **N16** | Lines can be tried against the types of a program, without running them: which are allowed, and which are type errors |
| **N17** | A click on a main title (`##`) folds everything up to the next one, and says how many of its tasks are done. Everything is open at first, and nothing folds by itself. The choice is remembered on the device. Links, Shift+Enter and the browser's search open what they lead into, and a scene inside stands still. A changed cell can get its first code back |
| **N18** | A test cell says what must be true, and shows whether it is: "the player wins 45 to 55% of the fights". A notebook knows how many of its test cells pass, without those in optional parts. Nothing is ever locked because of it |
| **N19** | Two ways to open a file. **Reading:** code can be changed and run, and everything else stays as it is; the changes are saved apart from the file. **Editing:** everything can be changed, and the file itself is saved |
| **N20** | Works with the keyboard alone, with a screen reader, and on a screen 375 pixels wide |

## 3. What it is not

- **Not a place for content.** No lessons, reports or balance sheets in the engine's repo.
- **Not a course.** It doesn't know chapters, learners or what comes next. Test cells are the only part that lessons and balancing share.
- **Not a game.** Boards and games that react to keys or clicks are made with the engine and run in the game view, next to the notebook.
- **Not a game editor.** Rooms, shapes and pictures have their own tools. Code that belongs to a game goes into the game's files, not into cells.
- **Not a server.** It runs in the browser. No accounts, no running in a cloud, no two people in one notebook at the same time.
- **Not Jupyter itself.** TypeScript only, no Python and no kernels to install.
- **Not a spreadsheet or a dashboard.** A table shows data. Changing data happens in code.

## 4. The contract with a project that uses it

| The notebook gives | The project brings |
|---|---|
| Cells, running, output, the sandbox | The notebooks |
| Putting it on a page, **given a notebook**, and taking it off again. `run` and `stop`. Events for "ran", "changed", "selected" and "opened another one" | Where notebooks and changes are saved |
| Places for own parts: own kinds of cells, a side bar, a bar on top, a sign on a cell | What goes there, such as navigation |
| Colors and sizes as settings | Its own look |
| Data and functions for the code, once they are handed over | Which ones |
| Reading a notebook without a browser, such as while a site is built | |
| Showing the notebooks it is given | Which ones are released, and who sees a preview |
| The card that explains a word in the code | Its own words, if it wants others |

- A project uses only this, never the inside. What is missing is asked for here and becomes part of the spec, or it stays with the project.
- An own part can't switch off N3 or N8.
- The contract has a version number. A change that breaks a project raises it.

## 5. The file: `.jnote`

Markdown with a few additions, so that people and AI can read, write and compare it.

| Part | How it is written |
|---|---|
| About the file | Lines between `---` at the top: `jnote: 1` (the version of the format), `id`, `title`, `goal`, `license`, `types: yes`, `released: no`, `shares: file`, `bits: no` |
| A title | `## Title`, with a name that never changes when something is saved under it: `## Title {#name}` |
| An optional part | `## Title {optional}`, with everything under it |
| A program | A block marked `ts` |
| A closed program | A block marked `ts closed`, with only functions and types. Programs below it can use them, but the page shows just the comment above each function and its first line. It can't have a test. **It isn't secret:** the code is in the file, so whoever looks for it finds it |
| A test | A block marked `test`. It belongs to the nearest program above it, under the same title, that isn't a solution |
| A test for a file of the project | A block marked `test rules/score.ts`. It needs no program above it. The file can import other files of the project, and a mistake in one of those is shown with its name and line. Packages can't be imported. When someone has moved the file, the test still finds it |
| A test for things in the project, wherever they are | A block marked `test find addTax, addShipping`. It looks through all files for the one that exports each name, and says so when there is none, when `export` is missing, or when two files have it. It can't use `given` or `swap` |
| A link to a file of the project | `[rules.ts](rules.ts#damageOf)`. In a project it opens beside the notebook, at what has that name in the file, or at a line: `#12`. A method is `#Battle.attack`, or `#attack` when only one thing has that name. The checker names links that lead nowhere |
| A fold | From `::: Title` to `:::`, with text and code inside |
| Something for later | From `::: Topic {later 205}` to `:::`: a marked box that is always open, about something that a later book explains. Only text, no programs. `{later}` when the book isn't decided yet |
| A word for later | `[word]{later 205}` or `[word]{later}` in a text: a small sign behind the word, with a card that says which book explains it. The option `books` has the titles, `{ "205": "Title" }`. Neither counts as progress |
| A solution | A block marked `ts solution`. It must pass the tests above it, and no other program sees it |

A test has cases. Each starts with its name, and its lines are indented by two spaces:

| Line | Meaning |
|---|---|
| `given a = 5` | Runs the program with another starting value |
| `expect a is 5` | What a variable holds at the end |
| `expect a > 5` | A question about the variables that must be true |
| `fails readAge("x") with "x"` | The call must stop with an error, and its message must contain this text |
| `prints "text"` | One printed line. All of them, in order |
| `allows code` and `refuses code` | A line that the program's types must accept or reject |
| `calls a, b.c` and `leaves out d` | Which functions the program's own code must call, and which it may not. Comments and text don't count, so a call that is commented out is left out. If `leaves out` fails, the message doesn't name the function, because finding it can be the task. "Show the test" does |
| `swap name`, with code indented below it | Runs the program with another version of a function, an object or a class |

Rules that keep it safe and predictable:

- **What programs share.** Normally a program sees the ones above it under the same title. With `shares: file` it sees all above it in the file. An analysis loads its data once and uses it everywhere, so it needs that.
- **A single `&` or `|`** works on the bits of a number, and beginners write it for `&&` or `||`. With `bits: no` it is an error, so that the program doesn't run with a wrong answer.
- **No HTML in the text.** It is shown as it was typed, because a file can come from anyone. Links open only `https` pages, other notebooks and games of the project.
- **A mistake in a file is an error with its line,** never silently left out: an unknown word in `{ }`, a fold without an end, a test without a program, a name that is used twice.
- **A program checks every file without a page:** each solution passes, the first code doesn't, and every test that counts is under a title with a name.
- **A newer version than the notebook knows** is refused with a clear message. Older versions always open.

## 6. How it is tested

- With small notebooks of **dummy data** that exist only for tests: one for each requirement, and one with every kind of cell and output. They teach nothing and mean nothing.
- With one dummy project that adds its own kind of cell and side bar, so that the contract is tested without knowing a real user.
- Real notebooks are tested by the projects that own them.

## 7. From today's code to this

1. **A package of its own,** `packages/notebook`, which knows nothing about lessons. First the part without a page: reading a file, finding mistakes, and writing it again without changing anything.
2. **Showing it:** text, tables, folds, and programs that run. With the public entry, the events and the store for a site.
3. **Test cells,** with everything that today's lesson code can check.
4. **The lessons that exist are converted by a script,** where they live. The site shows them with the new notebook. Only then is the old lesson code removed here, with its three small games kept until they are engine games.
   **Nothing that people saved may get lost:** same names in the browser's storage and same ids, with a test that opens what the version before has saved.
5. **Swapping objects and classes** (N11; functions come in step 3).
6. **The notebook as a view next to a game,** with tests against a file of the game. This needs one project for all views.
7. Then stepping (N12), editing (N1, N19), charts (N4) and a seed (N10).

## 8. To decide

- How long a run may take, and how results of long runs are kept. Proposal: keep a result until something above it changes.
- Writing a value back into the project, for balancing. Proposal: the notebook offers the change, and the project decides whether and how to make it.
