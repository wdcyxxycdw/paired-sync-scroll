import { MarkdownView, type App } from "obsidian";

import { selectEligiblePanePair } from "../core/layout";
import { ProgrammaticScrollGuard } from "../core/programmatic-scroll";
import type { SyncPaneAdapter } from "../core/sync-session";
import { getEditorView, isLivePreviewEditor } from "./editor-extension";

export class ObsidianPaneAdapter implements SyncPaneAdapter<MarkdownView> {
  private readonly scrollGuard = new ProgrammaticScrollGuard<MarkdownView>();

  constructor(private readonly app: App) {}

  findEligiblePair(): { first: MarkdownView; second: MarkdownView } | null {
    const views = this.app.workspace
      .getLeavesOfType("markdown")
      .filter((leaf) => leaf.getRoot() === this.app.workspace.rootSplit)
      .flatMap((leaf) =>
        leaf.view instanceof MarkdownView && isElementShown(leaf.view.containerEl)
          ? [leaf.view]
          : []
      );
    if (views.length !== 2) {
      return null;
    }

    const root = views[0]?.containerEl.closest<HTMLElement>(".workspace-split.mod-root");
    const visibleCentralLeaves = root
      ? Array.from(root.querySelectorAll(".workspace-leaf"))
          .filter((element): element is HTMLElement => element.instanceOf(HTMLElement))
          .filter((element) => isElementShown(element))
      : [];
    if (visibleCentralLeaves.length !== 2) {
      return null;
    }

    return selectEligiblePanePair(views, (view) => ({
      path: view.file?.path ?? null,
      livePreview: view.getMode() === "source" && isLivePreviewEditor(view.editor),
      visible: isElementShown(view.containerEl),
      rect: view.containerEl.getBoundingClientRect()
    }));
  }

  path(pane: MarkdownView): string {
    return pane.file?.path ?? "";
  }

  scrollTop(pane: MarkdownView): number {
    return this.scroller(pane).scrollTop;
  }

  viewportHeight(pane: MarkdownView): number {
    return this.scroller(pane).clientHeight;
  }

  scrollByPixels(pane: MarkdownView, delta: number): number {
    const scroller = this.scroller(pane);
    const previousTop = scroller.scrollTop;
    scroller.scrollTop = previousTop + delta;
    const actualTop = scroller.scrollTop;
    if (actualTop !== previousTop) {
      this.scrollGuard.mark(pane, actualTop);
    }
    return actualTop;
  }

  clearProgrammaticScroll(pane: MarkdownView): void {
    this.scrollGuard.clear(pane);
  }

  consumeProgrammaticScroll(pane: MarkdownView): boolean {
    return this.scrollGuard.consume(pane, this.scrollTop(pane));
  }

  addScrollListener(pane: MarkdownView, listener: () => void): () => void {
    const scroller = this.scroller(pane);
    scroller.addEventListener("scroll", listener, { passive: true });
    return () => scroller.removeEventListener("scroll", listener);
  }

  addWheelListener(pane: MarkdownView, listener: (event: WheelEvent) => void): () => void {
    const scroller = this.scroller(pane);
    const handler = (event: WheelEvent): void => {
      if (event.deltaY !== 0 || event.deltaX !== 0) {
        listener(event);
      }
    };
    scroller.addEventListener("wheel", handler, { passive: false });
    return () => scroller.removeEventListener("wheel", handler);
  }

  private scroller(pane: MarkdownView): HTMLElement {
    return getEditorView(pane.editor)?.scrollDOM
      ?? pane.containerEl.querySelector<HTMLElement>(".cm-scroller")
      ?? pane.containerEl;
  }
}

function isElementShown(element: HTMLElement): boolean {
  return element.isConnected
    && element.getClientRects().length > 0
    && element.ownerDocument.defaultView?.getComputedStyle(element).visibility !== "hidden";
}
