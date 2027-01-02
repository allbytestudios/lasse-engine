/** A picture as SVG markup (which must have a width and height) or a URL. */
export type ImageSource = { svg: string } | { url: string };
/** Mono audio samples from -1 to 1, an encoded file such as MP3 or WAV, or where to download one. */
export type SoundSource = { samples: Float32Array; sampleRate: number } | { file: ArrayBuffer } | { url: string };

export interface AssetManifest {
  images: Record<string, ImageSource>;
  sounds: Record<string, SoundSource>;
}

/** Looks up a game's graphics and sounds by name, so replacements can slot in without changing the game. */
export class AssetLibrary {
  private readonly images = new Map<string, HTMLCanvasElement>();
  private readonly loading = new Map<string, Promise<HTMLCanvasElement>>();

  /** Loads nothing yet. Use `load` for all pictures at once, or `fetch` for one at a time. `scale` is explained there. */
  constructor(private readonly manifest: AssetManifest, private readonly scale: number | ((name: string) => number) = 2) {}

  /** `scale` draws the pictures larger than their stated size, to stay sharp on high-density screens. It can differ for each picture. */
  static async load(manifest: AssetManifest, scale: number | ((name: string) => number) = 2): Promise<AssetLibrary> {
    const library = new AssetLibrary(manifest, scale);
    await Promise.all(Object.keys(manifest.images).map((name) => library.fetch(name)));
    return library;
  }

  /** Loads one picture, if it isn't there yet. */
  fetch(name: string): Promise<HTMLCanvasElement> {
    let loading = this.loading.get(name);
    if (!loading) {
      const source = this.manifest.images[name], { scale } = this;
      if (!source) return Promise.reject(new Error(`No image named "${name}"`));
      loading = decodeImage(name, source, typeof scale === "number" ? scale : scale(name));
      this.loading.set(name, loading);
      const mine = loading;
      // One that was let go meanwhile isn't kept, and one that failed can be tried again.
      mine.then((image) => { if (this.loading.get(name) === mine) this.images.set(name, image); },
        () => { if (this.loading.get(name) === mine) this.loading.delete(name); });
    }
    return loading;
  }

  /** Lets go of a picture, so that its memory can be used for something else. */
  release(name: string): void {
    const image = this.images.get(name);
    this.images.delete(name);
    this.loading.delete(name);
    // Browsers can keep the pixels of a canvas for a long time after nobody uses it any more.
    if (image) image.width = image.height = 0;
  }

  image(name: string): HTMLCanvasElement {
    const image = this.images.get(name);
    if (!image) throw new Error(`No image named "${name}"`);
    return image;
  }

  get sounds(): Readonly<Record<string, SoundSource>> {
    return this.manifest.sounds;
  }
}

/** An address that a page can show the picture from. */
export function urlOf(source: ImageSource): string {
  return "svg" in source ? `data:image/svg+xml,${encodeURIComponent(source.svg)}` : source.url;
}

async function decodeImage(name: string, source: ImageSource, scale: number): Promise<HTMLCanvasElement> {
  const image = new Image();
  // Not `decode`: that only ends once the browser draws the page, so a game behind another window would never start.
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Could not load image "${name}"`));
    image.src = urlOf(source);
  });
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth * scale;
  canvas.height = image.naturalHeight * scale;
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
