// Changes one value in the text of a JSON file, and leaves every other character as it is, so that a difference in git is only the change.

/** Where the value begins and ends that begins at `at`, and its members when it is an object. */
function read(text, at) {
  const space = () => { while (/\s/.test(text[at] ?? "")) at++; };
  const word = () => {
    const begin = at++;
    while (text[at] !== '"') at += text[at] === "\\" ? 2 : 1;
    return [begin, ++at];
  };
  space();
  const begin = at, members = [];
  if (text[at] === '"') word();
  else if (text[at] === "{" || text[at] === "[") {
    const isObject = text[at] === "{", end = isObject ? "}" : "]";
    at++;
    for (space(); text[at] !== end; space()) {
      const member = { begin: at };
      if (isObject) {
        const [from, to] = word();
        member.name = JSON.parse(text.slice(from, to));
        space();
        at++; // the colon
        space();
      }
      member.value = read(text, at);
      at = member.end = member.value.end;
      members.push(member);
      space();
      if (text[at] === ",") at++;
    }
    at++;
  } else while (at < text.length && !/[\s,\]}]/.test(text[at])) at++;
  return { begin, end: at, members };
}

/** The text with `list` under `key` in the object at `path`, one line for each thing in it where the file has lines. Without anything in the list, the key goes. */
export function putList(text, path, key, list) {
  JSON.parse(text.replace(/^\uFEFF/, "")); // says what is wrong with it, if something is
  let at = read(text, text.startsWith("\uFEFF") ? 1 : 0);
  for (const name of path) {
    const next = at.members.filter((member) => member.name === name).at(-1);
    if (!next || text[next.value.begin] !== "{") throw new Error(`the file has no ${path.map((one) => JSON.stringify(one)).join(" > ")}`);
    at = next.value;
  }
  if (text[at.begin] !== "{") throw new Error("the file isn't an object");
  const { members } = at, known = members.findIndex((member) => member.name === key), old = members[known];
  if (list.length === 0) {
    if (!old) return text;
    // With the comma before it, or for the first one the comma after it.
    if (known > 0) return text.slice(0, members[known - 1].end) + text.slice(old.end);
    return text.slice(0, old.begin) + text.slice(members[1]?.begin ?? old.end);
  }
  const newline = text.includes("\r\n") ? "\r\n" : "\n", first = members[0], lead = first ? text.slice(at.begin + 1, first.begin) : "";
  const onLines = lead.includes("\n"), tight = first !== undefined && !onLines && !/:\s/.test(text.slice(first.begin, at.end));
  const spaced = (value) => JSON.stringify(value, null, 1).replace(/\n\s*/g, " ");
  const before = lead.slice(lead.lastIndexOf("\n") + 1), outer = /\n([ \t]*)[^\n]*$/.exec(text.slice(0, at.begin))?.[1] ?? "", step = before.startsWith(outer) && before.length > outer.length ? before.slice(outer.length) : "  ";
  const value = tight ? JSON.stringify(list)
    : onLines ? `[${newline}${list.map((one) => before + step + spaced(one)).join(`,${newline}`)}${newline}${before}]`
    : `[${list.map(spaced).join(", ")}]`;
  const result = old ? text.slice(0, old.value.begin) + value + text.slice(old.value.end)
    : first ? `${text.slice(0, members.at(-1).end)},${onLines ? newline + before : tight ? "" : " "}${JSON.stringify(key)}:${tight ? "" : " "}${value}${text.slice(members.at(-1).end)}`
    : `${text.slice(0, at.begin)}{ ${JSON.stringify(key)}: ${value} }${text.slice(at.end)}`;
  return result;
}
