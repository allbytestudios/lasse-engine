import { FileText } from "lucide";
import { describe, expect, it } from "vitest";
import { kindOf, type Kind } from "./kinds";
import { closed, foldersOf, opened, remembered } from "./layout";
import { placesIn, readProject, resolve } from "./project";

const file = (id: string, more = {}) => ({ id, title: id.toUpperCase(), path: `${id}.txt`, ...more });
const project = (files: unknown[], more = {}) => ({ project: 1, title: "Mine", files, ...more });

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

  it("finds the view for a file by its ending, or by what the project says", () => {
    const kinds = [["text", ".txt"], ["picture", ".png"]].map(([name, ending]) => ({ name, ending, icon: FileText })) as unknown as Kind[];
    expect([file("a"), file("a", { kind: "picture" }), file("a", { path: "a.mp3" }), file("a", { kind: "sound" })].map((one) => kindOf(one, kinds)?.name)).toEqual(["text", "picture", undefined, undefined]);
  });
});

describe("the open files", () => {
  it("open behind the one in front, once", () => {
    expect(opened({ tabs: [] }, "a")).toEqual({ tabs: ["a"], front: "a" });
    expect(opened({ tabs: ["a", "b"], front: "a" }, "c")).toEqual({ tabs: ["a", "c", "b"], front: "c" });
    expect(opened({ tabs: ["a", "b"], front: "a" }, "b")).toEqual({ tabs: ["a", "b"], front: "b" });
  });

  it("close, and a neighbour comes to the front", () => {
    const tabs = ["a", "b", "c"];
    expect(closed({ tabs, front: "b" }, "b")).toEqual({ tabs: ["a", "c"], front: "c" });
    expect(closed({ tabs, front: "c" }, "c")).toEqual({ tabs: ["a", "b"], front: "b" });
    expect(closed({ tabs, front: "a" }, "c")).toEqual({ tabs: ["a", "b"], front: "a" });
  });

  it("come back at the next visit, without what is gone or broken", () => {
    const known = ["a", "b"];
    expect(remembered('{"tabs":["b","x","a","b"],"front":"a"}', known)).toEqual({ tabs: ["b", "a"], front: "a" });
    expect(remembered('{"tabs":["b"],"front":"x"}', known)).toEqual({ tabs: ["b"], front: "b" });
    for (const broken of [null, "", "[]", "null", '{"tabs":"a"}', '{"tabs":["x"]}']) expect(remembered(broken, known)).toEqual({ tabs: [] });
  });

  it("know which folders were open", () => {
    expect(foldersOf('{"folders":["a",1]}')).toEqual(["a"]);
    for (const none of [null, "", "{}", '{"folders":"a"}']) expect(foldersOf(none)).toBeUndefined();
  });
});
