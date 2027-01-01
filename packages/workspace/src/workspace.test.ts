import { FileText } from "lucide";
import { describe, expect, it } from "vitest";
import { kindOf, type Kind } from "./kinds";
import { beside, closed, fitted, foldersOf, layoutOf, moved, opened, remembered, resized, type Layout } from "./layout";
import { branchesOf } from "./nodes";
import { arrangedAs, byRealNames, givenIn, placesIn, readProject, resolve, type ProjectEntry } from "./project";

const file = (id: string, more = {}) => ({ id, title: id.toUpperCase(), path: `${id}.txt`, ...more });
const project = (files: unknown[], more = {}) => ({ project: 1, title: "Mine", files, ...more });

it("knows the nodes of a scene again after the next run", () => {
  const nodes = [[0, "room"], [1, "wall"], [2, "Shape"], [2, "Shape"], [1, "fox"], [2, "Shape"]].map(([depth, name], id) => ({ id, depth, name, kind: "Node", visible: true, scripts: [] }) as never);
  expect(branchesOf(nodes).map(({ key, parent, has }) => [key, parent, has])).toEqual([
    ["", undefined, true], ["/wall", "", true], ["/wall/Shape", "/wall", false], ["/wall/Shape#2", "/wall", false], ["/fox", "", true], ["/fox/Shape", "/fox", false],
  ]);
});

describe("a project", () => {
  it("has files in folders, also ones that aren't there yet", () => {
    const read = readProject(project([file("a"), { title: "Folder", number: "2", files: [{ title: "Inner", files: [file("b")] }, { id: "c", title: "Later", note: "Coming soon" }] }], { open: ["b"] }));
    expect(placesIn(read).map(({ file: { id, path }, folders }) => [id, path, folders.map(({ title }) => title)])).toEqual([["a", "a.txt", []], ["b", "b.txt", ["Folder", "Inner"]], ["c", undefined, ["Folder"]]]);
  });

  it("says where a mistake is", () => {
    const wrong = (data: unknown) => () => readProject(data);
    expect(wrong([])).toThrow("project: expected { }");
    expect(wrong({ ...project([]), project: 2 })).toThrow("this can read version 1, not 2");
    expect(wrong(project([{ title: "F", files: [file("a"), file("a", { path: "x" })] }]))).toThrow('files, F, A, id: there is another one with "a"');
    expect(wrong(project([file("a"), file("b", { path: "a.txt" })]))).toThrow('files, B, path: there is another one with "a.txt"');
    expect(wrong(project([file("a", { path: "../a.txt" })]))).toThrow("files, A, path: expected a place in the project");
    expect(wrong(project([file("a", { titel: "x" })]))).toThrow('files, A: "titel" is not something it has');
    expect(wrong(project([{ id: "a" }]))).toThrow("files, 1, title: expected a text");
    expect(wrong(project([file("a"), { id: "b", title: "B" }], { open: ["b"] }))).toThrow('open: there is no file with the id "b"');
  });

  it("says which files are ready-made, where the nearest mark counts", () => {
    const read = (files: unknown[]) => givenIn(readProject(project(files)));
    expect(read([file("a"), file("b", { given: true }), { title: "F", given: true, files: [file("c"), file("d", { given: false }), { title: "G", files: [file("e")] }, { id: "f", title: "Later" }] }])).toEqual(["b.txt", "c.txt", "e.txt"]);
    expect(() => read([file("a", { given: "yes" })])).toThrow('files, A, given: expected true or false, not "yes"');
  });

  it("keeps what the page around it wants to know, and what it opens itself", () => {
    const data = { milestone: true }, files = [{ id: "f", title: "Folder", data, files: [{ id: "game", title: "Game", link: "/games/one", data }] }];
    expect(readProject(project(files, { data })).files).toEqual(files);
    const wrong = (entry: object) => () => readProject(project([file("a"), entry]));
    expect(wrong({ title: "F", id: "a", files: [] })).toThrow('files, F, id: there is another one with "a"');
    expect(wrong(file("b", { link: "/b" }))).toThrow("files, B: it has a path and a link");
    expect(wrong(file("b", { data: "x" }))).toThrow("files, B, data: expected { }");
  });

  it("knows where a link leads", () => {
    expect(resolve("loops/while.jnote", "for.jnote")).toBe("loops/for.jnote");
    expect(resolve("loops/while.jnote", "../maps/one.jnote")).toBe("maps/one.jnote");
    expect(resolve("while.jnote", "./for.jnote")).toBe("for.jnote");
    for (const outside of ["../for.jnote", "https://example.com/", "/for.jnote", "javascript:alert(1)", ""]) expect(resolve("while.jnote", outside)).toBeUndefined();
  });

  it("shows its files where they are now", () => {
    const mine = readProject(project([file("a"), file("b"), { id: "c", title: "Later" }], { names: "files" }));
    const now = arrangedAs(mine, [{ key: "a.txt", path: "x/y.txt" }, { key: "//1", path: "x/new.txt" }]);
    expect(placesIn(now).map(({ file: { id, path } }) => [id, path])).toEqual([["a", "x/y.txt"], ["c", undefined], ["//1", "x/new.txt"]]);
    const names = (entries: readonly ProjectEntry[]): unknown[] => entries.map((entry) => ("files" in entry ? [entry.title, names(entry.files)] : entry.title));
    expect(names(byRealNames(now, ["empty/", "x/", "x/inner/"]).files)).toEqual([["empty", []], ["x", [["inner", []], "new.txt", "y.txt"]], "Later"]);
  });

  it("finds the view for a file by its ending, or by what the project says", () => {
    const kinds = [["text", ".txt"], ["picture", ".png"]].map(([name, ending]) => ({ name, ending, icon: FileText })) as unknown as Kind[];
    expect([file("a"), file("a", { kind: "picture" }), file("a", { path: "a.mp3" }), file("a", { kind: "sound" })].map((one) => kindOf(one, kinds)?.name)).toEqual(["text", "picture", undefined, undefined]);
  });
});

