import { keys } from "@lasse-engine/studio/src/tools";
import { element } from "@lasse-engine/studio/src/parts";

/** Shows `code` and **bold** in a text as such, and shortcuts as they are on this computer. */
export function rich(text: string): Node[] {
  return text.split(/(`[^`]*`|\*\*[^*]+\*\*)/).filter(Boolean).map((part) => {
    if (part.startsWith("**")) return element("strong", "", keys(part.slice(2, -2)));
    return part.startsWith("`") ? element("code", "", part.slice(1, -1)) : document.createTextNode(keys(part));
  });
}
