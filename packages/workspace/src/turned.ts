import { button } from "@lasse-engine/studio/src/parts";
import { Maximize, Minimize } from "lucide";

interface TurnedOptions {
  /** Whether there is something to show large now. It is asked when something happened that could change it. */
  ready(): boolean;
}

/**
 * On a phone that is held sideways there is no room for a game and its tools. There the game takes the whole page, over everything else, until the phone is upright again or someone wants the tools back.
 * It stays where it is in the page, because a frame that moves begins again. iPhones let no page fill the screen itself, so their own bar stays.
 */
export function fillWhenTurned(place: HTMLElement, { ready }: TurnedOptions) {
  // By its height too: a tablet has room for both. The keyboard of a phone makes the page low, but doesn't turn the phone.
  const low = matchMedia("(pointer: coarse) and (orientation: landscape) and (max-height: 500px)");
  const isTurned = () => low.matches && !(screen.orientation?.type ?? "").startsWith("portrait");
  let filled = false, left = false;
  const back = button({ icon: Minimize, label: "Back to the tools", iconOnly: true, onClick: () => { left = true; end(); } });
  const again = button({ icon: Maximize, label: "Fill the page", iconOnly: true, onClick: () => { left = false; update(); } });
  back.classList.add("ws-back");
  back.hidden = again.hidden = true;
  place.append(back);

  function end(): void {
    if (filled) {
      filled = false;
      place.hidePopover();
      place.removeAttribute("popover");
      place.parentElement!.style.minHeight = "";
    }
    back.hidden = true;
    again.hidden = !isTurned() || !("showPopover" in place);
  }
  function update(): void {
    if (!isTurned() || !("showPopover" in place)) {
      left = false;
      return end();
    }
    if (filled || left || !ready() || place.getClientRects().length === 0) {
      if (!filled) again.hidden = false;
      return;
    }
    // What is around it keeps its size, so that nothing has moved when it comes back.
    place.parentElement!.style.minHeight = `${place.parentElement!.offsetHeight}px`;
    place.popover = "manual";
    place.showPopover();
    filled = true;
    back.hidden = false;
    again.hidden = true;
  }
  low.addEventListener("change", update);
  update();
  return {
    /** For the bar with the tools. */
    button: again,
    update, end,
    destroy() {
      low.removeEventListener("change", update);
      end();
    },
  };
}
