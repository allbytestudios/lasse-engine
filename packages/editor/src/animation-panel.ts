import { cellBox } from "@lasse-engine/core";
import { button, element, icon } from "@lasse-engine/studio/src/ui";
import type { AnimationFile } from "@lasse-engine/world";
import { ArrowLeft, ArrowRight, Compass, Footprints, Pause, Play, Shapes, StepBack, StepForward, X } from "lucide";
import type { Panel, Shared } from "./editor";
import { nameField, numberField, selectField, switchField } from "./fields";
import { Preview } from "./preview";
import {
  cellOf, FRAMES_PER_SECOND, framesOf, lengthOf, moveCues, moveFrame, otherDirections, putAnimation, removeAnimation, renameAnimation, scenesWith, secondsOf, setSeconds, shareTiming, splitName,
  useSheet, type Frame, type Repeat,
} from "./project";
import { SheetView } from "./sheet-view";

const THUMBNAIL = 56;
/** What the preview shows, for all animations. It isn't part of the project. */
const looks = { speed: 1, before: false, moving: false, walking: 100 };
export const walkingSpeed = (): number => looks.walking;

/** The frames of an animation and their timing, with a preview. */
export function animationPanel(shared: Shared, set: string, name: string, actions: { walk(): void; object(): void }): Panel {
  const animation = (): AnimationFile => shared.project.files.animations![set]![name]!;
  const frames = () => framesOf(shared.project, animation());
  const put = (change: (before: AnimationFile, frames: Frame[]) => Partial<AnimationFile>, group?: string) => shared.edit((before) => {
    const old = before.files.animations![set]![name]!;
    return putAnimation(before, set, name, { ...old, ...change(old, framesOf(before, old)) });
  }, group && `${group} of ${set}, ${name}`);
  let chosen = 0;
  let destroyed = false;

  // Preview
  const preview = new Preview(() => showFrame());
  const playButton = element("wa-button");
  playButton.size = "s";
  playButton.variant = "brand";
  const toggle = () => (preview.playing ? preview.pause() : preview.play());
  playButton.addEventListener("click", toggle);
  const place = element("span", "jq-place");
  const applyLooks = () => {
    Object.assign(preview, { speed: looks.speed, before: looks.before, floorSpeed: looks.moving ? looks.walking : 0 });
    showWalk();
  };
  const speed = selectField("Speed", [["1", "Real speed"], ["0.5", "Half speed"], ["0.25", "Quarter speed"]], (value) => {
    looks.speed = Number(value);
    applyLooks();
  });
  const before = switchField("Previous frame behind it", (on) => {
    looks.before = on;
    applyLooks();
  });
  const step = (by: 1 | -1) => {
    preview.step(by);
    choose(preview.frame);
  };
  const transport = element("div", "jq-transport",
    button({ icon: StepBack, label: "Previous frame", iconOnly: true, onClick: () => step(-1) }), playButton,
    button({ icon: StepForward, label: "Next frame", iconOnly: true, onClick: () => step(1) }), place, speed.element, before.element);

  // Frames
  const strip = element("div", "jq-strip");
  const chosenTitle = element("span", "jq-place");
  const own = numberField({
    label: "Its own time (ms)", least: 1, step: 0.5, optional: true,
    onInput: (value) => put((_, all) => ({ frames: setSeconds(all, chosen, value === undefined ? undefined : value / 1000) }), `time of frame ${chosen}`),
  });
  const move = (by: 1 | -1) => {
    const to = chosen + by;
    if (to < 0 || to >= frames().length) return;
    const from = chosen;
    chosen = to;
    preview.goTo(to); // the preview follows the frame that moves
    put((old, all) => ({ frames: moveFrame(all, from, to), ...moveCues(old, (frame) => (frame === from ? to : frame === to ? from : frame)) }));
  };
  const remove = () => {
    if (frames().length === 1) return shared.say("An animation needs at least one frame.");
    const at = chosen;
    chosen = Math.max(0, Math.min(at, frames().length - 2));
    preview.goTo(chosen);
    put((old, all) => ({ frames: all.filter((_, i) => i !== at), ...moveCues(old, (frame) => (frame === at ? undefined : frame > at ? frame - 1 : frame)) }));
  };
  const frameTools = element("div", "jq-frame-tools", chosenTitle, own.element,
    button({ icon: ArrowLeft, label: "Move frame earlier", iconOnly: true, onClick: () => move(-1) }),
    button({ icon: ArrowRight, label: "Move frame later", iconOnly: true, onClick: () => move(1) }),
    button({ icon: X, label: "Remove frame", iconOnly: true, onClick: remove }));
  strip.addEventListener("keydown", (event) => {
    if (event.key === "Delete") remove();
  });
  const picker = new SheetView({
    label: "The sheet. Click frames to add them, or use the arrow keys and Enter.",
    onPick: (cells) => put((_, all) => ({ frames: [...all, ...cells] }), "added frames"),
    onDone: shared.endGroup,
  });

  // Properties
  const title = nameField("Name", (to) => {
    if (Object.hasOwn(shared.project.files.animations![set]!, to)) shared.say(`${set} already has an animation called ${to}.`);
    else shared.edit((old) => renameAnimation(old, set, name, to), undefined, { kind: "animation", set, name: to });
  });
  const sheet = selectField("Sheet", Object.keys(shared.project.files.sheets).map((known) => [known, known] as const), (to) => shared.edit((old) => useSheet(old, set, name, to)));
  const rate = numberField({ label: "Frames per second", least: 0.1, step: 0.5, onInput: (value) => put(() => ({ framesPerSecond: value! }), "frames per second") });
  const repeat = selectField<Repeat>("Repeat", [["loop", "Again and again"], ["once", "Once"], ["back-and-forth", "Back and forth"]], (value) => put(() => ({ repeat: value })));
  const mirrored = switchField("Mirrored", (on) => put(() => ({ mirrored: on })));
  const length = element("p", "jq-note");
  const share = button({ icon: Compass, label: "Same timing for all directions", onClick: () => {
    shared.edit((old) => shareTiming(old, set, name));
    shared.say(`The ${otherDirections(shared.project, set, name).length} other directions of ${splitName(name).base} have the same timing now.`);
  } });

  // Walking
  const moving = switchField("Moving floor", (on) => {
    looks.moving = on;
    applyLooks();
  });
  const walking = numberField({ label: "Walking speed", hint: "Pixels of the picture in a second.", least: 1, step: 0.5, onInput: (value) => {
    looks.walking = value!;
    applyLooks();
  } });
  const distance = numberField({ label: "Distance in one round", hint: "Pixels. This changes the frames per second, so that the feet don't slide.", least: 1, step: 0.5, onInput: (value) => {
    // The whole animation should take as long as walking this far. Frames with their own time are stretched along.
    put((old, all) => {
      const factor = value! / looks.walking / lengthOf(shared.project, { ...old, frames: all });
      const at = all.map((frame) => (typeof frame === "number" || frame.seconds === undefined ? frame : { ...frame, seconds: frame.seconds * factor }));
      return { framesPerSecond: (old.framesPerSecond ?? FRAMES_PER_SECOND) / factor, frames: at };
    }, "distance");
  } });

  function choose(frame: number): void {
    if (frame !== chosen) shared.endGroup();
    chosen = frame;
    showChosen();
  }

  /** The things that change while it plays. */
  function showFrame(): void {
    const { frame, playing } = preview, all = frames();
    for (const [i, item] of [...strip.children].entries()) item.toggleAttribute("data-now", i === frame);
    place.textContent = `Frame ${frame} of 0 to ${all.length - 1}`;
    const label = playing ? "Pause" : "Play";
    if (playButton.textContent !== label) {
      const sign = icon(playing ? Pause : Play);
      sign.setAttribute("slot", "start");
      playButton.replaceChildren(sign, label);
    }
    if (frame < all.length) picker.show({ sheet: shared.project.files.sheets[animation().sheet]!, picture: picture(), used: new Set(all.map(cellOf)), current: cellOf(all[frame]!) });
  }

  const picture = () => shared.pictures.of(shared.project, animation().sheet);

  function showChosen(): void {
    const all = frames(), frame = all[chosen]!;
    for (const [i, item] of [...strip.children].entries()) item.setAttribute("aria-pressed", String(i === chosen));
    chosenTitle.textContent = `Frame ${chosen}`;
    own.set(typeof frame === "number" || frame.seconds === undefined ? undefined : frame.seconds * 1000);
  }

  function showStrip(): void {
    const now = animation(), cut = shared.project.files.sheets[now.sheet]!, { image } = picture();
    const hadFocus = strip.contains(document.activeElement);
    strip.replaceChildren(...frames().map((frame, i) => {
      const box = cellBox(image, cut, cellOf(frame));
      const zoom = THUMBNAIL / Math.max(box.width, box.height);
      const small = Object.assign(element("canvas"), { width: THUMBNAIL * 2, height: THUMBNAIL * 2 });
      const context = small.getContext("2d")!;
      context.imageSmoothingEnabled = cut.smooth ?? true;
      context.translate(THUMBNAIL, THUMBNAIL);
      context.scale(now.mirrored ? -zoom * 2 : zoom * 2, zoom * 2);
      context.drawImage(image, box.x, box.y, box.width, box.height, -box.width / 2, -box.height / 2, box.width, box.height);
      const time = `${Math.round(secondsOf(frame, now) * 1000)} ms`;
      const item = element("button", "jq-frame", small, element("span", "", time));
      item.type = "button";
      item.toggleAttribute("data-own", typeof frame !== "number");
      item.setAttribute("aria-label", `Frame ${i}, picture ${cellOf(frame)}, ${time}`);
      item.addEventListener("click", () => {
        preview.goTo(i);
        choose(i);
      });
      return item;
    }));
    if (hadFocus) (strip.children[chosen] as HTMLElement | undefined)?.focus();
  }

  function showWalk(): void {
    distance.set(lengthOf(shared.project, animation()) * looks.walking);
  }

  return {
    middle: element("div", "jq-center",
      element("div", "jq-views", element("div", "jq-preview", preview.canvas, transport),
        element("div", "jq-picker", element("p", "jq-hint", "Click frames to add them at the end."), picker.element)),
      strip, frameTools),
    side: element("div", "jq-properties", element("h2", "", "Animation"), title.element, sheet.element, rate.element, repeat.element, mirrored.element, length, share,
      element("h2", "", "Walking"), moving.element, walking.element, distance.element,
      element("div", "jq-actions",
        button({ icon: Footprints, label: "Walk around", onClick: actions.walk }),
        button({ icon: Shapes, label: "New object", hint: "Something that shows this animation, and its shapes", onClick: actions.object }),
        button({ icon: X, label: "Delete animation", onClick: () => {
          const uses = scenesWith(shared.project, set, name);
          if (uses.length > 0) shared.say(`${uses.join(", ")} shows this animation. Delete that first.`);
          else shared.edit((old) => removeAnimation(old, set, name));
        } }))),
    refresh() {
      const now = animation();
      chosen = Math.min(chosen, frames().length - 1);
      title.set(name);
      sheet.set(now.sheet);
      rate.set(now.framesPerSecond ?? FRAMES_PER_SECOND);
      repeat.set(now.repeat ?? "loop");
      mirrored.set(now.mirrored ?? false);
      speed.set(String(looks.speed) as "1");
      before.set(looks.before);
      moving.set(looks.moving);
      walking.set(looks.walking);
      length.textContent = `${frames().length} ${frames().length === 1 ? "frame" : "frames"}, ${lengthOf(shared.project, now).toFixed(2)} seconds.`;
      share.hidden = otherDirections(shared.project, set, name).length === 0;
      applyLooks();
      showStrip();
      showChosen();
      void preview.show(shared.project, set, name, picture()).then(() => { if (!destroyed) showFrame(); }, (error: Error) => shared.say(error.message));
    },
    toggle,
    destroy() {
      destroyed = true;
      preview.destroy();
      picker.destroy();
    },
  };
}
