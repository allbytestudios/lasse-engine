import type { IconNode } from "lucide";
import type { ProjectFile } from "./project";

/** How much of a file is done. */
export interface Done { passed: number; total: number }

/** What a view of a file can use. */
export interface FileContext {
  file: ProjectFile;
  /** A place in the file to start at, by its name. */
  at?: string | undefined;
  /** Opens another file of the project in a tab. `path` is seen from this file, or from the project when it begins with /. Gives false when there is no such file. */
  openFile(path: string, at?: string): boolean;
  /** Opens it in another split next to this file, or in front of it on a narrow screen. */
  openBeside(path: string, at?: string): boolean;
  hasFile(path: string): boolean;
  /** How much of it is done. It shows in the list of files. */
  onProgress(done: Done): void;
}

export interface FileView {
  /** Shows a place in the file. Gives false when there is none with that name. */
  goTo?(at: string): boolean;
  /** The file has another name or place now. Without this, it is opened again, which ends what runs in it. */
  moved?(file: ProjectFile): void;
  /** Someone clicked its tab, so it gets the keyboard. */
  focus?(): void;
  destroy(): void;
}

/** A sort of file, and how to show it in a tab. The frame knows nothing else about it. */
export interface Kind {
  /** What `kind` in a project calls it. */
  name: string;
  /** The files that it opens without being asked, such as ".jnote". */
  ending: string;
  icon: IconNode;
  /** What a new file begins with. `name` is its name without the ending. Default nothing. */
  fresh?(name: string): string;
  /** Shows the text of a file inside `place`. */
  open(place: HTMLElement, source: string, context: FileContext): Promise<FileView>;
}

export function kindOf({ path = "", kind }: ProjectFile, kinds: readonly Kind[]): Kind | undefined {
  return kinds.find(({ name, ending }) => (kind === undefined ? path.endsWith(ending) : name === kind));
}
