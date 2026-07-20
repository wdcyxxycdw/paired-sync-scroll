export function normalizeWikiLink(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]*)?\]\]$/);
  return (match?.[1] ?? trimmed).trim().replace(/\.md$/i, "");
}

export function coercePairLinkValues(value: unknown): string[] {
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return values.filter(
    (item): item is string => typeof item === "string" && item.trim() !== ""
  );
}

export function extractPairLinks(value: unknown): string[] {
  const values = coercePairLinkValues(value);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of values) {
    const normalized = normalizeWikiLink(item);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function addPairLink(
  value: unknown,
  targetPath: string,
  renderedLink: string
): string[] {
  const links = coercePairLinkValues(value);
  const normalizedTarget = normalizeWikiLink(targetPath);
  if (links.some((link) => normalizeWikiLink(link) === normalizedTarget)) {
    return removeDuplicateLinks(links);
  }
  return [...removeDuplicateLinks(links), renderedLink];
}

export function removePairTargetLinks(
  links: readonly string[],
  targetPath: string,
  resolvesToTarget: (link: string) => boolean
): string[] {
  const normalizedTarget = normalizeWikiLink(targetPath);
  return links.filter((link) => {
    if (resolvesToTarget(link)) {
      return false;
    }
    return normalizeWikiLink(link) !== normalizedTarget;
  });
}

export function rewritePairTargetLinks(
  links: readonly string[],
  oldTargetPath: string,
  newTargetPath: string,
  newRenderedLink: string,
  resolve: (link: string) => string | null
): string[] {
  const oldBasename = oldTargetPath.replace(/\.md$/i, "").split("/").pop() ?? "";
  const retained = links.filter((link) => {
    const resolved = resolve(link);
    if (resolved) {
      return resolved !== oldTargetPath;
    }
    const linkpath = normalizeWikiLink(link);
    const basename = linkpath.split("/").pop() ?? "";
    return basename !== oldBasename;
  });
  return addPairLink(retained, newTargetPath, newRenderedLink);
}

export function removeDuplicateLinks(links: readonly string[]): string[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    const normalized = normalizeWikiLink(link);
    if (seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}
