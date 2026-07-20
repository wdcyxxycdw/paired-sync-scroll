import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  createEmptyData,
  normalizePluginData
} from "../src/core/models";

describe("plugin settings and data", () => {
  it("defaults calibration to the Alt/Option modifier", () => {
    expect(DEFAULT_SETTINGS).toEqual({ calibrationModifier: "alt" });
  });

  it("normalizes malformed persisted data without sharing mutable arrays", () => {
    const data = normalizePluginData({
      version: 1,
      pairs: [{ files: ["b.md", "a.md"], anchors: [{ aLine: 3, bLine: 5 }] }]
    });

    expect(data).toEqual({
      version: 1,
      pairs: [{ files: ["b.md", "a.md"], anchors: [{ aLine: 3, bLine: 5 }] }]
    });

    const emptyA = createEmptyData();
    const emptyB = createEmptyData();
    emptyA.pairs.push({ files: ["a.md", "b.md"], anchors: [] });
    expect(emptyB.pairs).toEqual([]);
  });

  it("drops invalid persisted pairs and clamps anchor lines to positive integers", () => {
    const data = normalizePluginData({
      version: 99,
      pairs: [
        { files: ["same.md", "same.md"], anchors: [] },
        { files: ["a.md", "b.md"], anchors: [{ aLine: 0, bLine: 2.8 }] },
        { files: ["a.md"], anchors: [] }
      ]
    });

    expect(data).toEqual({
      version: 1,
      pairs: [{ files: ["a.md", "b.md"], anchors: [{ aLine: 1, bLine: 2 }] }]
    });
  });
});
