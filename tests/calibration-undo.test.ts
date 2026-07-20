import { describe, expect, it } from "vitest";

import { CalibrationUndo } from "../src/core/calibration-undo";

const before = [{ aLine: 10, bLine: 15 }];

describe("session calibration undo", () => {
  it("restores one complete snapshot and consumes it", () => {
    const undo = new CalibrationUndo();
    undo.save("a.md\0b.md", before);
    before[0]!.aLine = 99;

    expect(undo.take("a.md\0b.md")).toEqual([{ aLine: 10, bLine: 15 }]);
    expect(undo.take("a.md\0b.md")).toBeNull();
  });

  it("discards the snapshot for one unpaired relationship", () => {
    const undo = new CalibrationUndo();
    undo.save("a\0b", [{ aLine: 1, bLine: 2 }]);
    undo.save("a\0c", [{ aLine: 3, bLine: 4 }]);

    undo.discard("a\0b");

    expect(undo.take("a\0b")).toBeNull();
    expect(undo.take("a\0c")).toEqual([{ aLine: 3, bLine: 4 }]);
  });

  it("keeps the latest snapshot independently per pair and clears on reload", () => {
    const undo = new CalibrationUndo();
    undo.save("a\0b", [{ aLine: 1, bLine: 2 }]);
    undo.save("a\0c", [{ aLine: 3, bLine: 4 }]);
    undo.clear();

    expect(undo.take("a\0b")).toBeNull();
    expect(undo.take("a\0c")).toBeNull();
  });
});
