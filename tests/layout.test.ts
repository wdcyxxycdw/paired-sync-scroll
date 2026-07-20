import { describe, expect, it } from "vitest";

import { areHorizontallyAdjacent, selectEligiblePanePair } from "../src/core/layout";

interface Pane {
  path: string | null;
  livePreview: boolean;
  visible?: boolean;
  rect: { left: number; right: number; top: number; bottom: number };
}

const left: Pane = {
  path: "a.md",
  livePreview: true,
  rect: { left: 0, right: 500, top: 0, bottom: 800 }
};
const right: Pane = {
  path: "b.md",
  livePreview: true,
  rect: { left: 500, right: 1000, top: 0, bottom: 800 }
};

describe("eligible layout selection", () => {
  it("selects exactly two horizontally adjacent Live Preview markdown panes", () => {
    expect(selectEligiblePanePair([left, right], paneInfo)).toEqual({ first: left, second: right });
  });

  it("orders panes from left to right regardless of iteration order", () => {
    expect(selectEligiblePanePair([right, left], paneInfo)).toEqual({ first: left, second: right });
  });

  it("rejects vertical, extra, non-live-preview, and fileless panes", () => {
    const below = { ...right, rect: { left: 0, right: 500, top: 800, bottom: 1600 } };
    expect(selectEligiblePanePair([left, below], paneInfo)).toBeNull();
    expect(selectEligiblePanePair([left, right, { ...right, path: "c.md" }], paneInfo)).toBeNull();
    expect(selectEligiblePanePair([left, { ...right, livePreview: false }], paneInfo)).toBeNull();
    expect(selectEligiblePanePair([left, { ...right, visible: false }], paneInfo)).toBeNull();
    expect(selectEligiblePanePair([left, { ...right, path: null }], paneInfo)).toBeNull();
  });

  it("ignores hidden tabs but rejects any visible third central pane", () => {
    const hidden = { ...right, path: "hidden.md", visible: false };
    const visiblePanel = {
      path: null,
      livePreview: false,
      visible: true,
      rect: { left: 1000, right: 1300, top: 0, bottom: 800 }
    };

    expect(selectEligiblePanePair([left, right, hidden], paneInfo)).toEqual({ first: left, second: right });
    expect(selectEligiblePanePair([left, right, visiblePanel], paneInfo)).toBeNull();
  });

  it("requires vertical overlap and horizontal separation", () => {
    expect(areHorizontallyAdjacent(left.rect, right.rect)).toBe(true);
    expect(areHorizontallyAdjacent(left.rect, { left: 100, right: 600, top: 0, bottom: 800 })).toBe(false);
  });
});

function paneInfo(pane: Pane) {
  return pane;
}
