import {
  EditorView,
  ViewPlugin,
  type ViewUpdate
} from "@codemirror/view";
import {
  editorInfoField,
  editorLivePreviewField,
  type Editor
} from "obsidian";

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

export const syncScrollEditorExtensions = [captureEditorView];

export function getEditorView(editor: Editor): EditorView | null {
  return editorViews.get(editor) ?? null;
}

export function isLivePreviewEditor(editor: Editor): boolean {
  return livePreviewEditors.has(editor);
}
