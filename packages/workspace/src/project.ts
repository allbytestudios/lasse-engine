// What a project looks like: a title and a list of its files. Needs no page.
import type { FileHere } from "@lasse-engine/player";
import { lastOf, resolve } from "@lasse-engine/player/src/paths";

export { resolve };

export interface ProjectFile {
  /** Tabs, links and progress are kept under it, so it never changes, whatever happens to the title or the path. */
  id: string;
  title: string;
  /** Where the file is in the project, such as "loops/while.jnote". Without it the file isn't there yet, and is only listed. */
  path?: string;
  /** Something outside the project that the page around it opens, such as an address. The frame doesn't know what it means. Instead of `path`. */
  link?: string;
  /** A number to show before the title, such as "3.2". */
  number?: string;
  /** A few words behind the title, such as "Coming soon". */
  note?: string;
  /** Which view opens it. Without it, the ending of the path decides. */
  kind?: string;
  /** It is ready-made: there to read and to use, and locked against changes by accident. */
  given?: boolean;
  /** Whatever the page around it wants to know about the file. The frame keeps it and never looks at it. */
  data?: Readonly<Record<string, unknown>>;
}

export interface ProjectFolder {
  /** With one, the frame remembers whether it is open, also when its title changes. */
  id?: string;
  title: string;
  data?: Readonly<Record<string, unknown>>;
  number?: string;
  /** All files in it are ready-made. */
  given?: boolean;
  /** In the order in which they are shown. */
  files: ProjectEntry[];
}

export type ProjectEntry = ProjectFile | ProjectFolder;

/** The contents of a `project.json`. */
export interface Project {
  /** The version of this form. */
  project: 1;
  title: string;
  files: ProjectEntry[];
  /** What the list and the tabs show: the titles in this list (the default), or the real names of the files in their real folders. */
  names?: "titles" | "files";
  /** The ids of the files that are open for someone who comes for the first time. The first one is in front. A list for each split puts them next to each other. */
  open?: string[] | string[][];
  data?: Readonly<Record<string, unknown>>;
}

/** A file, with the folders that it is in, from the outside in. */
export interface Place { file: ProjectFile; folders: ProjectFolder[] }

export class ProjectError extends Error {
  constructor(where: string, problem: string) {
    super(`${where}: ${problem}`);
  }
}

type Values = Record<string, unknown>;
const isObject = (value: unknown): value is Values => typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks a project that comes from a file. Every mistake is an error that says where it is. */
export function readProject(data: unknown): Project {
  if (!isObject(data)) throw new ProjectError("project", "expected { }");
  only(data, ["project", "title", "files", "names", "open", "data"], "project");
  if (data.names !== undefined && data.names !== "titles" && data.names !== "files") throw new ProjectError("names", `expected "titles" or "files", not ${JSON.stringify(data.names)}`);
  if (data.project !== 1) throw new ProjectError("project", `this can read version 1, not ${JSON.stringify(data.project)}`);
  text(data.title, "project, title");
  extra(data, "project");
  const ids = new Set<string>(), paths = new Set<string>();
  const once = (known: Set<string>, value: string, where: string) => {
    if (known.has(value)) throw new ProjectError(where, `there is another one with ${JSON.stringify(value)}`);
    known.add(value);
  };
  const readAll = (entries: unknown, where: string): void => {
    if (!Array.isArray(entries)) throw new ProjectError(where, "expected a list [ ]");
    for (const [i, entry] of entries.entries()) {
      if (!isObject(entry)) throw new ProjectError(`${where}, ${i + 1}`, "expected { }");
      const title = text(entry.title, `${where}, ${i + 1}, title`), here = `${where}, ${title}`;
      if (entry.number !== undefined) text(entry.number, `${here}, number`);
      extra(entry, here);
      if (entry.given !== undefined && typeof entry.given !== "boolean") throw new ProjectError(`${here}, given`, `expected true or false, not ${JSON.stringify(entry.given)}`);
      if ("files" in entry) {
        only(entry, ["id", "title", "number", "files", "given", "data"], here);
        if (entry.id !== undefined) once(ids, text(entry.id, `${here}, id`), `${here}, id`);
        readAll(entry.files, here);
        continue;
      }
      only(entry, ["id", "title", "path", "link", "number", "note", "kind", "given", "data"], here);
      once(ids, text(entry.id, `${here}, id`), `${here}, id`);
      for (const name of ["note", "kind", "link"]) if (entry[name] !== undefined) text(entry[name], `${here}, ${name}`);
      if (entry.path === undefined) continue;
      if (entry.link !== undefined) throw new ProjectError(here, "it has a path and a link, and only one of them can be opened");
      const path = text(entry.path, `${here}, path`);
      if (resolve("", path) !== path) throw new ProjectError(`${here}, path`, `expected a place in the project, such as "loops/while.jnote", not ${JSON.stringify(path)}`);
      once(paths, path, `${here}, path`);
    }
  };
  readAll(data.files, "files");
  const project = data as unknown as Project;
  if (data.open !== undefined) {
    if (!Array.isArray(data.open)) throw new ProjectError("open", "expected a list [ ]");
    const splits = data.open.filter(Array.isArray), ids = data.open.flat() as unknown[];
    if (splits.length > 0 && splits.length < data.open.length) throw new ProjectError("open", "expected only ids, or only a list of ids for each split");
    if (splits.length > 3) throw new ProjectError("open", "there is room for 3 splits");
    if (new Set(ids).size < ids.length) throw new ProjectError("open", "the same file is in it twice");
    for (const id of ids) if (!placesIn(project).some(({ file }) => file.id === id && file.path !== undefined)) throw new ProjectError("open", `there is no file with the id ${JSON.stringify(id)}`);
  }
  return project;
}

