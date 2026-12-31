import { cellSize, type Grid } from "@lasse-engine/core";
import type { Pixels } from "./cut";
import type { Project } from "./project";

export const TYPES = ["image/png", "image/jpeg", "image/webp"];
/** Graphics cards can't be relied on for more. */
const LARGEST = 8192;

export interface Picture { readonly image: HTMLCanvasElement; readonly pixels: Pixels }

/** The pictures of a project, ready to draw. The same picture is only opened once. */
export class Pictures {
  private readonly opened = new Map<string, Picture>();

  async open(address: string): Promise<Picture> {
    const known = this.opened.get(address);
    if (known) return known;
    const image = new Image();
    image.src = address;
    try {
      await image.decode();
    } catch {
      throw new Error("The browser can't read this picture.");
    }
    const { naturalWidth: width, naturalHeight: height } = image;
    if (Math.max(width, height) > LARGEST) throw new Error(`This picture is ${width} by ${height} pixels. The most is ${LARGEST} each way.`);
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    const picture = { image: canvas, pixels: context.getImageData(0, 0, width, height) };
    this.opened.set(address, picture);
    return picture;
  }

  /** Opens all pictures of a project, and checks that every sheet can be cut the way it says. */
  async openAll({ files, pictures }: Project): Promise<void> {
    await Promise.all(Object.values(pictures).map((address) => this.open(address)));
    for (const [name, sheet] of Object.entries(files.sheets)) {
      if (!canCut(this.of({ files, pictures }, name), sheet)) throw new Error(`sheet ${name}: its frames would be smaller than one pixel`);
    }
  }

  /** The picture of a sheet. It has to be open already. */
  of({ files, pictures }: Project, sheet: string): Picture {
    return this.opened.get(pictures[files.sheets[sheet]!.image]!)!;
  }
}

export function canCut({ image }: Picture, grid: Grid): boolean {
  const { width, height } = cellSize(image, grid);
  return width >= 1 && height >= 1;
}

export function readAsAddress(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
