export type CalibrationModifier = "alt" | "mod" | "shift" | "disabled";

export interface SyncScrollSettings {
  calibrationModifier: CalibrationModifier;
}

export interface LineAnchor {
  aLine: number;
  bLine: number;
}

export type PairFiles = [string, string];

export interface StoredPair {
  files: PairFiles;
  anchors: LineAnchor[];
}

export interface PluginData {
  version: 1;
  pairs: StoredPair[];
}

export interface CalibrationUndoSnapshot {
  pairKey: string;
  anchors: LineAnchor[];
}

export const DEFAULT_SETTINGS: Readonly<SyncScrollSettings> = {
  calibrationModifier: "alt"
};

export function createEmptyData(): PluginData {
  return { version: 1, pairs: [] };
}

export function normalizePairFiles(first: string, second: string): PairFiles {
  return first.localeCompare(second) <= 0 ? [first, second] : [second, first];
}

export function normalizePluginData(value: unknown): PluginData {
  if (!isRecord(value) || !isUnknownArray(value.pairs)) {
    return createEmptyData();
  }

  const pairs: StoredPair[] = [];
  for (const candidate of value.pairs) {
    if (!isRecord(candidate) || !isUnknownArray(candidate.files) || candidate.files.length !== 2) {
      continue;
    }

    const first = candidate.files[0];
    const second = candidate.files[1];
    if (typeof first !== "string" || typeof second !== "string" || !first || !second || first === second) {
      continue;
    }

    const anchors = isUnknownArray(candidate.anchors)
      ? candidate.anchors.flatMap((anchor) => normalizeAnchor(anchor))
      : [];

    pairs.push({ files: [first, second], anchors });
  }

  return { version: 1, pairs };
}

function normalizeAnchor(value: unknown): LineAnchor[] {
  if (!isRecord(value) || typeof value.aLine !== "number" || typeof value.bLine !== "number") {
    return [];
  }

  return [{
    aLine: toPositiveInteger(value.aLine),
    bLine: toPositiveInteger(value.bLine)
  }];
}

function toPositiveInteger(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.floor(value));
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
