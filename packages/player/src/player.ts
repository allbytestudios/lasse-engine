// A place on a page that plays a scene, in a closed frame.
import type { Build, Mistake } from "./build";
import type { Simple } from "@lasse-engine/world";
import { readFromFrame, type FromFrame, type Settings, type ToFrame } from "./messages";
import "./player.css";

const pageWith = (runner: string) => `<!doctype html><html><head><meta charset="utf-8"><style>
html, body { height: 100%; margin: 0; background: #10151f; }
body { display: grid; place-items: center; overflow: hidden; }
canvas { width: min(100vw, calc(100vh * var(--ratio, 1.333))) !important; outline: none; }
</style></head><body><script>${runner}</script></body></html>`;

/** After this long without an answer, a new run counts as stuck, in milliseconds. */
const PATIENCE = 20_000;
/** A browser has about 16 drawing surfaces for all its pages. With more scenes than this, the one that nobody has seen for the longest time is closed. */
const MOST_OPEN = 10;

export interface PlayerOptions {
  /** What the scene is, for people who can't see it. */
  title: string;
  onLog?(message: string, seconds: number): void;
  /** The scene told that something happened. `value` is already a text. */
  onReport?(name: string, value: string | undefined, seconds: number): void;
  /** The run that is shown stands still at this mistake. */
  onMistake?(mistake: Mistake, seconds: number): void;
  onActive?(active: boolean): void;
  /** Someone pressed Ctrl+Enter in the scene. */
  onAgain?(): void;
  /** News about the nodes of the scene, while someone looks at them: see `Player.inspect`. */
  onInspect?(news: Inspected): void;
  /** It was closed to make room for others. Run starts it again. */
  onClosed?(): void;
}

export type Inspected = Extract<FromFrame, { type: "nodes" | "node" | "picked" | "refused" }>;
export interface Run { build: Build; scene: string; settings: Settings }

interface Frame { node: HTMLIFrameElement; send(message: ToFrame): void; close(): void }

export class Player {
  /** All that play something, and the last one that was run or seen is the last one here. */
  private static readonly open = new Set<Player>();
  /** Whether it can be seen. One that can't may be closed when there are too many. */
  private seen = true;
  readonly node = document.createElement("div");
  /** What is shown now. */
  current: Run | undefined;
  private frame: Frame | undefined;
  private starting: { cancel(): void } | undefined;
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
  run(run: Omit<Run, "settings"> & { settings?: Settings }): Promise<Mistake | "replaced" | undefined> {
    this.starting?.cancel();
    return new Promise((resolve) => {
      const { build: { texts: _, ...build }, scene, settings = {} } = run;
      // What it says before it is shown counts only if it will be.
      const early: FromFrame[] = [];
      let shown = false;
      const end = (result: Mistake | "replaced") => {
        clearTimeout(timer);
        this.starting = undefined;
        frame.close();
        resolve(result);
      };
      const frame = this.openFrame((message) => {
        if (shown) return this.hear(message);
        if (message.type === "ready") return frame.send({ type: "run", build, scene, settings, title: this.options.title });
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
        this.current = { build: run.build, scene, settings: message.settings };
        for (const one of early) this.hear(one);
        this.touch();
        resolve(undefined);
      });
      const timer = setTimeout(() => end({ message: "The scene didn't start. Something in it takes very long." }), PATIENCE);
      this.starting = { cancel: () => end("replaced") };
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
    this.frame?.close();
    this.node.remove();
  }

  private hear(message: FromFrame): void {
    const { options } = this;
    if (message.type === "log") options.onLog?.(message.message, message.seconds);
    else if (message.type === "report") options.onReport?.(message.name, message.value, message.seconds);
    else if (message.type === "error") options.onMistake?.(mistakeIn(message), message.seconds);
    else if (message.type === "nodes" || message.type === "node" || message.type === "picked" || message.type === "refused") options.onInspect?.(message);
    else if (message.type === "again") options.onAgain?.();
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
    import("./generated/runner").then(({ default: runner }) => (node.srcdoc = pageWith(runner)), () => onMessage({ type: "error", message: "The engine couldn't be loaded. Check the connection, and try again.", seconds: 0 }));
    node.toggleAttribute("data-starting", true);
    let closing = false;
    const remove = () => {
      removeEventListener("message", listen);
      node.remove();
    };
    const listen = (event: MessageEvent) => {
      const message = event.source === node.contentWindow ? readFromFrame(event.data) : undefined;
      if (message?.type === "closed") remove();
      else if (message && !closing) onMessage(message);
    };
    addEventListener("message", listen);
    this.node.append(node);
    return {
      node,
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
