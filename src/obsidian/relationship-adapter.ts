import { TFile, type App } from "obsidian";

import {
  coercePairLinkValues,
  removePairTargetLinks,
  rewritePairTargetLinks
} from "../core/frontmatter-links";
import type { PairRelationshipAdapter } from "../core/relationship-reconciler";

export const PAIR_PROPERTY = "sync_scroll_pairs";

export class ObsidianRelationshipAdapter implements PairRelationshipAdapter {
  constructor(private readonly app: App) {}

  async fileExists(path: string): Promise<boolean> {
    return this.app.vault.getAbstractFileByPath(path) instanceof TFile;
  }

  async readPairLinks(path: string): Promise<string[]> {
    const file = this.getFile(path);
    if (!file) {
      return [];
    }
    return coercePairLinkValues(this.readPairProperty(file));
  }

  async writePairLinks(path: string, links: string[]): Promise<void> {
    const file = this.getFile(path);
    if (!file) {
      return;
    }
    await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
      if (links.length === 0) {
        delete frontmatter[PAIR_PROPERTY];
        return;
      }
      frontmatter[PAIR_PROPERTY] = [...links];
    });
  }

  makeLink(targetPath: string, sourcePath: string): string {
    const target = this.getFile(targetPath);
    if (!target) {
      return `[[${targetPath.replace(/\.md$/i, "")}]]`;
    }
    const linktext = this.app.metadataCache.fileToLinktext(target, sourcePath, true);
    return `[[${linktext}]]`;
  }

  resolvesTo(sourcePath: string, link: string, targetPath: string): boolean {
    const linkpath = link
      .replace(/^\[\[/, "")
      .replace(/\]\]$/, "")
      .split("|")[0]
      ?.split("#")[0]
      ?? "";
    const resolved = this.app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath);
    if (resolved) {
      return resolved.path === targetPath;
    }
    const normalizedLink = linkpath.replace(/\.md$/i, "");
    const normalizedTarget = targetPath.replace(/\.md$/i, "");
    const targetParts = normalizedTarget.split("/");
    return normalizedLink === normalizedTarget
      || normalizedLink === targetParts[targetParts.length - 1];
  }

  async rewriteRenamedTarget(
    sourcePath: string,
    oldTargetPath: string,
    newTargetPath: string
  ): Promise<void> {
    const source = this.getFile(sourcePath);
    if (!source) {
      return;
    }
    const rendered = this.makeLink(newTargetPath, sourcePath);
    await this.app.fileManager.processFrontMatter(source, (frontmatter: Record<string, unknown>) => {
      const links = coercePairLinkValues(frontmatter[PAIR_PROPERTY]);
      frontmatter[PAIR_PROPERTY] = rewritePairTargetLinks(
        links,
        oldTargetPath,
        newTargetPath,
        rendered,
        (link) => {
          const linkpath = link
            .replace(/^\[\[/, "")
            .replace(/\]\]$/, "")
            .split("|")[0]
            ?.split("#")[0]
            ?? "";
          return this.app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath)?.path ?? null;
        }
      );
    });
  }

  async addReciprocalPair(firstPath: string, secondPath: string): Promise<void> {
    const first = this.getFile(firstPath);
    const second = this.getFile(secondPath);
    if (!first || !second) {
      return;
    }

    await this.addLink(first, second);
    await this.addLink(second, first);
  }

  async removeReciprocalPair(firstPath: string, secondPath: string): Promise<boolean> {
    const first = this.getFile(firstPath);
    const second = this.getFile(secondPath);
    if (!first || !second) {
      return false;
    }

    await this.removeLink(first, secondPath);
    await this.removeLink(second, firstPath);
    return true;
  }

  getDeclaredPairPaths(file: TFile): string[] {
    const links = coercePairLinkValues(this.readPairProperty(file));
    return links.flatMap((link) => {
      const target = this.app.metadataCache.getFirstLinkpathDest(
        link.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0] ?? "",
        file.path
      );
      return target ? [target.path] : [];
    });
  }

  private async removeLink(source: TFile, targetPath: string): Promise<void> {
    await this.app.fileManager.processFrontMatter(source, (frontmatter: Record<string, unknown>) => {
      const links = coercePairLinkValues(frontmatter[PAIR_PROPERTY]);
      const next = removePairTargetLinks(
        links,
        targetPath,
        (link) => this.resolvesTo(source.path, link, targetPath)
      );
      if (next.length === 0) {
        delete frontmatter[PAIR_PROPERTY];
        return;
      }
      frontmatter[PAIR_PROPERTY] = next;
    });
  }

  private async addLink(source: TFile, target: TFile): Promise<void> {
    const rendered = this.makeLink(target.path, source.path);
    await this.app.fileManager.processFrontMatter(source, (frontmatter: Record<string, unknown>) => {
      const current = frontmatter[PAIR_PROPERTY];
      const links = Array.isArray(current)
        ? current.filter((value): value is string => typeof value === "string")
        : typeof current === "string"
          ? [current]
          : [];
      const targetResolved = links.some((link) => {
        const resolved = this.app.metadataCache.getFirstLinkpathDest(
          link.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0] ?? "",
          source.path
        );
        return resolved?.path === target.path;
      });
      if (!targetResolved) {
        links.push(rendered);
      }
      frontmatter[PAIR_PROPERTY] = links;
    });
  }

  private readPairProperty(file: TFile): unknown {
    const frontmatter: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!isRecord(frontmatter)) {
      return undefined;
    }
    return frontmatter[PAIR_PROPERTY];
  }

  private getFile(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
