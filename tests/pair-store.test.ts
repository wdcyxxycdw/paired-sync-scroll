import { describe, expect, it } from "vitest";

import { PairStore } from "../src/core/pair-store";

describe("pair store", () => {
  it("stores directionless pairs and returns cloned records", () => {
    const store = new PairStore({
      version: 1,
      pairs: [{ files: ["b.md", "a.md"], anchors: [{ aLine: 4, bLine: 2 }] }]
    });

    expect(store.has("a.md", "b.md")).toBe(true);
    expect(store.get("a.md", "b.md")).toEqual({
      files: ["b.md", "a.md"],
      anchors: [{ aLine: 4, bLine: 2 }]
    });

    const record = store.get("b.md", "a.md")!;
    record.anchors[0]!.aLine = 99;
    expect(store.get("a.md", "b.md")!.anchors[0]!.aLine).toBe(4);
  });

  it("adds and updates anchors without losing an existing pair", () => {
    const store = new PairStore();
    store.set("a.md", "b.md", [{ aLine: 1, bLine: 3 }]);
    store.updateAnchors("b.md", "a.md", [{ aLine: 10, bLine: 20 }]);

    expect(store.get("a.md", "b.md")!.anchors).toEqual([{ aLine: 10, bLine: 20 }]);
  });

  it("removes a directionless pair together with its anchors", () => {
    const store = new PairStore();
    store.set("a.md", "b.md", [{ aLine: 2, bLine: 5 }]);
    store.set("a.md", "c.md", [{ aLine: 7, bLine: 9 }]);

    expect(store.remove("b.md", "a.md")).toBe(true);
    expect(store.get("a.md", "b.md")).toBeNull();
    expect(store.get("a.md", "c.md")!.anchors).toEqual([{ aLine: 7, bLine: 9 }]);
    expect(store.remove("a.md", "b.md")).toBe(false);
  });

  it("renames all relationships while preserving orientation-correct anchors", () => {
    const store = new PairStore({
      version: 1,
      pairs: [
        { files: ["a.md", "b.md"], anchors: [{ aLine: 2, bLine: 5 }] },
        { files: ["a.md", "c.md"], anchors: [{ aLine: 7, bLine: 9 }] }
      ]
    });

    store.rename("a.md", "z.md");

    expect(store.get("b.md", "z.md")!.anchors).toEqual([{ aLine: 2, bLine: 5 }]);
    expect(store.get("c.md", "z.md")!.anchors).toEqual([{ aLine: 7, bLine: 9 }]);
    expect(store.get("a.md", "b.md")).toBeNull();
  });

  it("preserves the stable endpoint order chosen when a pair is first created", () => {
    const store = new PairStore();
    store.set("z.md", "a.md", [{ aLine: 2, bLine: 5 }]);

    expect(store.serialize()).toEqual({
      version: 1,
      pairs: [{ files: ["z.md", "a.md"], anchors: [{ aLine: 2, bLine: 5 }] }]
    });
    expect(store.get("a.md", "z.md")!.anchors).toEqual([{ aLine: 2, bLine: 5 }]);
  });

  it("retains pairs when files are absent and serializes normalized data", () => {
    const store = new PairStore();
    store.set("missing.md", "present.md", []);

    expect(store.serialize()).toEqual({
      version: 1,
      pairs: [{ files: ["missing.md", "present.md"], anchors: [] }]
    });
  });
});
