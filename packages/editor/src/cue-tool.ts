// Places the sounds of an animation by ear: it plays again and again, and each sound has a slider in milliseconds. The engine itself plays it, so it sounds as it does in the game.
import { cellBox } from "@lasse-engine/core";
import { button, element, icon } from "@lasse-engine/studio/src/ui";
import { AnimatedSprite, Camera, Script, showGame, type AnimationFile, type GameOptions, type ProjectFile } from "@lasse-engine/world";
import { ClipboardCopy, Pause, Play, Plus, Save, Undo2, X } from "lucide";
import "./editor.css";
import { nameField, numberField, selectField } from "./fields";

type Cue = NonNullable<AnimationFile["cues"]>[number];
/** Where the cues of an animation are kept: a JSON file, and the names that lead to the animation in it. */
export interface CuePlace { file: string; path: string[] }
export interface CueToolOptions {
  project: ProjectFile;
  images: GameOptions["images"];
  sounds: NonNullable<GameOptions["sounds"]>;
  /** Without a place, the cues can only be copied. */
  placeOf?(set: string, animation: string): CuePlace | undefined;
  /** What it begins with. */
  start?: { set: string; animation: string };
  /** Where the program listens that saves (`npm run save -- <folder>`). */
  saveAt?: string;
}

const WIDTH = 480, HEIGHT = 320, PAUSE = 0.6;
const NONE = "No sound";

/** Plays an animation that only plays once again after a moment. */
class Again extends Script<AnimatedSprite> {
  override ready(): void { this.node.on("end", (name) => this.after(PAUSE, () => { if (this.node.animation === name) this.node.play(name); })); }
}

const inMs = (seconds: number) => Math.round(seconds * 1000);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Without what says nothing. */
const plain = ({ at, frame, name, sound, volume = 1, shift = 0 }: Cue): Cue => ({
  ...(at !== undefined && { at }), ...(frame !== undefined && { frame }), ...(name ? { name } : {}), ...(sound !== undefined && { sound }), ...(volume !== 1 && { volume }), ...(shift !== 0 && { shift }),
});

