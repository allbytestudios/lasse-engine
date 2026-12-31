import "@awesome.me/webawesome/dist/components/radio/radio.js";
import "@awesome.me/webawesome/dist/components/radio-group/radio-group.js";
import { guides } from "@lasse-engine/games/guides";
import { gameSources } from "@lasse-engine/games/sources";
import {
  ArrowDownToLine, ArrowLeft, ArrowUpFromLine, BookOpen, Bug, CircleQuestionMark, ListChecks, PanelLeft, Play, Redo2, RotateCcw,
  StepBack, StepForward, X,
} from "lucide";
import { createChecklist } from "./checklist";
import { Checker } from "./checks/checker";
import { compile } from "./compile";
import { createConsole } from "./console";
import { createDebugPanel } from "./debug/panel";
import { nextStep, type Move, type Recording } from "./debug/steps";
import { createDivider } from "./divider";
import { Drafts } from "./drafts";
import { CodeEditor } from "./editor";
import { createExplorer } from "./explorer";
import { createCard } from "./guide/card";
import { findTopic } from "./guide/explain";
import { createGuide, type Page } from "./guide/panel";
import { blank, isBlank, lineOf, outline } from "./outline";
import { Progress } from "./progress";
import { runInFrame, type GameFrame } from "./sandbox/frame";
import { createStatus } from "./status";
import { createTabs } from "./tabs";
import { createTests } from "./tests/panel";
import { keys } from "./keys";
import { button, choose, element } from "./ui";

export interface StudioOptions {
  gameId: string;
  /** Separates the saved changes of people who share a browser. */
  draftKey?: string;
  /** Adds a button for leaving the game, which calls this. */
  onExit?(): void;
}

export interface StudioHandle {
  destroy(): void;
}

const VIEWS = { code: "Code", split: "Split", game: "Game" };
type View = keyof typeof VIEWS;

const SHORTCUTS: Record<string, Move> = { F8: "continue", F10: "over", F11: "into", "Shift+F11": "out" };

