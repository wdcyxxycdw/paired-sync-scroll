import { describe, expect, it } from "vitest";

import { calculateBodyLineEdit } from "../src/core/text-diff";

describe("body line edit calculation", () => {
  it("converts a physical-line insertion after frontmatter to body lines", () => {
    const before = "---\ntitle: A\n---\none\ntwo\nthree";
    const after = "---\ntitle: A\n---\none\ninserted\ntwo\nthree";

    expect(calculateBodyLineEdit(before, after)).toEqual({
      fromLine: 2,
      removedLineCount: 0,
      insertedLineCount: 1
    });
  });

  it("reports replacement of an anchor body line even with unchanged line count", () => {
    expect(calculateBodyLineEdit("one\ntwo\nthree", "one\nchanged\nthree")).toEqual({
      fromLine: 2,
      removedLineCount: 1,
      insertedLineCount: 1
    });
  });

  it("ignores edits that only change frontmatter", () => {
    expect(calculateBodyLineEdit(
      "---\na: 1\n---\nbody",
      "---\na: 2\nextra: yes\n---\nbody"
    )).toBeNull();
  });

  it("returns null for unchanged body", () => {
    expect(calculateBodyLineEdit("one\ntwo", "one\ntwo")).toBeNull();
  });
});