/** Short for a layout: "a *b* | c" is two splits, with b in front of the first one. ">" is before the active one. */
const short = ({ splits, active }: Layout) => splits.map(({ tabs, front }, i) => `${i === active ? ">" : ""}${tabs.map((id) => (id === front ? `*${id}*` : id)).join(" ")}`).join(" | ");
const sizes = ({ splits }: Layout) => splits.map(({ size }) => Math.round(size * 100));
const one = (front = "a") => opened(layoutOf([["a", "b", "c"]]), front), two = () => layoutOf([["a", "b"], ["c"]]), three = () => layoutOf([["a"], ["b"], ["c"]]);

describe("the open files", () => {
  it("open behind the one in front, once", () => {
    expect(short(opened({ splits: [], active: 0 }, "a"))).toBe(">*a*");
    expect(short(opened(one(), "d"))).toBe(">a *d* b c");
    expect(short(opened(one(), "b"))).toBe(">a *b* c");
    expect(short(opened(two(), "c"))).toBe("*a* b | >*c*");
    expect(short(opened(opened(two(), "c"), "d"))).toBe("*a* b | >c *d*");
  });

  it("close, and a neighbour comes to the front", () => {
    expect(short(closed(one("b"), "b"))).toBe(">a *c*");
    expect(short(closed(one("c"), "c"))).toBe(">a *b*");
    expect(short(closed(one("a"), "c"))).toBe(">*a* b");
    expect(closed(layoutOf([["a"]]), "a").splits).toEqual([]);
  });

  it("take their split with them when they were alone in it", () => {
    expect([short(closed(opened(two(), "c"), "c")), sizes(closed(two(), "c"))]).toEqual([">*a* b", [100]]);
    expect([short(closed(opened(three(), "c"), "a")), sizes(closed(three(), "a"))]).toEqual(["*b* | >*c*", [67, 33]]);
    expect(short(closed(opened(three(), "b"), "b"))).toBe(">*a* | *c*");
  });
});

describe("moving a tab", () => {
  it("to another split, in front of a tab or at the end", () => {
    expect(short(moved(two(), "a", { split: 1 }))).toBe("*b* | >c *a*");
    expect(short(moved(two(), "a", { split: 1, before: "c" }))).toBe("*b* | >*a* c");
    expect(short(moved(two(), "c", { split: 0 }))).toBe(">a b *c*");
    expect(short(moved(three(), "a", { split: 2 }))).toBe("*b* | >c *a*");
    expect(short(moved(one(), "c", { split: 0, before: "a" }))).toBe(">*c* a b");
    expect(short(moved(one(), "a", { split: 0 }))).toBe(">b c *a*");
  });

  it("to a new split, which takes half of the room there", () => {
    const right = moved(one(), "a", { at: 1 });
    expect([short(right), sizes(right)]).toEqual(["*b* c | >*a*", [50, 50]]);
    expect(short(moved(one(), "b", { at: 0 }))).toBe(">*b* | *a* c");
    const middle = moved(two(), "a", { at: 1 });
    expect([short(middle), sizes(middle)]).toEqual(["*b* | >*a* | *c*", [25, 25, 50]]);
    expect(short(moved(three(), "a", { at: 3 }))).toBe("*b* | *c* | >*a*");
    expect(short(moved(three(), "c", { at: 0 }))).toBe(">*c* | *a* | *b*");
  });

  it("changes nothing when there is no room, or nowhere to go", () => {
    const full = layoutOf([["a", "d"], ["b"], ["c"]]);
    expect(moved(full, "a", { at: 1 })).toBe(full);
    const same = two();
    for (const target of [{ split: 1 }, { at: 1 }, { at: 2 }, { split: 5 }]) expect(moved(same, "c", target)).toBe(same);
    expect(moved(same, "x", { split: 0 })).toBe(same);
    expect(moved(same, "a", { at: 1 }, 2)).toBe(same);
  });

  it("keeps all of the width, whatever is done", () => {
    let layout = layoutOf([["a", "b", "c", "d"]]), seed = 7;
    const chance = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 2000; i++) {
      const id = "abcd"[chance(4)]!;
      layout = [() => moved(layout, id, { at: chance(layout.splits.length + 1) }), () => moved(layout, id, { split: chance(layout.splits.length) }), () => opened(layout, id),
        () => (layout.splits.length > 1 ? resized(layout, chance(layout.splits.length - 1), chance(100) / 100) : layout)][chance(4)]!();
      expect(layout.splits.flatMap(({ tabs }) => tabs).sort()).toEqual(["a", "b", "c", "d"]);
      expect(layout.splits.reduce((sum, { size }) => sum + size, 0)).toBeCloseTo(1);
      expect(layout.splits.length).toBeLessThanOrEqual(3);
      expect(layout.splits.every(({ tabs, front, size }) => tabs.includes(front) && size > 0)).toBe(true);
      expect(layout.splits[layout.active]).toBeDefined();
    }
  });
});

