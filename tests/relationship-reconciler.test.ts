import { describe, expect, it } from "vitest";

import { reconcilePairLinks } from "../src/core/relationship-reconciler";

class MemoryRelations {
  readonly links = new Map<string, string[]>();
  readonly writes: Array<[string, string[]]> = [];

  async fileExists(path: string): Promise<boolean> {
    return this.links.has(path);
  }

  async readPairLinks(path: string): Promise<string[]> {
    return [...(this.links.get(path) ?? [])];
  }

  async writePairLinks(path: string, links: string[]): Promise<void> {
    this.links.set(path, [...links]);
    this.writes.push([path, [...links]]);
  }

  makeLink(targetPath: string): string {
    return `[[${targetPath.replace(/\.md$/, "")}]]`;
  }

  resolvesTo(_sourcePath: string, link: string, targetPath: string): boolean {
    const linkPath = link.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0] ?? "";
    const normalizedLink = linkPath.replace(/\.md$/, "");
    const normalizedTarget = targetPath.replace(/\.md$/, "");
    const targetParts = normalizedTarget.split("/");
    return normalizedLink === normalizedTarget || normalizedLink === targetParts[targetParts.length - 1];
  }
}

describe("relationship reconciliation", () => {
  it("restores missing links on both available files", async () => {
    const relations = new MemoryRelations();
    relations.links.set("a.md", []);
    relations.links.set("b.md", ["[[Other]]"]);

    await reconcilePairLinks(relations, [
      { files: ["a.md", "b.md"], anchors: [] }
    ]);

    expect(relations.links.get("a.md")).toEqual(["[[b]]"]);
    expect(relations.links.get("b.md")).toEqual(["[[Other]]", "[[a]]"]);
  });

  it("preserves an existing alias link that resolves to the stored target", async () => {
    const relations = new MemoryRelations();
    relations.links.set("a.md", ["[[b|Translated copy]]"]);
    relations.links.set("folder/b.md", ["[[a]]"]);

    await reconcilePairLinks(relations, [
      { files: ["a.md", "folder/b.md"], anchors: [] }
    ]);

    expect(relations.writes).toEqual([]);
    expect(relations.links.get("a.md")).toEqual(["[[b|Translated copy]]"]);
  });

  it("restores the surviving link while its counterpart is missing", async () => {
    const relations = new MemoryRelations();
    relations.links.set("a.md", []);

    await reconcilePairLinks(relations, [
      { files: ["a.md", "missing.md"], anchors: [] }
    ]);

    expect(relations.links.get("a.md")).toEqual(["[[missing]]"]);
    expect(relations.writes).toEqual([["a.md", ["[[missing]]"]]]);
  });

  it("collapses multiple links that identify the same stored target", async () => {
    const relations = new MemoryRelations();
    relations.links.set("a.md", ["[[missing]]", "[[folder/missing]]", "[[Other]]"]);

    await reconcilePairLinks(relations, [
      { files: ["a.md", "folder/missing.md"], anchors: [] }
    ]);

    expect(relations.links.get("a.md")).toEqual(["[[missing]]", "[[Other]]"]);
  });
});
