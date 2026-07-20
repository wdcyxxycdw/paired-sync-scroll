import { addPairLink } from "./frontmatter-links";
import type { StoredPair } from "./models";

export interface PairRelationshipAdapter {
  fileExists(path: string): Promise<boolean>;
  readPairLinks(path: string): Promise<string[]>;
  writePairLinks(path: string, links: string[]): Promise<void>;
  makeLink(targetPath: string, sourcePath: string): string;
  resolvesTo(sourcePath: string, link: string, targetPath: string): boolean;
}

export async function reconcilePairLinks(
  adapter: PairRelationshipAdapter,
  pairs: readonly StoredPair[]
): Promise<void> {
  for (const pair of pairs) {
    const [first, second] = pair.files;
    const [firstExists, secondExists] = await Promise.all([
      adapter.fileExists(first),
      adapter.fileExists(second)
    ]);
    if (firstExists) {
      await ensureLink(adapter, first, second);
    }
    if (secondExists) {
      await ensureLink(adapter, second, first);
    }
  }
}

async function ensureLink(
  adapter: PairRelationshipAdapter,
  sourcePath: string,
  targetPath: string
): Promise<void> {
  const current = await adapter.readPairLinks(sourcePath);
  const matching = current.filter((link) => adapter.resolvesTo(sourcePath, link, targetPath));
  if (matching.length > 0) {
    if (matching.length > 1) {
      let kept = false;
      const next = current.filter((link) => {
        if (!adapter.resolvesTo(sourcePath, link, targetPath)) {
          return true;
        }
        if (kept) {
          return false;
        }
        kept = true;
        return true;
      });
      await adapter.writePairLinks(sourcePath, next);
    }
    return;
  }
  const next = addPairLink(
    current,
    targetPath,
    adapter.makeLink(targetPath, sourcePath)
  );
  if (!sameStrings(current, next)) {
    await adapter.writePairLinks(sourcePath, next);
  }
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
