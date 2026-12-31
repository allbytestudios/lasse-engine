// What a project looks like: a title and a list of its files. Needs no page.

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
  /** Whatever the page around it wants to know about the file. The frame keeps it and never looks at it. */
  data?: Readonly<Record<string, unknown>>;
}

export interface ProjectFolder {
  /** With one, the frame remembers whether it is open, also when its title changes. */
  id?: string;
  title: string;
  data?: Readonly<Record<string, unknown>>;
  number?: string;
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
  /** The ids of the files that are open for someone who comes for the first time. The first one is in front. */
  open?: string[];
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
  only(data, ["project", "title", "files", "open", "data"], "project");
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
      if ("files" in entry) {
        only(entry, ["id", "title", "number", "files", "data"], here);
        if (entry.id !== undefined) once(ids, text(entry.id, `${here}, id`), `${here}, id`);
        readAll(entry.files, here);
        continue;
      }
      only(entry, ["id", "title", "path", "link", "number", "note", "kind", "data"], here);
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
    for (const id of data.open) if (!placesIn(project).some(({ file }) => file.id === id && file.path !== undefined)) throw new ProjectError("open", `there is no file with the id ${JSON.stringify(id)}`);
  }
  return project;
}

/** All files, in order. */
export function placesIn({ files }: Pick<Project, "files">): Place[] {
  const walk = (entries: ProjectEntry[], folders: ProjectFolder[]): Place[] =>
    entries.flatMap((entry) => ("files" in entry ? walk(entry.files, [...folders, entry]) : [{ file: entry, folders }]));
  return walk(files, []);
}

/** Where a link in the file `from` leads, such as "../maps.jnote" in "loops/while.jnote". Undefined when that is outside the project. */
export function resolve(from: string, link: string): string | undefined {
  if (link === "" || /^[a-z]+:|^\/|\\/i.test(link)) return undefined;
  const parts = from.split("/").slice(0, -1);
  for (const part of link.split("/")) {
    if (part === "..") {
      if (parts.pop() === undefined) return undefined;
    } else if (part !== "." && part !== "") parts.push(part);
  }
  return parts.join("/");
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
