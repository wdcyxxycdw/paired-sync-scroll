import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  createEmptyData,
  normalizePluginState,
  serializePluginState
} from "../src/core/models";

describe("plugin settings and data", () => {
  it("defaults independent scrolling to the Alt/Option modifier", () => {
    expect(DEFAULT_SETTINGS).toEqual({ independentScrollModifier: "alt" });
  });

  it("creates independent empty data values", () => {
    const emptyA = createEmptyData();
    const emptyB = createEmptyData();
    emptyA.pairs.push({ files: ["a.md", "b.md"] });

    expect(emptyA.version).toBe(2);
    expect(emptyB).toEqual({ version: 2, pairs: [] });
  });

  it("normalizes version 2 data and settings", () => {
    expect(normalizePluginState({
      version: 2,
      pairs: [{ files: ["b.md", "a.md"] }],
      independentScrollModifier: "shift"
    })).toEqual({
      data: { version: 2, pairs: [{ files: ["b.md", "a.md"] }] },
      settings: { independentScrollModifier: "shift" },
      migrated: false
    });
  });

  it("migrates version 1 data while dropping anchors and preserving the modifier", () => {
    const normalized = normalizePluginState({
      version: 1,
      pairs: [{ files: ["b.md", "a.md"], anchors: [{ aLine: 3, bLine: 5 }] }],
      calibrationModifier: "mod",
      obsolete: true
    });

    expect(normalized).toEqual({
      data: { version: 2, pairs: [{ files: ["b.md", "a.md"] }] },
      settings: { independentScrollModifier: "mod" },
      migrated: true
    });
    expect(serializePluginState(normalized.data, normalized.settings)).toEqual({
      version: 2,
      pairs: [{ files: ["b.md", "a.md"] }],
      independentScrollModifier: "mod"
    });
  });

  it("drops invalid pairs and malformed modifiers", () => {
    expect(normalizePluginState({
      version: 99,
      pairs: [
        { files: ["same.md", "same.md"], anchors: [] },
        { files: ["a.md", "b.md"], anchors: [{ aLine: 0, bLine: 2.8 }] },
        { files: ["a.md"], anchors: [] }
      ],
      calibrationModifier: "invalid"
    })).toEqual({
      data: { version: 2, pairs: [{ files: ["a.md", "b.md"] }] },
      settings: { independentScrollModifier: "alt" },
      migrated: true
    });
  });
});
