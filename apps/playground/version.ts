import { button } from "@lasse-engine/studio/src/ui";
import { RefreshCw } from "lucide";

/** The commit that this page was built from. Only the published one has it. */
export const build = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_BUILD;
const EVERY = 10_000;

/** Looks for a newer version while the page can be seen. The first page loads it by itself. Anywhere else someone may be in the middle of something, so a button offers it. */
export function followVersion(isFree: () => boolean): void {
  if (!build) return;
  let offered = false;
  const look = async () => {
    if (document.hidden) return;
    const now = await fetch("./version.json", { cache: "no-store" }).then((answer) => (answer.ok ? (answer.json() as Promise<{ build?: unknown }>) : undefined)).catch(() => undefined);
    if (typeof now?.build !== "string" || now.build === build) return;
    // Once for each version, in case the page itself comes from an old copy.
    if (isFree() && sessionStorage.getItem("lasse:loaded") !== now.build) {
      sessionStorage.setItem("lasse:loaded", now.build);
      return location.reload();
    }
    if (offered) return;
    offered = true;
    const offer = button({ icon: RefreshCw, label: "Load the new version", variant: "brand", onClick: () => location.reload() });
    offer.classList.add("new-version");
    document.body.append(offer);
  };
  setInterval(() => void look(), EVERY);
  document.addEventListener("visibilitychange", () => void look());
}
