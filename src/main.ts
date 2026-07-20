import {
  MarkdownView,
  Notice,
  Plugin,
  TFile
} from "obsidian";

import { applyBodyLineEdit } from "./core/anchor-mapping";
import { CalibrationUndo } from "./core/calibration-undo";
import {
  createEmptyData,
  DEFAULT_SETTINGS,
  normalizePluginData,
  type CalibrationModifier,
  type PluginData,
  type SyncScrollSettings
} from "./core/models";
import { PairStore, pairKey } from "./core/pair-store";
import { orientInitialPair } from "./core/pairing";
import { reconcilePairLinks } from "./core/relationship-reconciler";
import { SyncSessionCoordinator } from "./core/sync-session";
import { calculateBodyLineEdit } from "./core/text-diff";
import { syncScrollEditorExtensions } from "./obsidian/editor-extension";
import { ObsidianPaneAdapter } from "./obsidian/pane-adapter";
import { ObsidianRelationshipAdapter } from "./obsidian/relationship-adapter";
import { SyncScrollSettingTab } from "./obsidian/settings-tab";

export default class SyncScrollPlugin extends Plugin {
  settings: SyncScrollSettings = { ...DEFAULT_SETTINGS };

  private data: PluginData = createEmptyData();
  private pairStore = new PairStore();
  private readonly undo = new CalibrationUndo();
  private readonly previousDocuments = new Map<string, string>();
  private paneAdapter!: ObsidianPaneAdapter;
  private relationshipAdapter!: ObsidianRelationshipAdapter;
  private session!: SyncSessionCoordinator<MarkdownView>;
  private reconcileQueued = false;

  async onload(): Promise<void> {
    await this.loadPluginData();
    this.paneAdapter = new ObsidianPaneAdapter(this.app);
    this.relationshipAdapter = new ObsidianRelationshipAdapter(this.app);
    this.session = new SyncSessionCoordinator(
      this.paneAdapter,
      this.pairStore,
      this.undo,
      () => this.settings.calibrationModifier,
      () => this.persistData(),
      (message) => new Notice(message)
    );

    this.registerEditorExtension(syncScrollEditorExtensions);
    this.seedOpenDocuments();
    this.addSettingTab(new SyncScrollSettingTab(this.app, this));
    this.registerCommands();
    this.registerWorkspaceEvents();
    this.registerVaultEvents();
    this.registerDomEvent(window, "keydown", (event) => {
      void this.session.onModifierKeyChange(event);
    });
    this.registerDomEvent(window, "keyup", (event) => {
      void this.session.onModifierKeyChange(event);
    });
    this.app.workspace.onLayoutReady(() => {
      void this.restorePairsDeclaredForOpenFiles().then(async () => {
        await this.reconcileRelationships();
        this.session.refresh();
      });
    });
  }

  onunload(): void {
    this.session?.destroy();
    this.undo.clear();
  }

  async updateCalibrationModifier(modifier: CalibrationModifier): Promise<void> {
    this.settings.calibrationModifier = modifier;
    await this.persistData();
  }

  private registerCommands(): void {
    this.addCommand({
      id: "pair-current-live-preview-notes",
      name: "Pair current left and right notes",
      callback: () => void this.pairCurrentPanes()
    });
    this.addCommand({
      id: "unpair-current-live-preview-notes",
      name: "Unpair current left and right notes",
      callback: () => void this.unpairCurrentPanes()
    });
    this.addCommand({
      id: "toggle-current-sync",
      name: "Pause or resume current sync",
      callback: () => {
        const paused = this.session.togglePause();
        if (paused === null) {
          new Notice("No active live preview sync session.");
          return;
        }
        new Notice(paused ? "Current sync paused." : "Current sync resumed.");
      }
    });
    this.addCommand({
      id: "undo-last-anchor-calibration",
      name: "Undo last anchor calibration",
      callback: () => void this.undoLastCalibration()
    });
  }

