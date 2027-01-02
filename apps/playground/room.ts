import { build } from "./version";
import type { AssetManifest } from "@lasse-engine/assets";
import { synthesize } from "@lasse-engine/audio";
import { Door } from "@lasse-engine/editor/src/starter/door";
import { Menu, showGame, Walk, World, type GameView, type ProjectFile } from "@lasse-engine/world";
import chest from "./room/chest.json";
import { Chest } from "./room/chest";
import door from "./room/door.json";
import pause from "./room/pause.json";
import { Pause } from "./room/pause";
import player from "./room/player.json";
import files from "./room/project.json";
import room from "./room/room.json";
import neighbour from "./room/neighbour.json";
import table from "./room/table.json";
import { Neighbour } from "./room/neighbour";
import sheen from "./room/sheen.glsl?raw";
import yard from "./room/yard.json";

// A small room for trying out walking, walls and depth, and a large yard behind its door. Open it at `#room`. The files in `room/` describe it; only its pictures are drawn in code.

const FRAMES = 6;
const svg = (width: number, height: number, shapes: string) =>
  ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes}</svg>` });

/** One row of a person: legs that swing, and a face for the way they look. */
function personRow(look: "down" | "up" | "right", walking: boolean) {
  const eyes = { down: [-4, 4], right: [5], up: [] }[look];
  const frames = Array.from({ length: FRAMES }, (_, i) => {
    const swing = walking ? Math.sin((i / FRAMES) * Math.PI * 2) * 5 : 0;
    const [ax, ay] = look === "right" ? [swing, 0] : [0, swing / 2];
    return `<g transform="translate(${i * 40 + 20} 0)">
      <rect x="${-7 + ax}" y="${38 + ay}" width="6" height="14" rx="3" fill="#2b3a55"/><rect x="${1 - ax}" y="${38 - ay}" width="6" height="14" rx="3" fill="#35476a"/>
      <rect x="-10" y="20" width="20" height="23" rx="7" fill="#c8553d"/><circle cy="12" r="10" fill="#f0c9a0"/>
      <path d="M-10 12a10 10 0 0 1 20 0${look === "up" ? "a10 10 0 0 1-20 0" : "q-10-7-20 0"}" fill="#5b3a29"/>
      ${eyes.map((x) => `<circle cx="${x}" cy="14" r="1.6" fill="#222"/>`).join("")}</g>`;
  });
  return frames.join("");
}

/** Six rows: walking down, up and right, then standing the same ways. */
const person = [true, false].flatMap((walking) => (["down", "up", "right"] as const).map((look) => personRow(look, walking)))
  .map((row, i) => `<g transform="translate(0 ${i * 56})">${row}</g>`);

const face = (mouth: string) => svg(120, 120, `<circle cx="60" cy="125" r="45" fill="#c8553d"/><circle cx="60" cy="58" r="40" fill="#f0c9a0"/><path d="M20 58a40 40 0 0 1 80 0q-40-28-80 0" fill="#5b3a29"/><circle cx="46" cy="62" r="5"/><circle cx="74" cy="62" r="5"/><path d="${mouth}" stroke="#222" stroke-width="4" fill="none"/>`);

const images: AssetManifest["images"] = {
  neighbour: face("M48 80h24"), neighbourHappy: face("M44 76q16 14 32 0"),
  frame: svg(48, 48, `<rect x="2" y="2" width="44" height="44" rx="8" fill="#f3e6c8" stroke="#6b4a2b" stroke-width="4"/>`),
  floor: svg(400, 300, `<rect width="400" height="300" fill="#4a3b33"/><rect x="20" y="60" width="360" height="220" fill="#b98d5f"/>
    ${Array.from({ length: 10 }, (_, i) => `<path d="M20 ${82 + i * 22}H380" stroke="#a67c50"/>`).join("")}<rect x="20" y="20" width="360" height="40" fill="#d8c7a3"/>`),
  table: svg(100, 70, `<rect x="8" y="30" width="8" height="38" fill="#5e3c22"/><rect x="84" y="30" width="8" height="38" fill="#5e3c22"/><rect width="100" height="42" rx="5" fill="#8a5a34"/>`),
  chest: svg(50, 36, `<rect y="10" width="50" height="26" rx="3" fill="#7a4a22"/><rect width="50" height="16" rx="6" fill="#96602f"/><rect x="21" y="11" width="8" height="9" rx="2" fill="#e6c15a"/>`),
  chestOpen: svg(50, 36, `<rect y="10" width="50" height="26" rx="3" fill="#7a4a22"/><rect y="4" width="50" height="10" rx="3" fill="#2a180b"/><rect width="50" height="6" rx="3" fill="#96602f"/>`),
  person: svg(FRAMES * 40, 6 * 56, person.join("")),
  door: svg(44, 56, `<rect width="44" height="56" fill="#1a2438"/><path d="M0 0l12 5v51H0z" fill="#8a5a34"/>`),
  grass: svg(1200, 900, `<defs><pattern id="tufts" width="80" height="60" patternUnits="userSpaceOnUse"><path d="M10 20l3-7 3 7M50 46l3-7 3 7" stroke="#4f7a45" fill="none" stroke-width="2"/></pattern></defs>
    <rect width="1200" height="900" fill="#5f8f52"/><rect width="1200" height="900" fill="url(#tufts)"/><path d="M570 300h60v300h570v60H570z" fill="#c2a878"/>`),
  cloud: svg(200, 90, `<path d="M30 80a28 28 0 0 1 5-55 40 40 0 0 1 72-8 32 32 0 0 1 48 22 21 21 0 0 1 10 41z" fill="#fff"/>`),
  tree: svg(80, 116, `<path d="M35 112l2-50h6l2 50z" fill="#6b4a2b"/><path d="M40 2c26 8 36 30 32 48-4 20-18 26-32 26S12 70 8 50C4 32 14 10 40 2z" fill="#3f7a45"/><path d="M40 2c26 8 36 30 32 48-3 14-11 21-20 24 8-22 6-52-12-72z" fill="#356a3c"/>`),
  house: svg(300, 200, `<rect y="70" width="300" height="130" fill="#d8c7a3"/><path d="M-10 80L40 0h220l50 80z" fill="#9c4a38"/><rect x="40" y="105" width="50" height="45" fill="#7fb0d6"/><rect x="210" y="105" width="50" height="45" fill="#7fb0d6"/>`),
};
/** Many soft, short notes, so that it sounds a little like water. */
const water = synthesize(Array.from({ length: 120 }, (_, i) => ({ pitch: 70 + ((i * 37) % 23), start: (i / 120) * 4, length: 0.12, volume: 0.08 })), 4, 22050, true);
const sounds: AssetManifest["sounds"] = { water: { samples: water, sampleRate: 22050 } };
const project = { ...files, scenes: { room, yard, player, neighbour, table, chest, door, pause, "yard-tree": { kind: "Sprite", name: "young-tree", sheet: "tree" } } } as unknown as ProjectFile;

const scripts = { Walk, Menu, Chest, Door, Neighbour, Pause };

export async function mountRoom(host: HTMLElement): Promise<GameView> {
  // With ?stick=4 or ?stick=8 a touch screen has a stick in place of the cross.
  const stick = Number(new URLSearchParams(location.search).get("stick"));
  const view = await showGame(host, {
    ...((stick === 4 || stick === 8) && { touch: { move: ["left", "right", "up", "down"], stick, buttons: [{ does: "use" }, { does: "cancel" }] } }),
    project, images, sounds, codes: { sheen }, start: "room", scripts, keep: "room", build: { engine: build ?? "local" }, screen: { width: 800, height: 600, background: "#0d1628" },
    label: "A room. Walk with the arrow keys or W, A, S and D. Use things with E, and talk to people with it. Escape opens the menu.",
  });
  // For the browser checks.
  const reports: string[] = [];
  view.world.root.find("things/chest").script(Chest).on("opened", () => reports.push("chest opened"));
  view.world.on("room", (name) => reports.push(`in the ${name}`));
  /** Plays the game so far again, without pictures. */
  const again = async () => {
    const { recording } = view.world, world = await World.replay({ project, scripts }, recording);
    while (world.replaying) world.update(0);
    return { recording, differs: world.differs, room: world.room, player: world.player?.worldPosition, checked: await view.check(recording) };
  };
  // `?mcp#room` lets a program play, through `npm run mcp`. A number is the port of another relay.
  const relay = new URLSearchParams(location.search).get("mcp");
  if (relay !== null) {
    const { connectGame } = await import("@lasse-engine/interface");
    connectGame(view, { name: new URLSearchParams(location.search).get("game") ?? "room", build: build ?? "playground", ...(relay && { relay: `http://127.0.0.1:${Number(relay)}` }) });
  }
  return Object.assign(window, { room: { ...view, reports, again } }).room;
}
