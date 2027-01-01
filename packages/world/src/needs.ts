import type { NodeFile, ProjectFile } from "./files";

/** The sheets that a scene can show, with everything in it: its pictures, and all animations of whoever is in it. Sheets that only a script shows have to be named in `uses`. */
export function sheetsIn(project: ProjectFile, file: NodeFile, found = new Set<string>(), scenes = new Set<string>()): Set<string> {
  for (const sheet of file.uses ?? []) found.add(sheet);
  for (const { sheet } of file.states ?? []) if (typeof sheet === "string") found.add(sheet);
  if (typeof file.sheet === "string") found.add(file.sheet);
  if (typeof file.animations === "string") for (const { sheet } of Object.values(project.animations?.[file.animations] ?? {})) found.add(sheet);
  if (file.scene !== undefined && !scenes.has(file.scene)) {
    scenes.add(file.scene);
    const inner = project.scenes[file.scene];
    if (inner) sheetsIn(project, inner, found, scenes);
  }
  for (const child of file.children ?? []) sheetsIn(project, child, found, scenes);
  return found;
}
