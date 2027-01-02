// A place on a page that plays a scene, in a closed frame.
import type { Build, Mistake } from "./build";
import type { Simple } from "@lasse-engine/world";
import { closedPage } from "@lasse-engine/studio/src/tools";
import { readFromFrame, type FromFrame, type Settings, type ToFrame, type Went } from "./messages";
import "./player.css";

const STYLE = `html, body { height: 100%; margin: 0; background: #10151f; }
body { display: grid; place-items: center; overflow: hidden; }
canvas { width: min(100vw, calc(100vh * var(--ratio, 1.333))) !important; outline: none; }`;

/** After this long without an answer, a new run counts as stuck, in milliseconds. */
const PATIENCE = 20_000;
/** Browsers may let the scenes of a page share one process, so one that never ends holds up the others too. A running scene is asked every second whether it still answers, and this many questions without an answer mean that it never will. */
const UNANSWERED = 6;
/**
 * A scene that is started while another one is stuck can land in the same process, where it never begins. So for this long after one got stuck, a scene that hasn't
 * begun after a moment gets another frame. The stuck one is gone by then, and the new frame has a process that works. Both in milliseconds.
 */
const STUCK_FOR = 60_000, MOMENT = 1500;
/** No scene has this much to say in a second. Reading more would hold up the page. */
const MOST_MESSAGES = 3000;
/** A browser has about 16 drawing surfaces for all its pages. With more scenes than this, the one that nobody has seen for the longest time is closed. */
const MOST_OPEN = 10;
/** A scene that doesn't give its recording by then begins anew. */
const RECALL = 2000;

export interface PlayerOptions {
  /** What the scene is, for people who can't see it. */
  title: string;
  onLog?(message: string, seconds: number): void;
  /** The scene told that something happened. `value` is already a text. */
  onReport?(name: string, value: string | undefined, seconds: number): void;
  /** The run that is shown stands still at this mistake. */
  onMistake?(mistake: Mistake, seconds: number): void;
  onActive?(active: boolean): void;
  /** Someone tapped the picture. */
  onTapped?(): void;
  /** Someone pressed Ctrl+Enter in the scene. */
  onAgain?(): void;
  /** News about the nodes of the scene, while someone looks at them: see `Player.inspect`. */
  onInspect?(news: Inspected): void;
  /** It was closed to make room for others. Run starts it again. */
  onClosed?(): void;
}

export type Inspected = Extract<FromFrame, { type: "nodes" | "node" | "picked" | "refused" }>;
export interface Run { build: Build; scene: string; settings: Settings; /** How it went to come back to the moment before, if that was asked for. */ went?: Went }

interface Frame { node: HTMLIFrameElement; send(message: ToFrame): void; close(): void; /** Without waiting for it to let go of everything. */ remove(): void }

export class Player {
  /** All that play something, and the last one that was run or seen is the last one here. */
  private static readonly open = new Set<Player>();
  /** When a scene last stopped answering. */
  private static stuckAt = -Infinity;
  /** Whether it can be seen. One that can't may be closed when there are too many. */
  private seen = true;
  readonly node = document.createElement("div");
  /** What is shown now. */
  current: Run | undefined;
  private frame: Frame | undefined;
  private starting: { cancel(): void } | undefined;
  private recalling: ((text: string | undefined) => void) | undefined;
  private stopped = false;
  private before: HTMLElement | undefined;

  constructor(parent: HTMLElement, private readonly options: PlayerOptions) {
    this.node.className = "player";
    parent.append(this.node);
  }

  get paused(): boolean { return this.stopped; }