export async function mountCueTool(parent: HTMLElement, { project, images, sounds, placeOf = () => undefined, start, saveAt = "http://127.0.0.1:8171" }: CueToolOptions): Promise<{ destroy(): void }> {
  const all = Object.entries(project.animations ?? {}).flatMap(([set, animations]) => Object.keys(animations).map((name) => ({ set, name }))), [first] = all;
  if (!first) throw new Error("this project has no animations");
  let now = all.find(({ set, name }) => set === start?.set && name === start.animation) ?? first;
  /** As they are in the file, and as they are here. */
  const keyOf = ({ set, name }: typeof now) => JSON.stringify([set, name]), fileOf = ({ set, name }: typeof now): AnimationFile => project.animations![set]![name]!;
  const kept = new Map(all.map((one) => [keyOf(one), structuredClone(fileOf(one).cues ?? [])])), edited = new Map([...kept].map(([key, cues]) => [key, structuredClone(cues)]));
  const cues = () => edited.get(keyOf(now))!, isChanged = (one: typeof now) => !same(kept.get(keyOf(one))!.map(plain), edited.get(keyOf(one))!.map(plain));

  const stage = element("div", "jq-cue-stage"), status = element("p", "jq-message");
  status.setAttribute("role", "status");
  const say = (text: string) => void (status.textContent = text);
  const view = await showGame(stage, {
    project: { ...project, scenes: { stage: { children: [{ kind: "AnimatedSprite", name: "body", animations: now.set, play: now.name, scripts: { Again: {} } }, { kind: "Camera", name: "eye" }] } } },
    images, sounds, scripts: { Again }, start: "stage", keys: {}, screen: { width: WIDTH, height: HEIGHT, background: "#0d1628" }, label: "The animation",
  });
  const body = view.world.root.find("body", AnimatedSprite), eye = view.world.root.find("eye", Camera);

  /** The times of its frames in the order in which they play, in seconds. */
  const played = () => {
    const file = fileOf(now), { columns = 1, rows = 1 } = project.sheets[file.sheet]!, { framesPerSecond = 10, repeat } = file;
    const frames = (file.frames ?? Array.from({ length: columns * rows }, (_, i) => i)).map((frame) => (typeof frame === "number" ? { cell: frame, seconds: 1 / framesPerSecond } : { cell: frame.cell, seconds: frame.seconds ?? 1 / framesPerSecond }));
    return repeat === "back-and-forth" ? [...frames, ...frames.slice(1, -1).reverse()] : frames;
  };
  const lengthOf = () => played().reduce((sum, { seconds }) => sum + seconds, 0);
  const startOf = ({ at, frame = 0 }: Cue) => at ?? played().slice(0, frame).reduce((sum, { seconds }) => sum + seconds, 0);

  // ---- The bar ----

  const which = selectField("Animation", all.map((one) => [keyOf(one), `${one.set}: ${one.name}`] as const), (key) => open(all.find((one) => keyOf(one) === key)!));
  const speed = selectField("Speed", [["0.25", "Quarter"], ["0.5", "Half"], ["1", "As in the file"], ["1.5", "1.5 times"], ["2", "Twice"], ["4", "4 times"]], (value) => (body.speed = Number(value)));
  speed.set("1");
  const playButton = element("wa-button");
  Object.assign(playButton, { size: "s", variant: "brand" });
  const showPlaying = () => {
    const sign = icon(view.loop.paused ? Play : Pause);
    sign.setAttribute("slot", "start");
    playButton.replaceChildren(sign, view.loop.paused ? "Play" : "Pause");
  };
  playButton.addEventListener("click", () => {
    if (view.loop.paused) view.loop.resume();
    else view.loop.pause();
    showPlaying();
  });
  const saving = button({ icon: Save, label: "Save", variant: "brand", onClick: () => void save() });
  const back = button({ icon: Undo2, label: "As it was saved", onClick: () => change(() => structuredClone(kept.get(keyOf(now))!), true) });
  const copy = button({ icon: ClipboardCopy, label: "Copy", hint: "Copies the cues of this animation as text", onClick: () => {
    navigator.clipboard.writeText(`"cues": ${JSON.stringify(cues().map(plain))}`).then(() => say("Copied."), () => say("The browser didn't allow copying."));
  } });

  // ---- The line with the pictures and the sounds ----

  const strip = element("div", "jq-cue-frames"), line = element("div", "jq-cue-now"), rows = element("div", "jq-cue-rows"), ruler = element("p", "jq-note");
  const pictures = new Map<string, Promise<HTMLImageElement>>();
  const pictureOf = (name: string) => {
    let found = pictures.get(name);
    if (!found) {
      const file = images[name]!, picture = new Image();
      picture.src = "url" in file ? file.url : `data:image/svg+xml,${encodeURIComponent(file.svg)}`;
      pictures.set(name, (found = picture.decode().then(() => picture)));
    }
    return found;
  };

  function showFrames(): void {
    const { sheet: name, mirrored = false } = fileOf(now), sheet = project.sheets[name]!, mine = now;
    const boxes = played().map(({ cell, seconds }, i) => {
      const small = element("canvas"), box = element("div", "", small, element("span", "", String(i)));
      // Together more than 1, or they wouldn't fill the line.
      box.style.flexGrow = String(seconds * 1000);
      box.title = `Frame ${i}, ${inMs(seconds)} ms`;
      return { cell, small, box };
    });
    strip.replaceChildren(...boxes.map(({ box }) => box));
    void pictureOf(sheet.image).then((picture) => {
      if (now !== mine) return;
      for (const { cell, small } of boxes) {
        const from = cellBox({ width: picture.naturalWidth, height: picture.naturalHeight }, sheet, cell), size = Math.min(2, 96 / Math.max(from.width, from.height));
        [small.width, small.height] = [Math.max(1, Math.round(from.width * size)), Math.max(1, Math.round(from.height * size))];
        const context = small.getContext("2d")!;
        context.imageSmoothingEnabled = sheet.smooth ?? true;
        if (mirrored) context.setTransform(-1, 0, 0, 1, small.width, 0);
        context.drawImage(picture, from.x, from.y, from.width, from.height, 0, 0, small.width, small.height);
      }
    }, () => say(`The picture ${sheet.image} couldn't be loaded.`));
    ruler.textContent = `One round takes ${inMs(lengthOf())} ms${fileOf(now).repeat === "once" ? ". It plays once in the game, and again and again here" : ""}.`;
  }

  /** Other cues for this animation. `redraw` is for when there are more or fewer of them. */
  function change(edit: (before: Cue[]) => Cue[], redraw = false): void {
    const next = edit(cues());
    edited.set(keyOf(now), next);
    // One without a name and a sound does nothing yet.
    view.world.setCues(now.set, now.name, next.map(plain).filter(({ name, sound }) => name !== undefined || sound !== undefined));
    say("");
    if (redraw) showRows();
    showState();
  }

  function showRows(): void {
    const names = Object.keys(project.sounds ?? {}).filter((name) => project.sounds![name]!.group !== "music");
    rows.replaceChildren(...cues().map((_, i) => {
      const cue = () => cues()[i]!, put = (more: Partial<Cue>) => change((before) => before.map((one, at) => (at === i ? { ...one, ...more } : one)));
      const what = () => cue().sound ?? cue().name ?? "nothing yet";
      const slider = Object.assign(element("input", "jq-cue-slider"), { type: "range", min: "0", max: String(inMs(lengthOf())), step: "1" });
      const show = () => {
        const ms = inMs(startOf(cue()));
        slider.value = String(ms);
        slider.setAttribute("aria-label", `When: ${what()}`);
        slider.setAttribute("aria-valuetext", `${ms} milliseconds`);
        time.set(ms);
        note.textContent = cue().frame === undefined ? "" : `At the start of frame ${cue().frame}. Moving it gives it a time of its own.`;
      };
      const move = (ms: number) => {
        // The end is rarely a whole number of milliseconds.
        const { frame: _, ...rest } = cue();
        change((before) => before.map((one, at) => (at === i ? { ...rest, at: Math.min(lengthOf(), ms / 1000) } : one)));
        show();
      };
      const time = numberField({ label: "Time (ms)", onInput: (ms) => { if (ms! <= inMs(lengthOf())) move(ms!); } });
      const note = element("span", "jq-note");
      slider.addEventListener("input", () => move(Number(slider.value)));
      const sound = selectField("Sound", [NONE, ...names].map((name) => [name, name] as const), (name) => {
        const { sound: _, ...rest } = cue();
        change((before) => before.map((one, at) => (at === i ? { ...rest, ...(name !== NONE && { sound: name }) } : one)));
        show();
      });
      sound.set(cue().sound ?? NONE);
      const volume = numberField({ label: "Volume (%)", onInput: (value) => put({ volume: value! / 100 }) });
      volume.set((cue().volume ?? 1) * 100);
      const early = numberField({ label: "Head start (ms)", hint: "For a sound file that begins late. The same at any speed.", onInput: (ms) => { if (ms! < inMs(lengthOf())) put({ shift: ms === 0 ? 0 : -ms! / 1000 }); } });
      early.set(Math.max(0, -inMs(cue().shift ?? 0)));
      const name = nameField("Name for scripts", (value) => {
        put({ name: value });
        name.set(value);
        show();
      });
      name.set(cue().name ?? "");
      show();
      const row = element("div", "jq-cue-row", slider, element("div", "jq-cue-fields", sound.element, time.element, volume.element, early.element, name.element,
        button({ icon: X, label: "Remove", iconOnly: true, onClick: () => change((before) => before.filter((_, at) => at !== i), true) }), note));
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", `Sound ${i + 1}`);
      return row;
    }));
  }

  function showState(): void {
    const changed = all.filter(isChanged);
    saving.disabled = changed.length === 0;
    back.disabled = !isChanged(now);
    left.textContent = changed.length === 0 ? "" : `Not saved yet: ${changed.map(({ set, name }) => `${set}: ${name}`).join(", ")}`;
  }

  function open(one: typeof now): void {
    now = one;
    body.animations = one.set;
    body.play(one.name);
    which.set(keyOf(one));
    say("");
    showFrames();
    showRows();
    showState();
  }

  async function save(): Promise<void> {
    saving.disabled = true;
    const done: string[] = [];
    try {
      for (const one of all.filter(isChanged)) {
        const place = placeOf(one.set, one.name), mine = edited.get(keyOf(one))!.map(plain), before = kept.get(keyOf(one))!;
        if (mine.some(({ name, sound }) => name === undefined && sound === undefined)) throw new Error(`${one.set}: ${one.name} has one without a sound or a name.`);
        if (!place) throw new Error(`${one.set}: ${one.name} isn't in a file that can be saved. Use Copy.`);
        const answer = await fetch(`${saveAt}/cues`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...place, cues: mine, before }) })
          .catch(() => { throw new Error("The program that saves isn't running. Start it with: npm run save -- <folder of the game>"); });
        if (!answer.ok) throw new Error(((await answer.json().catch(() => ({}))) as { error?: string }).error ?? "It couldn't be saved.");
        kept.set(keyOf(one), structuredClone(mine));
        done.push(place.file);
      }
      say(`Saved in ${[...new Set(done)].join(", ")}.`);
    } catch (error) {
      say((error as Error).message);
    }
    showState();
  }

  const left = element("p", "jq-note jq-cue-left");
  const page = element("div", "wa-dark jq-studio jq-cues",
    element("div", "jq-bar", which.element, speed.element, playButton, saving, back, copy), stage,
    element("div", "jq-cue-line", strip, rows, line),
    element("div", "jq-cue-foot", button({ icon: Plus, label: "Add a sound", onClick: () => change((before) => [...before, { at: Math.round(lengthOf() * 500) / 1000 }], true) }), ruler), left, status);
  parent.replaceChildren(page);
  showPlaying();
  open(now);

  // The line that runs over the pictures, and the camera once the picture is there.
  let frame = 0, seen = "";
  const draw = () => {
    frame = requestAnimationFrame(draw);
    line.style.setProperty("--part", String(Math.min(1, body.seconds / lengthOf())));
    const { sheet } = fileOf(now), cell = view.cellOf(sheet);
    if (!cell || seen === sheet) return;
    seen = sheet;
    const fits = Math.min(WIDTH / cell.width, HEIGHT / cell.height) * 0.85;
    eye.zoom = fits >= 1 ? Math.min(8, Math.floor(fits)) : fits;
    Object.assign(eye, { x: cell.width / 2 - cell.feet.x, y: cell.height / 2 - cell.feet.y });
  };
  draw();
  const leaving = (event: BeforeUnloadEvent) => { if (all.some(isChanged)) event.preventDefault(); };
  addEventListener("beforeunload", leaving);

  return { destroy() {
    cancelAnimationFrame(frame);
    removeEventListener("beforeunload", leaving);
    view.destroy();
    page.remove();
  } };
}
