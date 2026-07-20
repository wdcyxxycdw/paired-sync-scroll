import { StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from "@codemirror/view";
import {
  editorInfoField,
  editorLivePreviewField,
  type Editor
} from "obsidian";

const setConflictLines = StateEffect.define<number[]>();
const clearConflictLines = StateEffect.define<void>();
const conflictLine = Decoration.line({ class: "sync-scroll-anchor-conflict" });

const conflictField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setConflictLines)) {
        next = Decoration.set(effect.value.map((position) => conflictLine.range(position)));
      }
      if (effect.is(clearConflictLines)) {
        next = Decoration.none;
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field)
});

const editorViews = new WeakMap<Editor, EditorView>();
const livePreviewEditors = new WeakSet<Editor>();

const captureEditorView = ViewPlugin.fromClass(
  class {
    private editor: Editor | null = null;

    constructor(private readonly view: EditorView) {
      this.capture();
    }

    update(_update: ViewUpdate): void {
      this.capture();
    }

    destroy(): void {
      if (this.editor && editorViews.get(this.editor) === this.view) {
        editorViews.delete(this.editor);
        livePreviewEditors.delete(this.editor);
      }
    }

    private capture(): void {
      const info = this.view.state.field(editorInfoField, false);
      const editor = info?.editor;
      if (!editor) {
        return;
      }

      this.editor = editor;
      editorViews.set(editor, this.view);
      if (this.view.state.field(editorLivePreviewField, false) === true) {
        livePreviewEditors.add(editor);
      } else {
        livePreviewEditors.delete(editor);
      }
    }
  }
);

export const syncScrollEditorExtensions = [conflictField, captureEditorView];

export function getEditorView(editor: Editor): EditorView | null {
  return editorViews.get(editor) ?? null;
}

export function isLivePreviewEditor(editor: Editor): boolean {
  return livePreviewEditors.has(editor);
}

export function showConflictEditorLines(
  editor: Editor,
  editorLines: readonly number[],
  durationMs = 3000
): void {
  const view = getEditorView(editor);
  if (!view) {
    return;
  }

  const positions = editorLines.flatMap((editorLine) => {
    const lineNumber = editorLine + 1;
    if (lineNumber < 1 || lineNumber > view.state.doc.lines) {
      return [];
    }
    return [view.state.doc.line(lineNumber).from];
  });
  view.dispatch({ effects: setConflictLines.of(positions) });
  window.setTimeout(() => {
    if (view.dom.isConnected) {
      view.dispatch({ effects: clearConflictLines.of(undefined) });
    }
  }, durationMs);
}