  /**
   * Starts a scene from its beginning. What was played before stays until the new one is there, and goes on if the new one can't start. Gives the mistake then, or
   * "replaced" if another run began meanwhile.
   */
  run(run: Omit<Run, "settings" | "went"> & { settings?: Settings; /** What `recall` gave: it goes on from the end of that, if it can. */ replay?: string | undefined }): Promise<Mistake | "replaced" | undefined> {
    this.starting?.cancel();
    return new Promise((resolve) => {
      const { build: { texts: _, ...build }, scene, settings = {}, replay } = run;
      // What it says before it is shown counts only if it will be.
      const early: FromFrame[] = [];
      let shown = false;
      const end = (result: Mistake | "replaced") => {
        clearTimeout(timer);
        clearInterval(another);
        this.starting = undefined;
        frame.close();
        resolve(result);
      };
      const hear = (message: FromFrame): void => {
        if (shown) return this.hear(message);
        clearInterval(another);
        if (message.type === "ready") return frame.send({ type: "run", build, scene, settings, title: this.options.title, ...(replay !== undefined && { replay }) });
        if (message.type === "error") {
          for (const one of early) this.hear(one);
          return end(mistakeIn(message));
        }
        if (message.type !== "running") return void early.push(message);
        shown = true;
        clearTimeout(timer);
        this.starting = undefined;
        this.frame?.close();
        this.frame = frame;
        this.stopped = false;
        frame.node.removeAttribute("data-starting");
        this.current = { build: run.build, scene, settings: message.settings, ...(message.went && { went: message.went }) };
        for (const one of early) this.hear(one);
        this.touch();
        resolve(undefined);
      };
      let frame = this.openFrame(hear);
      const another = setInterval(() => {
        if (performance.now() - Player.stuckAt > STUCK_FOR) return;
        frame.remove();
        frame = this.openFrame(hear);
      }, MOMENT);
      const timer = setTimeout(() => end({ message: "The scene didn't start. Something in it takes very long." }), PATIENCE);
      this.starting = { cancel: () => end("replaced") };
    });
  }

