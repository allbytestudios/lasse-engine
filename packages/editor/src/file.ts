// A project as one file, to keep a copy of or to give to someone.
import { FileError, World, type NodeFile, type ProjectFile } from "@lasse-engine/world";
import { freeName, type Project } from "./project";

const FORMAT = "jacquard-project";
/** Pictures are only accepted as data inside the file, never as an address somewhere else. */
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function writeProject({ files, pictures }: Project): string {
  return JSON.stringify({ format: FORMAT, version: 1, ...files, pictures }, null, 2);
}

/** Reads a project, and says what is wrong if it can't be used. */
export async function readProject(text: string): Promise<Project> {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file isn't JSON, so it isn't a project.");
  }
  if (data?.format !== FORMAT) throw new Error("This isn't a project of Lasse Engine.");
  if (data.version !== 1) throw new Error(`This project has version ${JSON.stringify(data.version)}, and this editor reads version 1.`);
  const { format: _, version: __, pictures = {}, ...files } = data as { pictures?: Record<string, string> } & Record<string, unknown>;
  const project: Project = { files: { animations: {}, scenes: {}, ...files } as ProjectFile, pictures };
  await checkProject(project);
  return project;
}

/** Scripts are code, which the editor doesn't have. Only the ones it knows can stay. */
export function withoutScripts(node: NodeFile, except: readonly string[] = []): NodeFile {
  if (typeof node !== "object" || node === null || Array.isArray(node)) return node; // the engine says what is wrong
  const { scripts, ...rest } = node as NodeFile;
  const kept = Object.entries(scripts ?? {}).filter(([name]) => except.includes(name));
  if (kept.length > 0) rest.scripts = Object.fromEntries(kept);
  // What a state says about scripts goes with them.
  if (Array.isArray(rest.states)) rest.states = rest.states.map((state) => (typeof state === "object" && state !== null ? Object.fromEntries(Object.entries(state).filter(([name]) => name !== "scripts")) : state));
  return Array.isArray(rest.children) ? { ...rest, children: rest.children.map((child) => withoutScripts(child, except)) } : rest;
}

/** The engine reads the sheets, animations and scenes, so its checks are the only ones. Events can use commands that only the game has, so the game checks those. */
async function checkProject({ files, pictures }: Project): Promise<void> {
  if (typeof files.scenes !== "object" || files.scenes === null || Array.isArray(files.scenes)) throw new FileError("scenes", "expected { }");
  const scenes = Object.fromEntries(Object.entries(files.scenes).map(([name, scene]) => [name, withoutScripts(scene)]));
  const start = freeName("empty", scenes);
  const world = await World.open({ project: { ...files, events: {}, scenes: { ...scenes, [start]: {} } }, start });
  for (const name of Object.keys(scenes)) world.add(name).remove();
  for (const [name, picture] of Object.entries(pictures)) {
    if (typeof picture !== "string" || !PICTURE.test(picture)) throw new FileError(`picture ${name}`, "expected a PNG, JPEG or WebP inside the file");
  }
  for (const [name, { image }] of Object.entries(files.sheets)) {
    if (!Object.hasOwn(pictures, image)) throw new FileError(`sheet ${name}`, `its picture "${image}" isn't in the file`);
  }
}