/** The same files under their real names and in their real folders: folders first, and then by name. What has no path comes last, with its title. `empty` are folders that may have nothing in them. */
export function byRealNames(project: Project, empty: readonly string[] = []): Project {
  const top: ProjectEntry[] = [], folders = new Map<string, ProjectEntry[]>([["", top]]);
  const folderAt = (path: string): ProjectEntry[] => {
    const known = folders.get(path);
    if (known) return known;
    const cut = path.lastIndexOf("/"), files: ProjectEntry[] = [];
    folders.set(path, files);
    // No file has an id like this one, because of its end.
    folderAt(path.slice(0, Math.max(0, cut))).push({ id: `${path}/`, title: path.slice(cut + 1), files });
    return files;
  };
  const all = placesIn(project).map(({ file }) => file);
  for (const { number: _, ...file } of all) {
    if (file.path === undefined) continue;
    const cut = file.path.lastIndexOf("/");
    folderAt(file.path.slice(0, Math.max(0, cut))).push({ ...file, title: file.path.slice(cut + 1) });
  }
  for (const folder of empty) folderAt(folder.slice(0, -1));
  const isFolder = (entry: ProjectEntry) => Number("files" in entry);
  for (const files of folders.values()) files.sort((a, b) => isFolder(b) - isFolder(a) || a.title.localeCompare(b.title, "en", { numeric: true }));
  top.push(...all.filter(({ path }) => path === undefined));
  return { ...project, files: top };
}

/** The project with its files where they are now: moved, made and deleted. `files` is `Files.all`. */
export function arrangedAs(project: Project, files: readonly FileHere[]): Project {
  const now = new Map(files.map(({ key, path }) => [key, path]));
  const walk = (entries: ProjectEntry[]): ProjectEntry[] => entries.flatMap((entry): ProjectEntry[] => {
    if ("files" in entry) return [{ ...entry, files: walk(entry.files) }];
    if (entry.path === undefined) return [entry];
    const path = now.get(entry.path);
    return path === undefined ? [] : [{ ...entry, path }];
  });
  const made = files.filter(({ key }) => key.startsWith("//")).map(({ key, path }) => ({ id: key, title: lastOf(path), path }));
  return { ...project, files: [...walk(project.files), ...made] };
}

/** All files, in order. */
export function placesIn({ files }: Pick<Project, "files">): Place[] {
  const walk = (entries: ProjectEntry[], folders: ProjectFolder[]): Place[] =>
    entries.flatMap((entry) => ("files" in entry ? walk(entry.files, [...folders, entry]) : [{ file: entry, folders }]));
  return walk(files, []);
}

/** The paths of the files that are ready-made, for `Files.start`: marked themselves, or in a folder that is. The nearest mark counts. */
export function givenIn(project: Pick<Project, "files">): string[] {
  return placesIn(project).flatMap(({ file, folders }) => {
    const mark = [file, ...[...folders].reverse()].find(({ given }) => given !== undefined);
    return file.path !== undefined && mark?.given ? [file.path] : [];
  });
}

function extra({ data }: Values, where: string): void {
  if (data !== undefined && !isObject(data)) throw new ProjectError(`${where}, data`, "expected { }");
}

function text(value: unknown, where: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new ProjectError(where, `expected a text, not ${JSON.stringify(value)}`);
  return value;
}

function only(values: Values, known: string[], where: string): void {
  for (const name of Object.keys(values)) if (!known.includes(name)) throw new ProjectError(where, `"${name}" is not something it has. It has ${known.join(", ")}`);
}
