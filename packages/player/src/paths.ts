// Places of files in a project. Needs no page, and nothing else.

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

/** The other way around: what a file writes to get to another one, such as "../maps.ts" or "./maps.ts". */
export function linkTo(from: string, to: string): string {
  const here = from.split("/").slice(0, -1), there = to.split("/");
  let same = 0;
  while (same < here.length && same < there.length - 1 && here[same] === there[same]) same++;
  const up = here.slice(same).map(() => "..");
  return [...(up.length === 0 ? ["."] : up), ...there.slice(same)].join("/");
}

/** The folder that a file or a folder is in, such as "loops/", or "" for the project itself. */
export const around = (path: string): string => path.slice(0, path.lastIndexOf("/", path.length - 2) + 1);
/** Its name without the folders. */
export const lastOf = (path: string): string => path.slice(around(path).length).replace(/\/$/, "");
