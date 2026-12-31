import type { AssetManifest } from "@lasse-engine/assets";
import { synthesize, type Note } from "@lasse-engine/audio";

export const COLORS = { background: "#14213d", text: "#f4f1de", X: "#ff6b6b", O: "#4ecdc4", win: "#ffd166" };

const svg = (width: number, height: number, body: string) => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
});

const button = (body: string) => svg(56, 56, `<rect width="56" height="56" rx="16" fill="#2a3b63"/>${body}`);
const speaker = `<path d="M14 23h8l10-8v26l-10-8h-8z" fill="${COLORS.text}"/>`;

const RATE = 22050;

const sound = (length: number, notes: Note[], loop = false) => ({
  samples: synthesize(notes, length, RATE, loop),
  sampleRate: RATE,
});

/** A calm 16-bar loop: C, Am, F, G, with a bass note and a rolling chord in each bar. */
function music() {
  const eighth = 0.3;
  const bar = eighth * 8;
  const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
  const melody = [76, 74, 72, 74, 72, 69, 67, 69, 72, 69, 65, 67, 74, 71, 67, 71];
  const notes: Note[] = [];
  for (let i = 0; i < 16; i++) {
    const chord = chords[i % 4]!;
    const start = i * bar;
    notes.push({ pitch: chord[0]! - 12, start, length: bar, volume: 0.3, wave: "triangle" });
    [0, 1, 2, 1, 0, 1, 2, 1].forEach((tone, step) => {
      notes.push({ pitch: chord[tone]!, start: start + step * eighth, length: 0.6, volume: 0.12 });
    });
    // The melody joins for the second half of each eight bars.
    if (i % 8 >= 4) {
      for (let beat = 0; beat < 4; beat++) {
        const pitch = melody[(i % 4) * 4 + beat]!;
        notes.push({ pitch, start: start + beat * 2 * eighth, length: 0.9, volume: 0.16 });
      }
    }
  }
  return sound(16 * bar, notes, true);
}

/** Stock graphics, sound effects and music, all made in code so nothing has to be downloaded. */
export function createStockAssets(): AssetManifest {
  return {
    images: {
      board: svg(400, 400, `<rect width="400" height="400" rx="28" fill="#1f2f55"/>
        <path d="M133.3 24v352M266.7 24v352M24 133.3h352M24 266.7h352" stroke="#5b7bb4" stroke-width="8" stroke-linecap="round"/>`),
      X: svg(100, 100, `<path d="M22 22 78 78M78 22 22 78" stroke="${COLORS.X}" stroke-width="16" stroke-linecap="round"/>`),
      O: svg(100, 100, `<circle cx="50" cy="50" r="30" fill="none" stroke="${COLORS.O}" stroke-width="16"/>`),
      restart: button(`<path d="M39 21a14 14 0 1 0 3 9" fill="none" stroke="${COLORS.text}" stroke-width="4" stroke-linecap="round"/><path d="M42 13v11H31z" fill="${COLORS.text}"/>`),
      soundOn: button(`${speaker}<path d="M37 22a9 9 0 0 1 0 12M41 17a16 16 0 0 1 0 22" fill="none" stroke="${COLORS.text}" stroke-width="3" stroke-linecap="round"/>`),
      soundOff: button(`${speaker}<path d="M37 23l10 10M47 23 37 33" stroke="${COLORS.X}" stroke-width="4" stroke-linecap="round"/>`),
    },
    sounds: {
      place: sound(0.18, [{ pitch: 72, start: 0, length: 0.12 }, { pitch: 79, start: 0.04, length: 0.14 }]),
      invalid: sound(0.3, [
        { pitch: 45, start: 0, length: 0.14, wave: "square" },
        { pitch: 41, start: 0.12, length: 0.18, wave: "square" },
      ]),
      win: sound(1.1, [72, 76, 79, 84].map((pitch, i) => (
        { pitch, start: i * 0.12, length: i === 3 ? 0.7 : 0.3, wave: "triangle" as const }
      ))),
      draw: sound(0.9, [67, 65, 62].map((pitch, i) => (
        { pitch, start: i * 0.2, length: 0.45, wave: "triangle" as const }
      ))),
      music: music(),
    },
  };
}
