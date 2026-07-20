import { describe, expect, it } from "vitest";

import {
  addPairLink,
  coercePairLinkValues,
  extractPairLinks,
  normalizeWikiLink,
  removeDuplicateLinks,
  removePairTargetLinks,
  rewritePairTargetLinks
} from "../src/core/frontmatter-links";

describe("frontmatter pair links", () => {
  it("normalizes wiki links and extracts unique paths", () => {
    expect(normalizeWikiLink("[[folder/Note|Alias]]")).toBe("folder/Note");
    expect(normalizeWikiLink("Other.md")).toBe("Other");
    expect(extractPairLinks([
      "[[B]]",
      "[[B|alias]]",
      "A.md",
      42,
      ""
    ])).toEqual(["B", "A"]);
  });

  it("coerces frontmatter values without changing existing link display text", () => {
    expect(coercePairLinkValues("[[B|Translated copy]]")).toEqual(["[[B|Translated copy]]"]);
    expect(coercePairLinkValues(["[[B|Translated copy]]", 42, ""])).toEqual([
      "[[B|Translated copy]]"
    ]);
  });

  it("removes every link that resolves to one target and preserves other pairs", () => {
    const links = removePairTargetLinks(
      ["[[folder/B|alias]]", "[[B]]", "[[C]]"],
      "folder/B.md",
      (link) => link === "[[folder/B|alias]]" || link === "[[B]]"
    );

    expect(links).toEqual(["[[C]]"]);
  });

  it("removes an unresolved exact path without removing a same-basename pair", () => {
    const links = removePairTargetLinks(
      ["[[folder/B]]", "[[archive/B]]"],
      "folder/B.md",
      () => false
    );

    expect(links).toEqual(["[[archive/B]]"]);
  });

  it("replaces an unresolved stale link after a paired file is renamed", () => {
    const links = rewritePairTargetLinks(
      ["[[translation]]", "[[Other]]"],
      "folder/translation.md",
      "folder/moved/translation-renamed.md",
      "[[moved/translation-renamed]]",
      (link) => link === "[[Other]]" ? "other.md" : null
    );

    expect(links).toEqual(["[[Other]]", "[[moved/translation-renamed]]"]);
  });

  it("preserves a similarly named link when it still resolves to another file", () => {
    const links = rewritePairTargetLinks(
      ["[[translation]]"],
      "folder/translation.md",
      "folder/translation-renamed.md",
      "[[translation-renamed]]",
      () => "archive/translation.md"
    );

    expect(links).toEqual(["[[translation]]", "[[translation-renamed]]"]);
  });

  it("adds a reciprocal-style wiki link without duplicating an existing target", () => {
    expect(addPairLink(["[[B|alias]]"], "B.md", "[[B]]")).toEqual(["[[B|alias]]"]);
    expect(addPairLink(undefined, "folder/B.md", "[[folder/B]]")).toEqual(["[[folder/B]]"]);
  });

  it("removes duplicates while preserving the first display form", () => {
    expect(removeDuplicateLinks(["[[B|first]]", "[[B]]", "[[C]]"])).toEqual([
      "[[B|first]]",
      "[[C]]"
    ]);
  });
});
