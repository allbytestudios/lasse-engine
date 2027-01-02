import { button } from "@lasse-engine/studio/src/parts";
import { Maximize, Minimize } from "lucide";
import "./turned.css";

interface TurnedOptions {
  /** Whether there is something to show large now. It is asked when something happened that could change it. */
  ready(): boolean;
}

/**
 * On a phone that is held sideways there is no room for a game and its tools. There the game takes the whole page, over everything else, until the phone is upright again or someone wants the tools back.
 * It stays where it is in the page, because a frame that moves begins again. The bar of the browser goes too, when the phone is turned or else with the next tap. iPhones don't allow that, so there it stays.
 */
export function fillWhenTurned(place: HTMLElement, { ready }: TurnedOptions) {
  const sideways = matchMedia("(orientation: landscape)"), turn = screen.orientation as ScreenOrientation | undefined;
  /** `turning` is while the phone turns, when the page still has its old size. The keyboard of a phone makes the page low, but doesn't turn the phone. A tablet has room for both. */
  const isTurned = (turning = false) => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) <= 500 && !(turn?.type ?? "").startsWith("portrait") && (turning || sideways.matches) && "showPopover" in place;
  /** `own` is whether this hid the bar, and `barWanted` turns false when someone brings it back by hand. */
  let filled = false, left = false, own = false, barWanted = true;
  const back = button({ icon: Minimize, label: "Back to the tools", iconOnly: true, onClick: () => { left = true; end(); } });
  const again = button({ icon: Maximize, label: "Fill the page", iconOnly: true, onClick: () => { left = false; barWanted = true; update(); } });
  back.classList.add("ws-back");
  back.hidden = again.hidden = true;
  place.append(back);

  /** Only works right after a tap, or while the phone turns. */
  function hideBar(): void {
    if (!filled || !barWanted || !document.fullscreenEnabled || document.fullscreenElement) return;
    void document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(() => {
      own = true;
      if (!filled) showBar();
    }, () => { /* It is tried again with the next tap. */ });
  }
  function showBar(): void {
    if (own && document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    own = false;
  }
  const changed = () => {
    if (!filled) return;
    if (!document.fullscreenElement) {
      own = barWanted = false;
      return;
    }
    // What fills the screen is above everything that was there before.
    place.hidePopover();
    place.showPopover();
  };

  function end(): void {
    if (filled) {
      filled = false;
      place.hidePopover();
      place.removeAttribute("popover");
      place.classList.remove("ws-filled");
      place.parentElement!.style.minHeight = "";
      showBar();
    }
    back.hidden = true;
    again.hidden = !isTurned();
  }
  function update(turning = false): void {
    if (!isTurned(turning)) {
      left = false;
      barWanted = true;
      return end();
    }
    if (filled || left || !ready() || place.getClientRects().length === 0) {
      if (!filled) again.hidden = false;
      return;
    }
    // What is around it keeps its size, so that nothing has moved when it comes back.
    place.parentElement!.style.minHeight = `${place.parentElement!.offsetHeight}px`;
    place.classList.add("ws-filled");
    place.popover = "manual";
    place.showPopover();
    filled = true;
    back.hidden = false;
    again.hidden = true;
    hideBar();
  }
  const turning = () => update(turn!.type.startsWith("landscape")), resized = () => update(), tapped = () => hideBar();
  sideways.addEventListener("change", resized);
  // Chrome only takes the turning itself as a reason for hiding its bar during this event.
  turn?.addEventListener("change", turning);
  document.addEventListener("fullscreenchange", changed);
  window.addEventListener("pointerup", tapped);
  update();
  return {
    /** For the bar with the tools. */
    button: again,
    update: () => update(), end,
    /** Call it when the game in a closed frame was tapped. */
    hideBar,
    destroy() {
      sideways.removeEventListener("change", resized);
      turn?.removeEventListener("change", turning);
      document.removeEventListener("fullscreenchange", changed);
      window.removeEventListener("pointerup", tapped);
      end();
    },
  };
}
