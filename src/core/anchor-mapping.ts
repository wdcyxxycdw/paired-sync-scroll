import type { LineAnchor } from "./models";

export type MappingDirection = "a-to-b" | "b-to-a";
export type AnchorSide = "a" | "b";

export interface MappingResult {
  line: number;
  exact: boolean;
}

export interface AnchorCandidateResult {
  accepted: boolean;
  anchors: LineAnchor[];
  removed: LineAnchor[];
  conflicts: LineAnchor[];
  reason?: "invalid-line" | "non-monotonic" | "overlap";
}

export interface BodyLineEdit {
  fromLine: number;
  removedLineCount: number;
  insertedLineCount: number;
}

export function sortAnchors(anchors: readonly LineAnchor[]): LineAnchor[] {
  return anchors
    .map(cloneAnchor)
    .sort((left, right) => left.aLine - right.aLine || left.bLine - right.bLine);
}

export function mapLogicalLine(
  anchors: readonly LineAnchor[],
  direction: MappingDirection,
  sourceLine: number,
  targetBodyLineCount: number
): MappingResult {
  const sourceKey = direction === "a-to-b" ? "aLine" : "bLine";
  const targetKey = direction === "a-to-b" ? "bLine" : "aLine";
  const ordered = sortAnchors(anchors).sort(
    (left, right) => left[sourceKey] - right[sourceKey]
  );
  const source = Math.max(1, Math.floor(sourceLine));
  const targetCount = Math.max(1, Math.floor(targetBodyLineCount));
  const startsInRange = sourceLine >= 1 && targetBodyLineCount >= 1;

  const next = ordered.find((anchor) => anchor[sourceKey] > source);
  const previous = [...ordered]
    .reverse()
    .find((anchor) => anchor[sourceKey] <= source);

  let mapped: number;
  let exact = startsInRange;

  if (!previous) {
    if (next && source >= next[targetKey]) {
      mapped = Math.max(1, next[targetKey] - 1);
      exact = false;
    } else {
      mapped = source;
    }
  } else {
    mapped = previous[targetKey] + source - previous[sourceKey];
    if (next && mapped >= next[targetKey]) {
      mapped = Math.max(previous[targetKey], next[targetKey] - 1);
      exact = false;
    }
  }

  if (mapped < 1 || mapped > targetCount) {
    exact = false;
  }

  return {
    line: Math.max(1, Math.min(targetCount, mapped)),
    exact
  };
}

export function applyAnchorCandidate(
  anchors: readonly LineAnchor[],
  candidate: LineAnchor
): AnchorCandidateResult {
  const original = sortAnchors(anchors);
  const normalizedCandidate = {
    aLine: Math.floor(candidate.aLine),
    bLine: Math.floor(candidate.bLine)
  };
  if (normalizedCandidate.aLine < 1 || normalizedCandidate.bLine < 1) {
    return rejected(original, [normalizedCandidate], "invalid-line");
  }

  const removed = original.filter(
    (anchor) =>
      anchor.aLine === normalizedCandidate.aLine ||
      anchor.bLine === normalizedCandidate.bLine
  );
  const proposed = sortAnchors([
    ...original.filter((anchor) => !removed.includes(anchor)),
    normalizedCandidate
  ]);

  const conflict = findMappingConflict(proposed);
  if (conflict) {
    return rejected(original, conflict.anchors, conflict.reason);
  }

  return {
    accepted: true,
    anchors: proposed,
    removed: removed.map(cloneAnchor),
    conflicts: []
  };
}

export function applyBodyLineEdit(
  anchors: readonly LineAnchor[],
  side: AnchorSide,
  edit: BodyLineEdit
): LineAnchor[] {
  const key = side === "a" ? "aLine" : "bLine";
  const fromLine = Math.max(1, Math.floor(edit.fromLine));
  const removedCount = Math.max(0, Math.floor(edit.removedLineCount));
  const insertedCount = Math.max(0, Math.floor(edit.insertedLineCount));
  const removedEnd = fromLine + removedCount - 1;
  const delta = insertedCount - removedCount;

  return sortAnchors(
    anchors.flatMap((anchor) => {
      const line = anchor[key];
      if (removedCount > 0 && line >= fromLine && line <= removedEnd) {
        return [];
      }

      const shifts = removedCount === 0 ? line >= fromLine : line > removedEnd;
      if (!shifts || delta === 0) {
        return [cloneAnchor(anchor)];
      }

      return [{ ...cloneAnchor(anchor), [key]: Math.max(1, line + delta) }];
    })
  );
}

function findMappingConflict(
  anchors: readonly LineAnchor[]
): { anchors: LineAnchor[]; reason: "non-monotonic" | "overlap" } | null {
  if (anchors.length === 0) {
    return null;
  }

  const first = anchors[0]!;
  if (first.bLine < first.aLine) {
    return { anchors: [cloneAnchor(first)], reason: "overlap" };
  }

  for (let index = 1; index < anchors.length; index += 1) {
    const previous = anchors[index - 1]!;
    const current = anchors[index]!;
    if (current.aLine <= previous.aLine || current.bLine <= previous.bLine) {
      return {
        anchors: [cloneAnchor(previous), cloneAnchor(current)],
        reason: "non-monotonic"
      };
    }

    const previousMappedEnd = previous.bLine + current.aLine - previous.aLine - 1;
    if (previousMappedEnd >= current.bLine) {
      return {
        anchors: [cloneAnchor(previous), cloneAnchor(current)],
        reason: "overlap"
      };
    }
  }

  return null;
}

function rejected(
  anchors: readonly LineAnchor[],
  conflicts: readonly LineAnchor[],
  reason: "invalid-line" | "non-monotonic" | "overlap"
): AnchorCandidateResult {
  return {
    accepted: false,
    anchors: sortAnchors(anchors),
    removed: [],
    conflicts: conflicts.map(cloneAnchor),
    reason
  };
}

function cloneAnchor(anchor: LineAnchor): LineAnchor {
  return { aLine: anchor.aLine, bLine: anchor.bLine };
}
