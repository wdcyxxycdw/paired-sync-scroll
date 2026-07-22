import { describe, expect, it } from "vitest";

import { PairStore } from "../src/core/pair-store";

describe("pair store", () => {
  it("loads legacy data as directionless pairs and returns cloned records", () => {
    const store = new PairStore({
      version: 1,
      pairs: [{ files: ["b.md", "a.md"], anchors: [{ aLine: 4, bLine: 2 }] }]
    });

    expect(store.has("a.md", "b.md")).toBe(true);
    expect(store.get("a.md", "b.md")).toEqual({ files: ["b.md", "a.md"] });

    const record = store.get("b.md", "a.md")!;
    record.files[0] = "changed.md";
    expect(store.get("a.md", "b.md")).toEqual({ files: ["b.md", "a.md"] });
  });

  it("adds and removes directionless pairs independently", () => {
    const store = new PairStore();
    store.set("a.md", "b.md");
    store.set("a.md", "c.md");

    expect(store.remove("b.md", "a.md")).toBe(true);
    expect(store.get("a.md", "b.md")).toBeNull();
    expect(store.get("a.md", "c.md")).toEqual({ files: ["a.md", "c.md"] });
    expect(store.remove("a.md", "b.md")).toBe(false);
  });

  it("renames every affected relationship", () => {
    const store = new PairStore({
      version: 2,
      pairs: [
        { files: ["a.md", "b.md"] },
        { files: ["a.md", "c.md"] }
      ]
    });

    store.rename("a.md", "z.md");

    expect(store.get("b.md", "z.md")).toEqual({ files: ["z.md", "b.md"] });
    expect(store.get("c.md", "z.md")).toEqual({ files: ["z.md", "c.md"] });
    expect(store.get("a.md", "b.md")).toBeNull();
  });

  it("preserves the endpoint order chosen when a pair is first created", () => {
    const store = new PairStore();
    store.set("z.md", "a.md");
    store.set("a.md", "z.md");

    expect(store.serialize()).toEqual({
      version: 2,
      pairs: [{ files: ["z.md", "a.md"] }]
    });
  });

  it("retains pairs when files are absent and serializes version 2 data", () => {
    const store = new PairStore();
    store.set("missing.md", "present.md");

    expect(store.serialize()).toEqual({
      version: 2,
      pairs: [{ files: ["missing.md", "present.md"] }]
    });
  });
});
