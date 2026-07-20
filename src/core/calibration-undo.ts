import type { LineAnchor } from "./models";

export class CalibrationUndo {
  private readonly snapshots = new Map<string, LineAnchor[]>();

  save(pairKey: string, anchors: readonly LineAnchor[]): void {
    this.snapshots.set(pairKey, anchors.map(cloneAnchor));
  }

  take(pairKey: string): LineAnchor[] | null {
    const anchors = this.snapshots.get(pairKey);
    if (!anchors) {
      return null;
    }

    this.snapshots.delete(pairKey);
    return anchors.map(cloneAnchor);
  }

  discard(pairKey: string): void {
    this.snapshots.delete(pairKey);
  }

  clear(): void {
    this.snapshots.clear();
  }
}

function cloneAnchor(anchor: LineAnchor): LineAnchor {
  return { aLine: anchor.aLine, bLine: anchor.bLine };
}