  /** What was played in the scene that is shown, for going on from there in another run. Also after a mistake. */
  recall(): Promise<string | undefined> {
    const { frame } = this;
    this.recalling?.(undefined);
    if (!frame) return Promise.resolve(undefined);
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.recalling?.(undefined), RECALL);
      this.recalling = (text) => {
        clearTimeout(timer);
        this.recalling = undefined;
        resolve(text || undefined);
      };
      frame.send({ type: "recall" });
    });
  }

  /** Says whether someone can see it. */
  see(seen: boolean): void {
    this.seen = seen;
    if (seen && this.frame) this.touch();
  }

  private touch(): void {
    Player.open.delete(this);
    Player.open.add(this);
    for (const other of [...Player.open]) if (Player.open.size > MOST_OPEN && !other.seen) other.stop();
  }

  private stop(): void {
    Player.open.delete(this);
    this.frame?.close();
    this.frame = this.current = undefined;
    this.node.removeAttribute("data-active");
    this.options.onClosed?.();
  }

  pause(paused = true): void {
    this.stopped = paused;
    this.frame?.send({ type: "pause", paused });
  }

  /** Does one step of the clock and stands still. */
  step(): void {
    this.stopped = true;
    this.frame?.send({ type: "step" });
  }

  /** Gives the running scene other settings, without starting it again. */
  set(values: Settings): void {
    if (this.current) Object.assign(this.current.settings, values);
    this.frame?.send({ type: "settings", values });
  }

  /** Lets the running scene tell its nodes, or stop telling them. Each run begins without. */
  inspect(open: boolean): void { this.frame?.send({ type: "inspect", open }); }
  /** Marks a node in the picture and tells its values. */
  choose(id?: number): void { this.frame?.send({ type: "choose", ...(id !== undefined && { id }) }); }
  /** While this is on, a click in the picture chooses a node instead of playing. */
  pick(on: boolean): void { this.frame?.send({ type: "pick", on }); }
  /** Changes a value of a node until the next run. */
  change(id: number, name: string, value: Simple, script?: string): void { this.frame?.send({ type: "value", id, name, value, ...(script !== undefined && { script }) }); }

  /** Gives it the keys. Escape brings them back to where they were. */
  focus(): void {
    if (!this.frame) return;
    const { activeElement } = document;
    if (activeElement instanceof HTMLElement && activeElement !== this.frame.node) this.before = activeElement;
    this.frame.node.focus({ preventScroll: true });
    this.frame.send({ type: "focus" });
  }

  destroy(): void {
    Player.open.delete(this);
    this.starting?.cancel();
    this.recalling?.(undefined);
    this.frame?.close();
    this.node.remove();
  }

  private hear(message: FromFrame): void {
    const { options } = this;
    if (message.type === "log") options.onLog?.(message.message, message.seconds);
    else if (message.type === "report") options.onReport?.(message.name, message.value, message.seconds);
    else if (message.type === "error") options.onMistake?.(mistakeIn(message), message.seconds);
    else if (message.type === "nodes" || message.type === "node" || message.type === "picked" || message.type === "refused") options.onInspect?.(message);
    else if (message.type === "recording") this.recalling?.(message.text);
    else if (message.type === "again") options.onAgain?.();
    else if (message.type === "tapped") options.onTapped?.();
    else if (message.type === "active") {
      this.node.toggleAttribute("data-active", message.active);
      options.onActive?.(message.active);
    } else if (message.type === "leave") {
      this.frame?.node.blur();
      if (this.before?.isConnected) this.before.focus({ preventScroll: true });
    }
  }

  /** Without `allow-same-origin` the frame counts as a foreign site: it can't read this page or its cookies, or use its login. */
  private openFrame(onMessage: (message: FromFrame) => void): Frame {
    const node = document.createElement("iframe");
    node.setAttribute("sandbox", "allow-scripts");
    node.title = this.options.title;
    // It is large, and a page with only notebooks never needs it.
    import("./generated/runner").then(({ default: script, hash }) => (node.srcdoc = closedPage({ script, hash, style: STYLE })), () => onMessage({ type: "error", message: "The engine couldn't be loaded. Check the connection, and try again.", seconds: 0 }));
    node.toggleAttribute("data-starting", true);
    let closing = false, started = false, unanswered = 0, messages = 0;
    const stop = (message: string) => {
      if (closing) return;
      onMessage({ type: "error", message, seconds: 0 });
      if (started) this.stop();
    };
    // While the page can't be seen, a browser may let everything in it wait.
    const watch = setInterval(() => {
      messages = 0;
      if (!started || document.hidden) return void (unanswered = 0);
      if (++unanswered > UNANSWERED) {
        Player.stuckAt = performance.now();
        // A new scene would join it in its process for as long as it is there.
        remove();
        return stop("The scene stopped answering, so it was closed. Something in it never ends, or in another scene on this page.");
      }
      node.contentWindow?.postMessage({ type: "beat" } satisfies ToFrame, "*");
    }, 1000);
    const remove = () => {
      clearInterval(watch);
      removeEventListener("message", listen);
      node.remove();
    };
    const listen = (event: MessageEvent) => {
      if (event.source !== node.contentWindow) return;
      if (++messages > MOST_MESSAGES && !closing) {
        stop("The scene was closed, because it sent far too many messages.");
        // What it sent already is still on its way, and is thrown away with the frame.
        return remove();
      }
      const message = readFromFrame(event.data);
      if (message?.type === "running") started = true;
      if (message?.type === "closed") remove();
      else if (message?.type === "beat") unanswered = 0;
      else if (message && !closing) onMessage(message);
    };
    addEventListener("message", listen);
    this.node.append(node);
    return {
      node, remove,
      // "*" because a closed frame has no origin to name.
      send: (message) => node.contentWindow?.postMessage(message, "*"),
      close: () => {
        closing = true;
        // Gone for everyone at once, and removed as soon as it has answered. One that is stuck doesn't answer.
        node.style.display = "none";
        node.toggleAttribute("data-closing", true);
        node.contentWindow?.postMessage({ type: "close" } satisfies ToFrame, "*");
        setTimeout(remove, 300);
      },
    };
  }
}

const mistakeIn = ({ message, path, line }: FromFrame & { type: "error" }): Mistake => ({ message, ...(path !== undefined && { path }), ...(line !== undefined && { line }) });
