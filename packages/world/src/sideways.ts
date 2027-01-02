/**
 * Lets something fill the whole screen while a phone is held sideways, without the bar of the browser. Browsers allow that when the phone is turned, or else with the next tap. Whoever leaves it by hand isn't
 * brought back before the phone is turned again. iPhones only allow it for pages on the home screen, which never have a bar. Gives a function that ends it.
 */
export function fillSideways(element: HTMLElement, when: () => boolean = () => true): () => void {
  if (!document.fullscreenEnabled || !("requestFullscreen" in element) || !matchMedia("(pointer: coarse)").matches) return () => {};
  const sideways = matchMedia("(orientation: landscape)");
  let own = false, left = false;
  const fill = (turning = false) => {
    if (!(sideways.matches || turning) || left || document.fullscreenElement || !when()) return;
    void element.requestFullscreen({ navigationUI: "hide" }).then(() => (own = true), () => { /* It is tried again with the next tap. */ });
  };
  const turned = () => {
    left = false;
    if (sideways.matches) return fill();
    if (own && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    own = false;
  };
  const changed = () => { if (!document.fullscreenElement && sideways.matches) left = true; };
  sideways.addEventListener("change", turned);
  document.addEventListener("fullscreenchange", changed);
  // A tap in a closed frame on this page only shows as the page losing the focus to it.
  const tapped = () => fill();
  window.addEventListener("pointerup", tapped);
  window.addEventListener("blur", tapped);
  // Chrome only takes the turning itself as a reason during this event, and the page has its new size a little later.
  const turning = () => { if (screen.orientation.type.startsWith("landscape")) { left = false; fill(true); } };
  (screen.orientation as ScreenOrientation | undefined)?.addEventListener("change", turning);
  fill();
  return () => {
    sideways.removeEventListener("change", turned);
    document.removeEventListener("fullscreenchange", changed);
    (screen.orientation as ScreenOrientation | undefined)?.removeEventListener("change", turning);
    window.removeEventListener("pointerup", tapped);
    window.removeEventListener("blur", tapped);
    if (own && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
  };
}