  private registerWorkspaceEvents(): void {
    const refresh = () => this.session.refresh();
    this.registerEvent(this.app.workspace.on("layout-change", refresh));
    this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
    this.registerEvent(this.app.workspace.on("file-open", (file) => {
      if (file) {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view?.file?.path === file.path) {
          this.previousDocuments.set(file.path, view.editor.getValue());
        } else {
          void this.app.vault.cachedRead(file).then((text) => {
            this.previousDocuments.set(file.path, text);
          });
        }
        void this.restorePairsDeclaredBy(file);
      }
      refresh();
    }));
    this.registerEvent(this.app.workspace.on("resize", refresh));
    this.registerEvent(this.app.workspace.on("editor-change", (editor, info) => {
      const file = info.file;
      if (file) {
        void this.maintainAnchorsAfterEditorChange(file, editor.getValue());
      }
    }));
  }

  private registerVaultEvents(): void {
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      if (file instanceof TFile) {
        void this.onVaultRename(file, oldPath);
      }
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof TFile) {
        this.queueRelationshipReconciliation();
      }
    }));
    this.registerEvent(this.app.vault.on("create", (file) => {
      if (file instanceof TFile && file.extension === "md") {
        void this.onFileCreated(file);
      }
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file instanceof TFile) {
        this.previousDocuments.delete(file.path);
        this.queueRelationshipReconciliation();
        this.session.refresh();
      }
    }));
    this.registerEvent(this.app.metadataCache.on("changed", (file) => {
      void this.restorePairsDeclaredBy(file);
      this.queueRelationshipReconciliation();
    }));
  }

  private async pairCurrentPanes(): Promise<void> {
    const pair = this.paneAdapter.findEligiblePair();
    if (!pair) {
      new Notice("Open exactly two horizontally split live preview notes to pair them.");
      return;
    }

    const firstPath = this.paneAdapter.path(pair.first);
    const secondPath = this.paneAdapter.path(pair.second);
    if (firstPath === secondPath) {
      new Notice("A note cannot be paired with itself.");
      return;
    }
    if (this.pairStore.has(firstPath, secondPath)) {
      new Notice("The current notes are already paired.");
      return;
    }

    await this.relationshipAdapter.addReciprocalPair(firstPath, secondPath);
    const orientation = orientInitialPair(
      firstPath,
      this.paneAdapter.topLogicalLine(pair.first),
      secondPath,
      this.paneAdapter.topLogicalLine(pair.second)
    );
    this.pairStore.set(
      orientation.firstPath,
      orientation.secondPath,
      [orientation.anchor]
    );
    await this.persistData();
    this.session.refresh();
    new Notice("Current notes paired.");
  }

  private async unpairCurrentPanes(): Promise<void> {
    const pair = this.paneAdapter.findEligiblePair();
    if (!pair) {
      new Notice("Open exactly two horizontally split live preview notes to unpair them.");
      return;
    }

    const firstPath = this.paneAdapter.path(pair.first);
    const secondPath = this.paneAdapter.path(pair.second);
    const record = this.pairStore.get(firstPath, secondPath);
    if (!record) {
      new Notice("The current notes are not paired.");
      return;
    }

    this.pairStore.remove(firstPath, secondPath);
    this.session.forgetPair(firstPath, secondPath);
    await this.persistData();

    try {
      const linksRemoved = await this.relationshipAdapter.removeReciprocalPair(firstPath, secondPath);
      if (!linksRemoved) {
        throw new Error("Both paired notes must exist before they can be unpaired.");
      }
    } catch {
      this.pairStore.set(record.files[0], record.files[1], record.anchors);
      await this.persistData();
      await this.reconcileRelationships();
      this.session.refresh();
      new Notice("The notes could not be unpaired. Their relationship was restored.");
      return;
    }

    this.undo.discard(pairKey(firstPath, secondPath));
    this.session.refresh();
    new Notice("Current notes unpaired.");
  }

  private async undoLastCalibration(): Promise<void> {
    const undone = await this.session.undoLatestCalibration();
    new Notice(
      undone
        ? "Last anchor calibration undone."
        : "No calibration to undo in this session."
    );
  }

  private async restorePairsDeclaredForOpenFiles(): Promise<void> {
    const files = this.rootMarkdownViews()
      .flatMap((view) => view.file ? [view.file] : []);
    for (const file of files) {
      await this.restorePairsDeclaredBy(file);
    }
  }

  private async restorePairsDeclaredBy(file: TFile): Promise<void> {
    let changed = false;
    for (const targetPath of this.relationshipAdapter.getDeclaredPairPaths(file)) {
      if (targetPath === file.path || this.pairStore.has(file.path, targetPath)) {
        continue;
      }
      this.pairStore.set(file.path, targetPath, []);
      changed = true;
    }
    if (changed) {
      await this.persistData();
      await this.reconcileRelationships();
      this.session.refresh();
    }
  }

  private queueRelationshipReconciliation(): void {
    if (this.reconcileQueued) {
      return;
    }
    this.reconcileQueued = true;
    window.setTimeout(() => {
      this.reconcileQueued = false;
      void this.reconcileRelationships();
    }, 100);
  }

  private async reconcileRelationships(): Promise<void> {
    await reconcilePairLinks(this.relationshipAdapter, this.pairStore.list());
  }

  private async onVaultRename(file: TFile, oldPath: string): Promise<void> {
    const affectedPairs = this.pairStore.list().filter((pair) => pair.files.includes(oldPath));
    const oldDocument = this.previousDocuments.get(oldPath);
    this.previousDocuments.delete(oldPath);
    if (oldDocument !== undefined) {
      this.previousDocuments.set(file.path, oldDocument);
    }
    this.pairStore.rename(oldPath, file.path);
    for (const pair of affectedPairs) {
      const sourcePath = pair.files[0] === oldPath ? pair.files[1] : pair.files[0];
      await this.relationshipAdapter.rewriteRenamedTarget(sourcePath, oldPath, file.path);
    }
    await this.persistData();
    await this.reconcileRelationships();
    this.session.refresh();
  }

  private async onFileCreated(file: TFile): Promise<void> {
    this.previousDocuments.set(file.path, await this.app.vault.cachedRead(file));
    await this.restorePairsDeclaredBy(file);
    await this.reconcileRelationships();
    this.session.refresh();
  }

  private seedOpenDocuments(): void {
    for (const view of this.rootMarkdownViews()) {
      if (view.file) {
        this.previousDocuments.set(view.file.path, view.editor.getValue());
      }
    }
  }

  private rootMarkdownViews(): MarkdownView[] {
    return this.app.workspace
      .getLeavesOfType("markdown")
      .filter((leaf) => leaf.getRoot() === this.app.workspace.rootSplit)
      .flatMap((leaf) => leaf.view instanceof MarkdownView ? [leaf.view] : []);
  }

  private async maintainAnchorsAfterEditorChange(file: TFile, nextText: string): Promise<void> {
    const previousText = this.previousDocuments.get(file.path);
    this.previousDocuments.set(file.path, nextText);
    if (previousText === undefined || previousText === nextText) {
      return;
    }

    const edit = calculateBodyLineEdit(previousText, nextText);
    if (!edit) {
      return;
    }

    let changed = false;
    for (const pair of this.pairStore.list()) {
      const side = pair.files[0] === file.path ? "a" : pair.files[1] === file.path ? "b" : null;
      if (!side) {
        continue;
      }
      const anchors = applyBodyLineEdit(pair.anchors, side, edit);
      if (JSON.stringify(anchors) !== JSON.stringify(pair.anchors)) {
        this.pairStore.updateAnchors(pair.files[0], pair.files[1], anchors);
        changed = true;
      }
    }
    if (changed) {
      await this.persistData();
    }
  }

  private async loadPluginData(): Promise<void> {
    const loaded = await this.loadData() as Record<string, unknown> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      calibrationModifier: isCalibrationModifier(loaded?.calibrationModifier)
        ? loaded.calibrationModifier
        : DEFAULT_SETTINGS.calibrationModifier
    };
    this.data = normalizePluginData(loaded);
    this.pairStore = new PairStore(this.data);
  }

  private async persistData(): Promise<void> {
    this.data = this.pairStore.serialize();
    await this.saveData({ ...this.data, ...this.settings });
  }
}

function isCalibrationModifier(value: unknown): value is CalibrationModifier {
  return value === "alt" || value === "mod" || value === "shift" || value === "disabled";
}