describe("a file next to another one", () => {
  it("goes to the split beside it, and the other one stays in use", () => {
    expect(short(beside(one(), "d", "a"))).toBe(">*a* b c | *d*");
    expect(short(beside(one(), "c", "a"))).toBe(">*a* b | *c*");
    expect(short(beside(two(), "d", "b"))).toBe(">a *b* | c *d*");
    expect(short(beside(two(), "d", "c"))).toBe("a b *d* | >*c*");
    expect(short(beside(two(), "c", "b"))).toBe(">a *b* | *c*");
  });
});

describe("how it looks", () => {
  it("shares a place where there isn't room for all", () => {
    expect([short(fitted(three(), 2)), sizes(fitted(three(), 2))]).toEqual([">*a* | *b* c", [33, 67]]);
    expect(short(fitted(opened(three(), "c"), 2))).toBe("*a* | >b *c*");
    expect(short(fitted(opened(three(), "b"), 1))).toBe(">a *b* c");
    expect(short(fitted(three(), 3))).toBe(">*a* | *b* | *c*");
  });

  it("is remembered, without what isn't there any more", () => {
    const again = (layout: unknown, known = ["a", "b", "c"]) => short(remembered(JSON.stringify(layout), known));
    expect(again(opened(two(), "c"))).toBe("*a* b | >*c*");
    expect(sizes(remembered(JSON.stringify(resized(two(), 0, 0.3)), ["a", "b", "c"]))).toEqual([30, 70]);
    expect([again(opened(two(), "c"), ["a", "b"]), sizes(remembered(JSON.stringify(two()), ["a", "b"]))]).toEqual([">*a* b", [100]]);
    // From before there were splits.
    expect(again({ tabs: ["a", "b"], front: "b" })).toBe(">a *b*");
    for (const bad of [null, "", "[]", "{", '{ "tabs": 3 }', '{ "splits": [3, null] }', '{ "splits": [{ "tabs": [1] }] }']) expect(remembered(bad, ["a"]).splits).toEqual([]);
  });

  it("knows which folders were open", () => {
    expect([foldersOf('{ "folders": ["a", 1] }'), foldersOf("{}"), foldersOf("x"), foldersOf(null)]).toEqual([["a"], undefined, undefined, undefined]);
  });
});

it("a project can say what is next to each other at first", () => {
  const files = ["a", "b", "c"].map((id) => file(id));
  expect(readProject(project(files, { open: [["a", "b"], ["c"]] })).open).toEqual([["a", "b"], ["c"]]);
  const wrong = (open: unknown) => () => readProject(project(files, { open }));
  expect(wrong(["a", ["b"]])).toThrow("only ids, or only a list");
  expect(wrong([["a"], ["a"]])).toThrow("twice");
  expect(wrong([["a"], ["x"]])).toThrow('no file with the id "x"');
});

it("a project can show its files as they really are", () => {
  const entry = (path: string) => ({ id: path, title: "A title", number: "1", path });
  const list = readProject(project([{ title: "Lessons", files: [entry("lesson10.jnote"), entry("lesson2.jnote")] }, entry("game.json"), entry("enemies/big/bear.scene"), entry("enemies/all.ts"), { id: "later", title: "Later" }], { names: "files" }));
  const names = (entries: ProjectEntry[]): unknown[] => entries.map((one) => ("files" in one ? [one.title, one.id, names(one.files)] : one.title));
  expect(names(byRealNames(list).files)).toEqual([["enemies", "enemies/", [["big", "enemies/big/", ["bear.scene"]], "all.ts"]], "game.json", "lesson2.jnote", "lesson10.jnote", "Later"]);
  expect(() => readProject(project([entry("a.ts")], { names: "paths" }))).toThrow('"titles" or "files"');
});
