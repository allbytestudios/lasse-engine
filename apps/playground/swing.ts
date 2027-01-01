import type { AssetManifest } from "@lasse-engine/assets";
import { synthesize } from "@lasse-engine/audio";
import { mountCueTool } from "@lasse-engine/editor";
import type { ProjectFile } from "@lasse-engine/world";
import animations from "./swing/animations.json";

// Someone with a hammer, for placing sounds in an animation. Open it at `#sounds`, and for saving run `npm run save -- apps/playground/swing`. `?save=8172` is for when that listens at another port.

/** How far the hammer is turned in each picture. */
const TURNS = [-20, -55, -95, -30, 60, 20];
const smith = TURNS.map((turn, i) => `<g transform="translate(${i * 80 + 34} 0)"><rect x="-10" y="34" width="20" height="26" rx="7" fill="#c8553d"/><rect x="-8" y="58" width="6" height="14" rx="3" fill="#2b3a55"/><rect x="2" y="58" width="6" height="14" rx="3" fill="#35476a"/>
  <circle cy="24" r="10" fill="#f0c9a0"/><path d="M-10 24a10 10 0 0 1 20 0q-10-7-20 0" fill="#5b3a29"/><g transform="translate(6 42) rotate(${turn})"><rect y="-2" width="26" height="4" fill="#8a5a34"/><rect x="22" y="-8" width="9" height="16" rx="2" fill="#9aa4b8"/></g><rect x="24" y="62" width="20" height="10" fill="#5b6070"/></g>`).join("");
const images: AssetManifest["images"] = { smith: { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="76" viewBox="0 0 480 76">${smith}</svg>` } };
const RATE = 22050, tone = (notes: Parameters<typeof synthesize>[0], seconds: number) => ({ samples: synthesize(notes, seconds, RATE), sampleRate: RATE });
const sounds: AssetManifest["sounds"] = {
  clang: tone([{ pitch: 88, start: 0, length: 0.5, volume: 0.3 }, { pitch: 95, start: 0, length: 0.35, volume: 0.2 }], 0.5),
  swish: tone(Array.from({ length: 12 }, (_, i) => ({ pitch: 60 + i * 2, start: i * 0.012, length: 0.04, volume: 0.1 })), 0.2),
};
const project = { sheets: { smith: { image: "smith", columns: 6, feet: [34, 72] } }, animations, sounds: { clang: { file: "clang" }, swish: { file: "swish" } }, scenes: {} } as unknown as ProjectFile;

export const mountSwing = (host: HTMLElement) => mountCueTool(host, {
  project, images, sounds, placeOf: (set, animation) => ({ file: "animations.json", path: [set, animation] }),
  saveAt: `http://127.0.0.1:${Number(new URLSearchParams(location.search).get("save") ?? 8171)}`,
});
