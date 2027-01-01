import { expect, it } from "vitest";
import type { Rules } from "./allowed";
import { compile } from "./compile";

/** What the check says, with the line before it. */
const said = (source: string, rules: Rules = {}) => {
  const result = compile(source, false, rules);
  return "error" in result ? `${result.line ?? ""}: ${result.error}` : undefined;
};

it.each([
  ['const a = 1;\nfetch("https://a.b");', "2: `fetch`"], ["document.body;", "1: `document`"], ["new WebSocket(a);", "1: `WebSocket`"], ["window.alert(1);", "1: `window`"],
  ["globalThis.x;", "1: `globalThis`"], ['eval("1");', "1: `eval`"], ['new Function("1");', "1: `Function`"], ['const a = { fetch };', "1: `fetch`"], ["new webkitRTCPeerConnection();", "1: `webkitRTC"],
  ["(() => {}).constructor;", "1: `constructor`"], ['a["constructor"];', "1: `constructor`"], ["a[`__proto__`];", "1: `__proto__`"], ["a?.constructor;", "1: `constructor`"], ["const { constructor: c } = a;", "1: `constructor`"],
  ["{ const fetch = 1; }\nfetch();", "2: `fetch`"], ["`${document}`;", "1: `document`"], ["const a = 1 as number;\n\n\nlocalStorage.clear();", "4: `localStorage`"],
])("stops %s", (source, about) => expect(said(source)).toContain(about));

it("stops what comes from elsewhere", () => {
  expect(said('import x from "lodash";\nx();')).toContain('"lodash"');
  expect(said('export * from "https://a.b/c.js";')).toContain("https://a.b");
  expect(said('const a = await import("./a");')).toContain("import()");
  expect(said("import.meta.url;")).toContain("import.meta");
});

it.each([
  ["// fetch, eval and document\n/* window */ const a = 'eval(window)';"], ['const seats = ["window"]; const a = { window: 1, fetch: 2 }; a.window + a.fetch;'], ["function fetch() { return 1; }\nfetch();"],
  ["class A { n: number; constructor(n: number) { this.n = n; } fetch() {} }\nnew A(1).fetch();"], ["const f = (document: string) => document.length;"], ["for (const event of [1]) console.log(event);"],
  ["type Seat = Document;\nlet a: HTMLElement | undefined;"], ["new Map(); Math.max(1); JSON.stringify([]); new Set(); structuredClone; Number.isNaN(NaN); [undefined, Infinity]; Promise.resolve(); new Date();"],
  ['import { Script } from "@lasse-engine/world";\nimport { a } from "./a";\nimport b from "../b";'], ["scroe + 1;"],
])("leaves this alone: %s", (source) => expect(said(source, { above: [] })).toBeUndefined());

it("can allow more, and knows the programs above", () => {
  expect([said("setTimeout(() => {}, 1);"), said("setTimeout(() => {}, 1);", { names: ["setTimeout"] })]).toEqual([expect.stringContaining("setTimeout"), undefined]);
  // These are also ordinary words. Without the programs above, nobody can say whose they are.
  expect([said("name + 1;"), said("name + 1;", { above: [] }), said("name + 1;", { above: ['const name = "Ada";'] })]).toEqual([undefined, expect.stringContaining("`name`"), undefined]);
  const long = `const a = "${"x".repeat(10_000)}";`;
  expect([said(long), said(long, { longest: 20_000 })]).toEqual([expect.stringContaining("too long"), undefined]);
});
