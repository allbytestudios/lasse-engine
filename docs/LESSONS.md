# Lessons: who builds what, and how to show them

For whoever builds the pages. What is taught, and why, is in [CURRICULUM.md](CURRICULUM.md).

## Who does what

| Part | Where | Who |
|---|---|---|
| Which topics are taught | `docs/CURRICULUM.md`, section 3.0 | The owner approves each one |
| Lesson texts and tasks | `packages/lessons` | Curriculum side |
| Running and checking code, progress | `packages/studio/src/lessons` | Curriculum side |
| Saving progress in the browser, and who is learning | `packages/studio/src/lessons` | Curriculum side |
| The website: hosting, pages, layout, navigation | [jacquardacademy.com](https://jacquardacademy.com), in its own repository | App. Ward reviews |

The lessons know nothing about screens, and the pages know nothing about how code is checked. If a page needs
something that isn't here, ask for it rather than working around it: other pages will need it too.

## The lesson page: one notebook

`mountNotebook` shows everything: breadcrumbs, files, tabs, toolbar and cells, like Jupyter. The website only gives it a
place. All of it comes from the studio, also from the built `studio.js`.

```ts
import { Device, LessonProgress, mountNotebook } from "@lasse-engine/studio";

const progress = await LessonProgress.open((await Device.open()).progress());
const notebook = mountNotebook(parent, "D2", {
  progress,
  step: "examples",                                          // optional: where to open it
  home: { label: "Jacquard Academy", onClick: goHome },      // the first breadcrumb
  onShow: (id) => {},                                        // another lesson is in front: change the address and title
});
notebook.open("D3", "use"); // for the browser's Back button, for example
notebook.destroy();
```

- `parent` needs a height: give it the whole window, **without the site's own header**. The breadcrumbs replace it.
- `step` is the part after `#` in the front page's links. Without it, the notebook opens at the first step that isn't done.
- One Run button runs the selected cell, and checks it when it belongs to a task. Programs save themselves.
- The editor follows names, as VS Code does: Ctrl+click or F12 goes to where a name is made, and from there (or with
  Shift+F12) lists where it is used. After a dot it suggests only what the glossary explains. Errors are also given in plain words.
- Programs in Explain can use variables from the programs above them. Every run starts clean and brings along what it needs,
  so the order of running never matters. Every other program stands on its own.
- What works is **cleared**: a green edge, a check and the word "Cleared", the same as for functions in the game studio
  (`clearedSign` in `ui.ts`). An example is cleared when its changed program works.
- A cleared section folds when the learner starts on a later one. "Auto-hide cleared" in the toolbar turns that off, and the
  browser remembers it. A section the learner opened again stays open.
- Completing a lesson opens the next one in a tab behind it.
- It brings its own dark colours, and works from 375 pixels wide.

The pieces below are for other pages, such as the overview. `apps/playground/lesson.ts` is the shortest working example.

| Name | What it is |
|---|---|
| `course` | The books, their chapters, lessons and milestones, in order. A topic can be shown before its lesson exists |
| `lessons[id]` | A lesson, such as `lessons.D2`, or `undefined` when it isn't written yet |
| `runProgram`, `checkProgram`, `checkChange`, `checkPrediction`, `checkChoice` | What the notebook uses to run and check. `signal` stops a program |

**Never run a learner's code in any other way**: the sandboxed frame keeps it away from the page, its storage and its cookies.

## The code editor

`mountCodeBox(parent, options)` is the editor inside the notebook, for use on other pages too. It is the studio's editor: colours, line numbers, brackets that close themselves, a red underline, and explanations of every
word and sign. The learner right-clicks something, presses F1 or uses "What's this?". "Guide" lists everything in the program.

- `box.code` reads or replaces the code. `box.showProblem(result.error)` underlines the line a program stopped at.
- `onRun` is Ctrl+Enter. `hasLesson` and `onTopic` let a card open the lesson that teaches something.
- Call `box.destroy()` when the box is taken off the page. It needs `studio.css`, and brings its own dark colours.
- The texts are in `packages/lessons/src/texts/glossary.ts`. A test fails when a lesson uses something not in it.
- Predictions stay an ordinary text box: they are answers, not code.

## How the steps work

| Step | Data | The learner |
|---|---|---|
| 1 Explain | `lesson.explain` | Reads, runs and changes programs. What a program does is explained only after it has run (`then`), and stays visible from then on. Running them all clears this step |
| 2 Examples | `lesson.examples` | Predicts what a program prints. A wrong guess gives nothing away: guess again, or run it and see. Only the values and their order count, and the answer is then shown in correct JavaScript. Next, changes the program until it prints `change.output`, in any way that still uses what it must |
| 3 Use it | `lesson.use` | Writes code, with hints one at a time |
| 4 Final test | `progress.test(lesson)` | The same kinds of task, mixed with earlier topics. The text names what to make, its type, and any loop it needs. After a wrong prediction or choice: another version |
| More | `lesson.more` | Folded until asked for |

## Type errors

A lesson with `typed: true` is checked for type errors, while typing and on every run. Other lessons aren't.

- The type checker is TypeScript 5, about 1 MB to download (3.7 MB unpacked), in a file of its own: `types-<hash>.js` next to `studio.js`.
  Only a typed lesson asks for it, once. A host must serve that file too, compressed.
- It runs in a worker of the page, made from a `blob:` address. It reads the learner's code and never runs it.
- A program with a type error doesn't run, the same as one with a syntax error: **a red line always means that it doesn't compile** (the owner's rule).
  So nothing else gets a line, and there are no warnings.
- `types` in a write task lists lines that the learner's types must allow, and lines they must refuse. Every right way passes, and `any` doesn't.
- Without a connection the notebook says that the type checker couldn't load, and the next run tries again.

## The overview page

- For every topic, `progress.status(id)` is `"not started"`, `"in progress"` or `"completed"`.
- `progress.isDone(lesson, step)` says it for `"explain"`, `"examples"`, `"use"` and `"test"`.
- `progress.forgetMilestone(id)` takes a completed milestone back. Only for trying things out.
- `progress.percent(topicId)` and `progress.bookPercent(bookId)` say how much is covered, from 0 to 100. They don't decide
  what is completed: only the final test does.
- `progress.suggested()` is the one topic to put forward, and `progress.suggested(bookId)` the one within a chapter.
- `progress.nextStep(lesson)` is the first step that isn't done: where to land when someone comes back to a lesson.
- Keep it short (the owner's choice): a chapter's card has its number, name and progress. A game's card has its name, and may also
  have a picture of the finished game and the concepts it uses (changed 2026-12-29; it was only the name).
  A click goes straight to the next step. The chapter's topics are listed there, not on the cards.
- `course` is the list of books: `id`, `number`, `title`, `chapters` (each with `number`, `title` and `topics`) and `milestone`,
  which is the last chapter. `topicsOf(book)` gives all its lessons.
- Numbers are like versions: Book 3.0, Chapter 3.2, lesson 3.2.4. They are only for showing. Ids stay the same, for addresses and progress.
- `projects[id]` is a milestone that can be played (`milestone.ready`). It opens in the notebook as a lesson does, under its own id:
  `mountNotebook(parent, "rock-paper-scissors", ...)`. `guess-the-word` is the second one. `progress.status(id)` and `progress.percent(id)` work for it too (its steps that work).
  The notebook completes it by itself when all its steps work. Its program is one turn that starts from plain values: the game fills them in and runs it again for each turn.
  The released Rock, paper, scissors still calls the game's functions. Its new version is in `projectRevisions`, and shows in the preview.
- **Nothing is ever locked** (changed 2026-12-31).
  `progress.percentOf(topics)` is for one chapter's card. `progress.isMilestoneDone(id)` is for a milestone's own card.

Agreed with the owner: lessons are optional and open in any order, and there are no points, badges, streaks, grades or rewards. The page says
plainly what is completed, what is not, and what to do next.

## Saving, and several people on one device

There are **no accounts on a server**. Progress is kept in the browser (IndexedDB) and sent nowhere.

```ts
const device = await Device.open();
const progress = await LessonProgress.open(device.progress());
```

This works at once, without asking for a name. Names are optional, for people who share a device:

| | |
|---|---|
| `device.people`, `device.person` | Everyone added, and who is learning now (`undefined` without a name) |
| `device.add(name, { keep })` | Adds someone and switches to them. `keep: true` gives them the progress made without a name: ask whether it is theirs |
| `device.choose(id)` | Switches. `NOBODY` is "without a name". Open `LessonProgress` again afterwards |
| `device.rename(id, name)`, `device.remove(id)` | Removing also deletes their progress, for good: ask first |
| `device.lasting` | `false` when the browser blocks storage. Then warn that progress will be lost |

- Don't ask for a name first. Offer "Someone else uses this device too" in a quiet place.
- A name is **not a login**. There is no password, and anyone at the device can choose any name. Say so.
- Give the game studio the same person: `mountStudio(parent, { gameId, draftKey: device.person?.id })`.
- Progress belongs to one browser at one web address. It is lost when browsing data is cleared, and **it does not move
  along when the site gets another address**, so settle the address before learners start.
- The learner's own programs in lessons are saved along with their progress.

A host that wants to save elsewhere can pass its own `{ load(), save(id, topic) }` to `LessonProgress.open`.

### When a lesson becomes a notebook

`withEarlier` lets a notebook go on from what someone did in the old lesson with the same id: passed tasks, and their changed programs. It only reads the old progress.

```ts
import { withEarlier } from "@lasse-engine/studio/src/lessons/earlier";
const store = withEarlier(await browserStore(device.person?.id), device.progress(), versions);
```

- Use this store for `mountNotebook` and for `progressIn`, or a list shows other numbers than the notebook.
- `versions` says which test problems stood in for each other: `{ Q1: [["travel-cost", "money-left"], ...] }`. That is `lesson.test.map((group) => group.map(({ id }) => id))` for each old lesson, worked out when the site is built, so that the page doesn't load the old lessons.
- It works by name: a title in a notebook needs the id of the old task. A right answer about what an example prints counts, also without its change. Tests that are new in the notebook still have to be passed.
- `device.add(name, { keep: true })` and `device.remove(id)` cover notebooks too.

## Trying it

`npm run dev`, then open `#lesson/D2`: the same notebook, without the website around it.

## Drafts

**There is no preview switch on the site any more** (2026-12-31). It calls `showDrafts()` when its pages are made and again in the browser, so everybody sees everything that is written.

- **What is on the engine's `main` is public** with the next deploy that uses it, also what is listed in `packages/lessons/src/drafts.ts`. A lesson that isn't ready for visitors stays out of `main`.
- `showDrafts`, `drafts`, `draftIds`, `programming101` and the `-new` texts stay for now, because the site and its tests use them. `openPreview` is still in the studio, but the site doesn't use it.
- Before drafts become a normal part of the lessons, the website's side is told, and follows in the same step.
- A new version of a released lesson goes in `revisions` in `packages/lessons/src/index.ts`, next to the old one, and `showDrafts()` puts it in the old one's place. Its programs must keep their order, because progress is shared. New programs come after them.
- Changes to the notebook and the glossary are public as soon as they are deployed.
- The playground always shows everything.

## Trying unfinished work on the website, without a commit

The owner checks new work on their own computer first:

1. This side runs the tests, then `npm run draft` in the website's repository. That builds the website from a copy of this
   working tree, committed or not. The draft is at `http://localhost:4330/`; if it doesn't answer, run `npm run draft:serve`.
2. The owner looks. Only when they approve is the work committed and pushed, and the site's pin changed.

`version.json` has `uncommittedChanges: true` for such a build. The public site must refuse it.

## Not there yet

Stepping through a lesson's program in the debugger.
