import { describe, expect, it } from "vitest";

import { calculateTopAlignmentPixels } from "../src/core/scroll-position";

describe("top line alignment", () => {
  it("rounds forward to the first pixel inside the target block", () => {
    expect(calculateTopAlignmentPixels(1893.3125, 1896, 1)).toBe(3);
    expect(calculateTopAlignmentPixels(100, 100.4, 1)).toBe(1);
  });

  it("does not round backward into the previous line", () => {
    expect(calculateTopAlignmentPixels(100.4, 100, 1)).toBe(0);
    expect(calculateTopAlignmentPixels(102.7, 100, 1)).toBe(-2);
  });

  it("accounts for editor scaling", () => {
    expect(calculateTopAlignmentPixels(10, 11.2, 2)).toBe(3);
  });
});
