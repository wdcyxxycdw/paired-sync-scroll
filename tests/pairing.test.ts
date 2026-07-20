import { describe, expect, it } from "vitest";

import { orientInitialPair } from "../src/core/pairing";

describe("initial pair orientation", () => {
  it("keeps left-to-right order when the second line is not earlier", () => {
    expect(orientInitialPair("left.md", 120, "right.md", 135)).toEqual({
      firstPath: "left.md",
      secondPath: "right.md",
      anchor: { aLine: 120, bLine: 135 }
    });
  });

  it("reverses internal endpoints when needed to preserve a monotonic first anchor", () => {
    expect(orientInitialPair("left.md", 135, "right.md", 120)).toEqual({
      firstPath: "right.md",
      secondPath: "left.md",
      anchor: { aLine: 120, bLine: 135 }
    });
  });
});
