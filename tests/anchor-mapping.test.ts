import { describe, expect, it } from "vitest";

import {
  applyAnchorCandidate,
  applyBodyLineEdit,
  mapLogicalLine,
  sortAnchors
} from "../src/core/anchor-mapping";
import type { LineAnchor } from "../src/core/models";

const anchors: LineAnchor[] = [
  { aLine: 120, bLine: 135 },
  { aLine: 300, bLine: 345 }
];

describe("segmented anchor mapping", () => {
  it("uses same-number mapping before the first anchor and preceding offset between anchors", () => {
    expect(mapLogicalLine(anchors, "a-to-b", 80, 500)).toEqual({ line: 80, exact: true });
    expect(mapLogicalLine(anchors, "a-to-b", 120, 500)).toEqual({ line: 135, exact: true });
    expect(mapLogicalLine(anchors, "a-to-b", 200, 500)).toEqual({ line: 215, exact: true });
    expect(mapLogicalLine(anchors, "a-to-b", 300, 500)).toEqual({ line: 345, exact: true });
  });

  it("supports reverse lookup when the panes swap sides", () => {
    expect(mapLogicalLine(anchors, "b-to-a", 135, 500)).toEqual({ line: 120, exact: true });
    expect(mapLogicalLine(anchors, "b-to-a", 215, 500)).toEqual({ line: 200, exact: true });
    expect(mapLogicalLine(anchors, "b-to-a", 345, 500)).toEqual({ line: 300, exact: true });
  });

  it("snaps reverse lookup gaps to the closest previous exact boundary", () => {
    expect(mapLogicalLine(anchors, "b-to-a", 120, 500)).toEqual({ line: 119, exact: false });
    expect(mapLogicalLine(anchors, "b-to-a", 134, 500)).toEqual({ line: 119, exact: false });
    expect(mapLogicalLine(anchors, "b-to-a", 314, 500)).toEqual({ line: 299, exact: true });
    expect(mapLogicalLine(anchors, "b-to-a", 330, 500)).toEqual({ line: 299, exact: false });
  });

  it("clamps targets to the target body range", () => {
    expect(mapLogicalLine(anchors, "a-to-b", 480, 420)).toEqual({ line: 420, exact: false });
    expect(mapLogicalLine([], "a-to-b", 0, 0)).toEqual({ line: 1, exact: false });
  });
});

describe("anchor candidate validation", () => {
  it("inserts an intermediate anchor without removing the following anchor", () => {
    const result = applyAnchorCandidate(anchors, { aLine: 200, bLine: 225 });

    expect(result.accepted).toBe(true);
    expect(result.anchors).toEqual([
      { aLine: 120, bLine: 135 },
      { aLine: 200, bLine: 225 },
      { aLine: 300, bLine: 345 }
    ]);
  });

  it("replaces anchors sharing either endpoint when the result stays valid", () => {
    expect(applyAnchorCandidate(anchors, { aLine: 120, bLine: 140 })).toMatchObject({
      accepted: true,
      anchors: [
        { aLine: 120, bLine: 140 },
        { aLine: 300, bLine: 345 }
      ],
      removed: [{ aLine: 120, bLine: 135 }]
    });

    expect(applyAnchorCandidate(anchors, { aLine: 125, bLine: 135 })).toMatchObject({
      accepted: true,
      anchors: [
        { aLine: 125, bLine: 135 },
        { aLine: 300, bLine: 345 }
      ],
      removed: [{ aLine: 120, bLine: 135 }]
    });
  });

  it("rejects a candidate whose preceding offset overlaps the next anchor", () => {
    const result = applyAnchorCandidate(
      [{ aLine: 120, bLine: 135 }],
      { aLine: 200, bLine: 180 }
    );

    expect(result.accepted).toBe(false);
    expect(result.anchors).toEqual([{ aLine: 120, bLine: 135 }]);
    expect(result.conflicts).toEqual([
      { aLine: 120, bLine: 135 },
      { aLine: 200, bLine: 180 }
    ]);
  });

  it("rejects a first anchor whose negative offset would overlap the default segment", () => {
    const result = applyAnchorCandidate([], { aLine: 20, bLine: 10 });

    expect(result.accepted).toBe(false);
    expect(result.anchors).toEqual([]);
  });

  it("sorts anchors deterministically", () => {
    expect(sortAnchors([anchors[1]!, anchors[0]!])).toEqual(anchors);
  });
});

describe("anchor maintenance after body edits", () => {
  it("shifts later anchors after line insertion", () => {
    expect(applyBodyLineEdit(anchors, "a", {
      fromLine: 100,
      removedLineCount: 0,
      insertedLineCount: 3
    })).toEqual([
      { aLine: 123, bLine: 135 },
      { aLine: 303, bLine: 345 }
    ]);
  });

  it("removes anchors touched by deletion and shifts later anchors", () => {
    expect(applyBodyLineEdit(anchors, "b", {
      fromLine: 134,
      removedLineCount: 3,
      insertedLineCount: 0
    })).toEqual([{ aLine: 300, bLine: 342 }]);
  });

  it("removes an anchor line touched by replacement even when line count is unchanged", () => {
    expect(applyBodyLineEdit(anchors, "a", {
      fromLine: 120,
      removedLineCount: 1,
      insertedLineCount: 1
    })).toEqual([{ aLine: 300, bLine: 345 }]);
  });
});