/** Shows a game's code next to the running game. Fills `parent`, which needs a height. */
export function mountStudio(parent: HTMLElement, { gameId, draftKey, onExit }: StudioOptions): StudioHandle {
  const project = gameSources[gameId];
  const guide = guides[gameId]?.guide;
  if (!project || !guide) throw new Error(`No game named "${gameId}"`);
  const drafts = new Drafts(gameId, draftKey);
  const editableFiles = project.files.filter((file) => file.editable);
  const functions = outline(editableFiles, Object.keys(guide.functions));
  const progress = new Progress(functions.map(({ id }) => id));

  const root = element("div", "jq-studio wa-dark");
  const panes = element("div", "jq-panes");
  const codePane = element("div", "jq-code");
  const gameBox = element("div", "jq-game-box", element("div", "jq-paused", "Paused"));
  const locked = element("div", "jq-locked");
  const gamePane = element("div", "jq-game");
  const editorBox = element("div", "jq-editor");

  let running: GameFrame | undefined;
  /** Lines that can hold a breakpoint in the running code. Empty when it isn't being debugged. */
  let stopLines = new Map<string, number[]>();
  let paused: { recording: Recording; index: number; shown: number } | undefined;

  // ---- Files ----

  const saved = drafts.load();
  const editor = new CodeEditor(
    editorBox,
    project.files.map((file) => ({ ...file, source: (file.editable && saved[file.path]) || file.source })),
    {
      onEdit(path) {
        save();
        checker.edit(path);
      },
      onBreakpoints: updateBreakpoints,
      onOpen: showOpenFile,
      onExplain: (place, at) => card.show(findTopic(guide, functions, editor.source(place.path), place), place.word, at),
      inspect(path, name) {
        const step = paused?.recording.steps[paused.shown];
        return step?.file === path ? step.variables.find(([key]) => key === name)?.[1].text : undefined;
      },
    },
  );
  const tabs = createTabs(openFile);
  const explorer = createExplorer(project.files, (path) => {
    openFile(path);
    // An open guide follows along. A closed one keeps its page.
    if (root.dataset.pane === "guide") guidePanel.open({ kind: "file", path });
  });
  const status = createStatus(progress, (place) => goTo(place.path, place.line), () => showTests());
  const output = createConsole((place) => goTo(place.path, place.line), status.node);

  function openFile(path: string): void {
    editor.open(path);
    showOpenFile();
  }

  function showOpenFile(): void {
    tabs.show(editor.current);
    explorer.select(editor.current);
  }

  function goTo(path: string, line: number): void {
    if (root.dataset.view === "game") setView("split");
    editor.goTo(path, line);
    showOpenFile();
  }

  let saveFailed = false;
  function save(): void {
    const changed = editableFiles
      .map((file) => [file.path, editor.source(file.path)] as const)
      .filter(([, source], i) => source !== normalize(editableFiles[i]!.source));
    const failed = !drafts.save(Object.fromEntries(changed));
    if (failed && !saveFailed) output.error("Your changes could not be saved in this browser.");
    saveFailed = failed;
  }

  async function reset(): Promise<void> {
    const text = "Start with blank functions to build the game yourself, or with the finished code. Either way, your changes and breakpoints will be lost.";
    const choice = await choose(root, "Start again?", text, [
      { value: "blank", label: "Blank functions", variant: "brand" },
      { value: "finished", label: "Finished code", variant: "danger" },
    ]);
    if (!choice) return;
    for (const { path, source } of editableFiles) {
      editor.reset(path, choice === "blank" ? blank(source, progress.ids) : source);
    }
    progress.forget(progress.ids); // the marks went with the old text
    save();
    updateBreakpoints();
    run(false);
    if (choice === "blank") guidePanel.open({ kind: "overview" });
  }

  // ---- Checking ----

  /** The one function someone asked about last. If it fails, the guide says why. */
  let askedAbout: string | undefined;
  const checker = new Checker({
    parent: root,
    gameId,
    guide,
    functions,
    progress,
    source: (path) => editor.source(path),
    onSyntax: (path, problem) => editor.showProblem(path, problem),
    onStatus: (now) => status.show(now),
    onFailure: (id) => id === askedAbout && showFunction(id),
  });
  let shownPassing = "";
  progress.onChange(() => {
    const ids = progress.ids.filter((id) => progress.status(id) === "passing");
    if (ids.join() !== shownPassing) editor.showPassing(ids);
    shownPassing = ids.join();
  });

  function checkAll(): void {
    askedAbout = undefined;
    checker.check(progress.ids, true);
  }

  function checkOne(id: string): void {
    askedAbout = id;
    checker.check([id], true);
    if (progress.status(id) === "blank") showFunction(id);
  }

  function unwritten(): string[] {
    return functions.filter(({ id, path }) => isBlank(editor.source(path), id)).map(({ id }) => id);
  }

  function openFunction(id: string): void {
    showFunctionCode(id);
    showFunction(id);
  }

  /** Shows a function's tests when the tests are open, and its page in the guide otherwise. */
  function showFunction(id: string): void {
    if (root.dataset.pane === "tests") showTests(id);
    else showGuide({ kind: "function", id });
  }

  function showTests(id?: string): void {
    setPane("tests");
    testsPanel.open(id);
  }

  function showGuide(page: Page): void {
    setPane("guide");
    guidePanel.open(page); // after it is visible, so it can scroll
  }

  function showFunctionCode(id: string): void {
    const { path } = functions.find((item) => item.id === id)!;
    goTo(path, lineOf(editor.source(path), id));
  }

  const guidePanel = createGuide({
    title: project.title,
    guide,
    files: project.files,
    functions,
    progress,
    onShowCode(target) {
      if ("id" in target) showFunctionCode(target.id);
      else goTo(target.path, target.part ? lineOf(editor.source(target.path), target.part) : 1);
    },
    onCheck: checkOne,
    onTests: showTests,
  });
  const testsPanel = createTests({ guide, functions, progress, onGuide: showGuide });
  const card = createCard({
    guide,
    onMore(page) {
      showGuide(page);
      guidePanel.node.focus(); // the shortcuts need the focus to stay in the studio
    },
    onShowCode: ({ kind, name, path }) => goTo(path, kind === "file" ? 1 : lineOf(editor.source(path), name)),
    onDismiss: () => editor.focus(),
  });

  // ---- Running ----

  function run(debug: boolean): void {
    output.clear();
    checker.check(progress.ids);
    const files: { path: string; code: string }[] = [];
    const lines = new Map<string, number[]>();
    for (const { path } of editableFiles) {
      const result = compile(editor.source(path), debug);
      // On a syntax error the last working game keeps running.
      if ("error" in result) return output.error(result.error, { path, ...(result.line && { line: result.line }) });
      files.push({ path, code: result.code });
      lines.set(path, [...result.lines].sort((a, b) => a - b));
    }
    running?.destroy();
    running = undefined;
    leavePause();
    stopLines = lines;
    const missing = unwritten();
    showLocked(missing);
    if (missing.length > 0) {
      setPane("guide");
      if (root.dataset.view === "code") setView("split");
      return;
    }
    setPane("game");
    root.toggleAttribute("data-debug", debug);
    running = runInFrame(gameBox, { gameId, files, breakpoints: activeBreakpoints() }, (message) => {
      if (message.type === "log") output.log(message.message);
      if (message.type === "error") output.error(message.message, { path: message.file, line: message.line } as object);
      if (message.type === "paused") enterPause(message.recording);
    });
    if (root.dataset.view === "code") setView("split");
  }

  /** Says what is left to build, in place of the game. */
  function showLocked(missing: string[]): void {
    locked.hidden = missing.length === 0;
    if (missing.length === 0) return;
    const next = missing[0]!;
    locked.replaceChildren(
      element("h2", "", "Build it to play it"),
      element("p", "", `${progress.ids.length - missing.length} of ${progress.ids.length} functions are written. The game starts when they all are.`),
      button({ icon: ListChecks, label: `Next: ${next}`, variant: "brand", onClick: () => openFunction(next) }),
    );
  }

  /** A breakpoint on a line without a statement counts for the next line that has one. */
  function activeBreakpoints(): string[] {
    return editor.breakpoints().flatMap(({ path, line }) => {
      const stop = stopLines.get(path)?.find((candidate) => candidate >= line);
      return stop ? [`${path}:${stop}`] : [];
    });
  }

  function updateBreakpoints(): void {
    debugPanel.showBreakpoints(editor.breakpoints());
    running?.send({ type: "breakpoints", breakpoints: activeBreakpoints() });
  }

  // ---- Debugging ----

  const debugPanel = createDebugPanel({
    onFrame(index) {
      if (!paused) return;
      showStep(paused.index, index);
      editor.focus(); // the clicked item was replaced, and the shortcuts need the focus to stay in the studio
    },
    onGoTo: (place) => goTo(place.path, place.line),
  });

  function enterPause(recording: Recording): void {
    // The frame is not trusted, so make sure its steps are in files that exist.
    if (!recording.steps.every((step) => editableFiles.some((file) => file.path === step.file))) return;
    paused = { recording, index: recording.start, shown: recording.start };
    root.toggleAttribute("data-paused", true);
    if (root.dataset.view === "game") setView("split");
    setPane("game");
    showStep(recording.start);
    editor.focus(); // so the keyboard shortcuts work
  }

  function showStep(index: number, shown = index): void {
    const { steps } = paused!.recording;
    paused!.index = index;
    paused!.shown = shown;
    editor.showCurrentLine({ path: steps[shown]!.file, line: steps[shown]!.line });
    showOpenFile();
    debugPanel.showStep(steps, index, shown);
    backButton.disabled = index === 0;
  }

  function leavePause(): void {
    paused = undefined;
    root.toggleAttribute("data-paused", false);
    editor.showCurrentLine();
    debugPanel.clear();
  }

  function move(how: Move): void {
    if (!paused) return;
    const { recording, index } = paused;
    const next = nextStep(recording.steps, index, how, new Set(activeBreakpoints()));
    if (next !== undefined) return showStep(next);
    if (how === "back") return;
    if (recording.truncated) output.log("(The recording ended here. The game ran on from this point.)");
    leavePause();
    running?.send({ type: "resume" });
  }

  // ---- Layout ----

  const control = (icon: typeof Play, label: string, key: string, how: Move) =>
    button({ icon, label, hint: key ? `${label} (${key})` : label, iconOnly: true, onClick: () => move(how) });
  const backButton = control(StepBack, "Step back", "", "back");
  const controls = element(
    "div",
    "jq-controls",
    control(StepForward, "Continue", "F8", "continue"),
    control(Redo2, "Step over", "F10", "over"),
    control(ArrowDownToLine, "Step into", "F11", "into"),
    control(ArrowUpFromLine, "Step out", "Shift+F11", "out"),
    backButton,
  );
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Debugger");

  const views = element("wa-radio-group", "jq-views");
  views.size = "s";
  views.orientation = "horizontal";
  views.setAttribute("aria-label", "View");
  for (const [view, label] of Object.entries(VIEWS)) {
    const option = element("wa-radio", "", label);
    option.value = view;
    option.appearance = "button";
    views.append(option);
  }
  views.addEventListener("change", () => setView(views.value as View));

  function setView(view: View): void {
    root.dataset.view = view;
    views.value = view;
  }

  const guideButton = button({ icon: BookOpen, label: "Guide", onClick: toggleGuide });

  const paneTabs = element("div", "jq-tabs jq-pane-tabs");
  const tabList = element("div", "jq-tabs");
  tabList.setAttribute("role", "tablist");
  tabList.setAttribute("aria-label", "Guide and tests");
  const paneButtons = (["guide", "tests"] as const).map((name) => {
    const tab = element("button", "", name === "guide" ? "Guide" : "Tests");
    tab.setAttribute("role", "tab");
    tab.addEventListener("click", () => (name === "tests" ? showTests() : setPane(name)));
    tabList.append(element("div", "jq-tab jq-tab-plain", tab));
    return { name, tab };
  });
  paneTabs.append(tabList, button({ icon: X, label: "Back to the game", iconOnly: true, onClick: closePane }));

  /** Shows the game, the guide or the tests on the right. All stay in the page, so none starts over. */
  function setPane(name: "game" | "guide" | "tests"): void {
    root.dataset.pane = name;
    const isGuide = name === "guide";
    guideButton.appearance = isGuide ? "accent" : "filled";
    guideButton.title = keys(`${isGuide ? "Close" : "Open"} the guide (Shift+F1)`);
    for (const item of paneButtons) item.tab.setAttribute("aria-selected", String(item.name === name));
    if (name !== "game" && root.dataset.view === "code") setView("split");
  }

  /** Opens or closes the guide, and remembers which for next time. */
  function toggleGuide(): void {
    // In the Code view the guide is out of sight, even when it was left open.
    if (root.dataset.pane === "guide" && root.dataset.view !== "code") return closePane();
    setPane("guide");
    drafts.saveGuideOpen(true);
  }

  function closePane(): void {
    if (gamePane.contains(document.activeElement)) editor.focus();
    setPane("game");
    drafts.saveGuideOpen(false);
  }

  function explain(): void {
    if (root.dataset.view === "game") setView("split");
    editor.explainAtCursor();
  }

  const bar = element("header", "jq-bar");
  if (onExit) bar.append(button({ icon: ArrowLeft, label: "Games", hint: "Back to the games list", onClick: onExit }));
  bar.append(
    button({
      icon: PanelLeft, label: "Show or hide files", iconOnly: true,
      onClick: () => void root.toggleAttribute("data-no-side"),
    }),
    element("h1", "jq-title", project.title),
    controls,
    button({ icon: ListChecks, label: "Check all", hint: "Test every function and show what doesn't work yet", variant: "brand", onClick: checkAll }),
    button({ icon: Play, label: "Run", hint: "Run (Ctrl+Enter)", variant: "success", onClick: () => run(false) }),
    button({ icon: Bug, label: "Debug", hint: "Run and stop at breakpoints (Ctrl+Shift+Enter)", variant: "warning", onClick: () => run(true) }),
    button({ icon: RotateCcw, label: "Reset", iconOnly: true, hint: "Start again with blank functions or the finished code", onClick: () => void reset() }),
    button({ icon: CircleQuestionMark, label: "Explain", hint: "Explain what the cursor is on (F1, or right-click a word)", onClick: explain }),
    guideButton,
    views,
  );

  const files = element("section", "jq-section", element("h3", "", "Files"), explorer.node);
  const side = element("aside", "jq-side", createChecklist(progress, openFunction, checkOne), files, ...debugPanel.nodes);
  codePane.append(tabs.node, editorBox);
  gameBox.append(locked);
  gamePane.append(paneTabs, gameBox, guidePanel.node, testsPanel.node);
  panes.append(codePane, createDivider(panes, root), gamePane);
  root.append(bar, element("div", "jq-main", side, element("div", "jq-work", panes, output.node)), card.node);

  // Caught on the way down, before the editor's own shortcuts.
  root.addEventListener("keydown", (event) => {
    const debugMove = paused && SHORTCUTS[(event.shiftKey ? "Shift+" : "") + event.key];
    if (debugMove) move(debugMove);
    else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) run(event.shiftKey);
    else if (event.key === "F1") event.shiftKey ? toggleGuide() : explain();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });

  setView("split");
  setPane("game");
  if (matchMedia("(max-width: 700px)").matches) root.toggleAttribute("data-no-side", true);
  parent.append(root);
  openFile(editableFiles[0]!.path);
  debugPanel.showBreakpoints([]);
  run(false);
  const guideOpen = drafts.loadGuideOpen();
  if (guideOpen !== undefined) setPane(guideOpen ? "guide" : "game");

  return {
    destroy() {
      checker.destroy();
      running?.destroy();
      editor.destroy();
      card.destroy();
      root.remove();
    },
  };
}

/** The editor always uses plain line feeds. */
function normalize(source: string): string {
  return source.replace(/\r\n?/g, "\n");
}
