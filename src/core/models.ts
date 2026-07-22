export type IndependentScrollModifier = "alt" | "mod" | "shift" | "disabled";

export interface SyncScrollSettings {
  independentScrollModifier: IndependentScrollModifier;
}

export type PairFiles = [string, string];

export interface StoredPair {
  files: PairFiles;
}

export interface PluginData {
  version: 2;
  pairs: StoredPair[];
}

export interface NormalizedPluginState {
  data: PluginData;
  settings: SyncScrollSettings;
  migrated: boolean;
}

export const DEFAULT_SETTINGS: Readonly<SyncScrollSettings> = {
  independentScrollModifier: "alt"
};

export function createEmptyData(): PluginData {
  return { version: 2, pairs: [] };
}

export function normalizePairFiles(first: string, second: string): PairFiles {
  return first.localeCompare(second) <= 0 ? [first, second] : [second, first];
}

export function normalizePluginState(value: unknown): NormalizedPluginState {
  const record = isRecord(value) ? value : null;
  const currentModifier = record?.independentScrollModifier;
  const legacyModifier = record?.calibrationModifier;

  return {
    data: normalizePluginData(value),
    settings: {
      independentScrollModifier: isIndependentScrollModifier(currentModifier)
        ? currentModifier
        : isIndependentScrollModifier(legacyModifier)
          ? legacyModifier
          : DEFAULT_SETTINGS.independentScrollModifier
    },
    migrated: record !== null && isLegacyState(record)
  };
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

    pairs.push({ files: [first, second] });
  }

  return { version: 2, pairs };
}

export function serializePluginState(
  data: PluginData,
  settings: SyncScrollSettings
): PluginData & SyncScrollSettings {
  return {
    version: 2,
    pairs: data.pairs.map((pair) => ({ files: [pair.files[0], pair.files[1]] })),
    independentScrollModifier: settings.independentScrollModifier
  };
}

export function isIndependentScrollModifier(value: unknown): value is IndependentScrollModifier {
  return value === "alt" || value === "mod" || value === "shift" || value === "disabled";
}

function isLegacyState(value: Record<string, unknown>): boolean {
  if (value.version !== 2 || "calibrationModifier" in value) {
    return true;
  }
  return isUnknownArray(value.pairs)
    && value.pairs.some((pair) => isRecord(pair) && "anchors" in pair);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
