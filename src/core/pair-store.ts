import { normalizePluginData, normalizePairFiles } from "./models";
import type { LineAnchor, PluginData, StoredPair } from "./models";

export class PairStore {
  private readonly pairs = new Map<string, StoredPair>();

  constructor(data: unknown = { version: 1, pairs: [] }) {
    for (const pair of normalizePluginData(data).pairs) {
      this.set(pair.files[0], pair.files[1], pair.anchors);
    }
  }

  has(first: string, second: string): boolean {
    return this.pairs.has(pairKey(first, second));
  }

  get(first: string, second: string): StoredPair | null {
    const pair = this.pairs.get(pairKey(first, second));
    return pair ? clonePair(pair) : null;
  }

  set(first: string, second: string, anchors: readonly LineAnchor[]): StoredPair {
    const existing = this.findEntry(first, second);
    const files = existing?.pair.files ?? [first, second];
    const record: StoredPair = {
      files: [files[0], files[1]],
      anchors: anchors.map(cloneAnchor)
    };
    if (existing) {
      this.pairs.delete(existing.key);
    }
    this.pairs.set(pairKey(first, second), record);
    return clonePair(record);
  }

  updateAnchors(first: string, second: string, anchors: readonly LineAnchor[]): StoredPair {
    return this.set(first, second, anchors);
  }

  remove(first: string, second: string): boolean {
    return this.pairs.delete(pairKey(first, second));
  }

  rename(oldPath: string, newPath: string): void {
    const affected = [...this.pairs.values()].filter((pair) => pair.files.includes(oldPath));
    for (const pair of affected) {
      this.pairs.delete(pairKey(pair.files[0], pair.files[1]));
      const files: [string, string] = [
        pair.files[0] === oldPath ? newPath : pair.files[0],
        pair.files[1] === oldPath ? newPath : pair.files[1]
      ];
      this.pairs.set(pairKey(files[0], files[1]), {
        files,
        anchors: pair.anchors.map(cloneAnchor)
      });
    }
  }

  list(): StoredPair[] {
    return [...this.pairs.values()]
      .map(clonePair)
      .sort((left, right) => pairKey(...left.files).localeCompare(pairKey(...right.files)));
  }

  serialize(): PluginData {
    return { version: 1, pairs: this.list() };
  }

  private findEntry(first: string, second: string): { key: string; pair: StoredPair } | null {
    const key = pairKey(first, second);
    const pair = this.pairs.get(key);
    return pair ? { key, pair } : null;
  }
}

export function pairKey(first: string, second: string): string {
  return normalizePairFiles(first, second).join("\0");
}

function clonePair(pair: StoredPair): StoredPair {
  return {
    files: [pair.files[0], pair.files[1]],
    anchors: pair.anchors.map(cloneAnchor)
  };
}

function cloneAnchor(anchor: LineAnchor): LineAnchor {
  return { aLine: anchor.aLine, bLine: anchor.bLine };
}
