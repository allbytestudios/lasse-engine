// The place of one running scene with what belongs to it: pause, which build it is, its mistakes and its output. Tabs and notebooks use the same one.
import { BuildError, folderOf, Player, sceneName, type Mistake, type Settings } from "@lasse-engine/player";
import { button, element } from "@lasse-engine/studio/src/parts";
import { MapPin, Pause, Play, StepForward } from "lucide";
import type { Bench } from "./bench";
import { createNodes } from "./nodes";
import { fillWhenTurned } from "./turned";

const MAX_LINES = 300;

interface StageOptions {
  title: string;
  /** Shows a line of a file of the project. */
  openFile(path: string, at?: string): void;
  /** Among texts it only takes the whole page of a phone once someone plays it. */
  amongTexts?: boolean;
  /** Someone pressed Ctrl+Enter in the scene. */
  onAgain(): void;
}

export function createStage(bench: Bench, { title, amongTexts = false, openFile, onAgain }: StageOptions) {
  const { files } = bench;
  const place = element("div", "ws-stage"), output = element("div", "ws-output"), about = element("p", "ws-about"), changed = element("p", "ws-changed"), wrong = element("div", "ws-mistake");
  output.setAttribute("role", "log");
  output.setAttribute("aria-label", "Output");
  about.setAttribute("role", "status");
  changed.setAttribute("role", "status");
  wrong.setAttribute("role", "alert");

  const write = (className: string, seconds: number, text: string) => {
    const atEnd = output.scrollTop + output.clientHeight > output.scrollHeight - 10;
    output.append(element("p", className, element("span", "ws-time", `${seconds.toFixed(1)} s`), " ", text));
    while (output.childElementCount > MAX_LINES) output.firstChild!.remove();
    if (atEnd) output.scrollTop = output.scrollHeight;
  };
  const player = new Player(place, {
    title, onAgain,
    onTapped: () => turned.hideBar(),
    onInspect: (news) => nodes.hear(news),
    onLog: (message, seconds) => write("", seconds, message),
    onReport: (name, value, seconds) => write("ws-report", seconds, value === undefined ? name : `${name}: ${value}`),
    onClosed: () => {
      turned.end();
      tell({ message: "This scene was closed, because many others are open. Run starts it again." });
      nodes.began();
      update();
    },
    onMistake: (mistake) => {
      turned.end();
      tell(mistake, "The scene stands still.");
      bench.show(mistake);
    },
  });

  const turned = fillWhenTurned(place, { ready: () => player.current !== undefined && wrong.childElementCount + wrong.textContent!.length === 0 && (!amongTexts || player.node.hasAttribute("data-active")) });
  const played = new MutationObserver(() => { if (player.node.hasAttribute("data-active")) turned.update(); });
  played.observe(player.node, { attributeFilter: ["data-active"] });

  const nodes = createNodes({ title, player, openFile }), view = element("div", "ws-view", element("div", "ws-sides", place, nodes.place));

  /** Shows a mistake with the way to its line. */
  function tell(mistake?: Mistake, more = ""): void {
    wrong.replaceChildren();
    if (!mistake) return;
    const { message, path, line } = mistake;
    if (path !== undefined) {
      const link = element("button", "ws-link", line === undefined ? path : `${path}, line ${line}`);
      link.type = "button";
      link.addEventListener("click", () => openFile(`/${path}`, line === undefined ? undefined : String(line)));
      wrong.append(link, " ");
    }
    wrong.append(more === "" ? message : `${/[.!?]$/.test(message) ? message : `${message}.`} ${more}`);
  }

  /** Whether someone paused it. One that can't be seen also stands still, but that isn't shown. */
  let paused = false, seen = true, stayed = false;
  const pauseIt = (is: boolean) => {
    paused = is;
    player.pause(paused || !seen);
    update();
  };
  const pause = button({ icon: Pause, label: "Pause", iconOnly: true, onClick: () => pauseIt(true) });
  const resume = button({ icon: Play, label: "Go on", iconOnly: true, onClick: () => pauseIt(false) });
  const step = button({ icon: StepForward, label: "One step", hint: "One step of the clock, then stand still", iconOnly: true, onClick: () => { paused = true; player.step(); update(); } });

  const stay = button({ icon: MapPin, label: "Keep my place", hint: "Run goes on from the same moment, with the new code. The game so far is played again very quickly for that", iconOnly: true, onClick: () => {
    stayed = !stayed;
    stay.setAttribute("aria-pressed", String(stayed));
    stay.appearance = stayed ? "accent" : "filled";
  } });
  stay.setAttribute("aria-pressed", "false");

  function update(): void {
    const { current } = player;
    for (const one of [pause, resume, step]) one.hidden = !current;
    if (current) {
      pause.hidden = paused;
      resume.hidden = !paused;
    }
    about.textContent = current ? `${current.scene} · build ${current.build.number}` : "";
    const names = current ? files.changedSince(current.build) : [];
    changed.title = names.join(", ");
    changed.textContent = names.length === 0 ? "" : `${names.map((name) => name.slice(name.lastIndexOf("/") + 1)).join(", ")} ${names.length === 1 ? "has" : "have"} changed since this run`;
  }

  /** What was last run here, also if it couldn't start. */
  let asked: { path: string; settings: Settings } | undefined;
  /** Begins again with what came from outside, and leaves the keyboard to whoever has it. What someone paused stays as it is. */
  async function again(): Promise<void> {
    const { current } = player;
    if (!asked || paused || !files.paths.includes(asked.path) || (current && files.changedSince(current.build).length === 0)) return;
    const hadKeys = player.node.hasAttribute("data-active"), { path, settings } = asked;
    if ((await run(path, settings)) !== undefined) return;
    if (hadKeys) player.focus();
  }

  /** Runs a scene from its start, by the path of its file. Gives the mistake that kept it from starting. */
  async function run(path: string, settings: Settings = {}): Promise<Mistake | "replaced" | undefined> {
    const isSame = asked?.path === path;
    asked = { path, settings };
    const keep = () => (player.current ? "The scene before it is still there." : "");
    let mistake: Mistake | "replaced" | undefined;
    try {
      const build = await bench.build(path), lines = [...output.children], { width, height } = build.game.screen ?? { width: 800, height: 600 };
      const replay = stayed && isSame ? await player.recall() : undefined;
      mistake = await player.run({ build, scene: sceneName(path, folderOf(path, files.paths)), settings, replay });
      if (mistake === "replaced") return mistake;
      if (mistake) bench.show(mistake);
      else {
        place.style.setProperty("--ratio", String(width / height));
        const { went } = player.current!;
        // Whoever goes on from the same moment still has what was said before it.
        if (!went || went.to === "start") for (const line of lines) line.remove();
        nodes.began();
        pauseIt(false);
        if (went && went.to !== "here") write("", 0, went.to === "start" ? `This run begins anew. The way to where you were didn't work with the new version: ${went.why}` : `With the new version, the same keys led to another room: ${went.room}.`);
      }
    } catch (error) {
      if (!(error instanceof BuildError)) throw error;
      mistake = error.mistake;
    }
    tell(mistake, mistake && keep());
    update();
    if (mistake) turned.end();
    else turned.update();
    return mistake;
  }

  const offs = [files.on("change", update), bench.on("again", () => void again())];
  update();
  return {
    /** The picture, with the nodes next to it. */
    view, output, wrong, buttons: [pause, resume, step, stay, nodes.toggle, turned.button], news: element("div", "ws-news-line", about, changed), player, run,
    /** Lets it stand still while nobody can see it. */
    see(is: boolean) {
      if (is === seen) return;
      seen = is;
      player.see(is);
      player.pause(paused || !seen);
    },
    destroy() {
      for (const off of offs) off();
      played.disconnect();
      turned.destroy();
      player.destroy();
    },
  };
}
