import { EditorView } from "@codemirror/view";
import { foldedRanges, unfoldEffect } from "@codemirror/language";
import { MarkdownView, type App } from "obsidian";

import {
  editorLineToLogicalLine,
  getBodyLineCount,
  logicalLineToEditorLine
} from "../core/body-lines";
import { selectEligiblePanePair } from "../core/layout";
import { ProgrammaticScrollGuard } from "../core/programmatic-scroll";
import { calculateTopAlignmentPixels } from "../core/scroll-position";
import type { SyncPaneAdapter } from "../core/sync-session";
import {
  getEditorView,
  isLivePreviewEditor,
  showConflictEditorLines
} from "./editor-extension";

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

  isFocused(pane: MarkdownView): boolean {
    return pane.editor.hasFocus() || this.app.workspace.activeEditor === pane;
  }

  topLogicalLine(pane: MarkdownView): number {
    const text = pane.editor.getValue();
    const physicalLine = this.topPhysicalLine(pane);
    return editorLineToLogicalLine(text, physicalLine) ?? 1;
  }

  bodyLineCount(pane: MarkdownView): number {
    return Math.max(1, getBodyLineCount(pane.editor.getValue()));
  }

  scrollLogicalLineToTop(pane: MarkdownView, logicalLine: number): void {
    const editorLine = logicalLineToEditorLine(pane.editor.getValue(), logicalLine);
    if (editorLine === null) {
      return;
    }

    const editorView = getEditorView(pane.editor);
    if (editorView) {
      this.expandFoldAt(editorView, editorLine);
      const line = editorView.state.doc.line(editorLine + 1);
      this.scrollGuard.mark(pane);
      editorView.dispatch({
        effects: EditorView.scrollIntoView(line.from, { y: "start" })
      });
      const ownerWindow = editorView.dom.ownerDocument.defaultView ?? window;
      ownerWindow.requestAnimationFrame(() => {
        if (!editorView.dom.isConnected) {
          return;
        }
        editorView.requestMeasure({
          read: (view) => {
            const viewportTop = view.scrollDOM.getBoundingClientRect().top;
            const currentHeight = (viewportTop - view.documentTop) / view.scaleY;
            return calculateTopAlignmentPixels(
              currentHeight,
              view.lineBlockAt(line.from).top,
              view.scaleY
            );
          },
          write: (delta, view) => {
            if (delta !== 0) {
              this.scrollGuard.mark(pane);
              view.scrollDOM.scrollTop += delta;
            }
          }
        });
      });
      return;
    }

    this.scrollGuard.mark(pane);
    pane.editor.scrollIntoView({
      from: { line: editorLine, ch: 0 },
      to: { line: editorLine, ch: 0 }
    });
  }

  clearProgrammaticScroll(pane: MarkdownView): void {
    this.scrollGuard.clear(pane);
  }

  consumeProgrammaticScroll(pane: MarkdownView): boolean {
    return this.scrollGuard.consume(pane);
  }

  addScrollListener(pane: MarkdownView, listener: () => void): () => void {
    const scroller = this.scroller(pane);
    scroller.addEventListener("scroll", listener, { passive: true });
    return () => scroller.removeEventListener("scroll", listener);
  }

  addWheelListener(pane: MarkdownView, listener: (event: WheelEvent) => void): () => void {
    const scroller = this.scroller(pane);
    const handler = (event: WheelEvent): void => {
      if (event.deltaY !== 0) {
        listener(event);
      }
    };
    scroller.addEventListener("wheel", handler, { passive: true });
    return () => scroller.removeEventListener("wheel", handler);
  }

  flashLogicalLines(pane: MarkdownView, lines: readonly number[]): void {
    const text = pane.editor.getValue();
    const editorLines = lines.flatMap((line) => {
      const editorLine = logicalLineToEditorLine(text, line);
      return editorLine === null ? [] : [editorLine];
    });
    showConflictEditorLines(pane.editor, editorLines);
  }

  private topPhysicalLine(pane: MarkdownView): number {
    const editorView = getEditorView(pane.editor);
    if (editorView) {
      const viewportTop = editorView.scrollDOM.getBoundingClientRect().top;
      const height = Math.max(0, (viewportTop - editorView.documentTop) / editorView.scaleY);
      const block = editorView.lineBlockAtHeight(height);
      return editorView.state.doc.lineAt(block.from).number - 1;
    }

    const scroller = this.scroller(pane);
    const top = scroller.getBoundingClientRect().top;
    for (const line of Array.from(scroller.querySelectorAll<HTMLElement>(".cm-line"))) {
      if (line.getBoundingClientRect().bottom > top) {
        const editorViewLine = line.dataset.line;
        if (editorViewLine !== undefined) {
          const parsed = Number(editorViewLine);
          if (Number.isInteger(parsed) && parsed >= 0) {
            return parsed;
          }
        }
      }
    }

    return pane.editor.getCursor().line;
  }

  private expandFoldAt(view: EditorView, editorLine: number): void {
    const line = view.state.doc.line(editorLine + 1);
    const folds: Array<{ from: number; to: number }> = [];
    foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => {
      if (from <= line.from && to >= line.to) {
        folds.push({ from, to });
      }
    });
    if (folds.length > 0) {
      view.dispatch({ effects: folds.map((fold) => unfoldEffect.of(fold)) });
    }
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
