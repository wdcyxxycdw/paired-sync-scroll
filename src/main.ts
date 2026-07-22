import {
  MarkdownView,
  Notice,
  Plugin,
  TFile
} from "obsidian";

import {
  createEmptyData,
  DEFAULT_SETTINGS,
  normalizePluginState,
  serializePluginState,
  type IndependentScrollModifier,
  type PluginData,
  type SyncScrollSettings
} from "./core/models";
import { PairStore } from "./core/pair-store";
import { reconcilePairLinks } from "./core/relationship-reconciler";
import { SyncSessionCoordinator } from "./core/sync-session";
import { syncScrollEditorExtensions } from "./obsidian/editor-extension";
import { ObsidianPaneAdapter } from "./obsidian/pane-adapter";
import { ObsidianRelationshipAdapter } from "./obsidian/relationship-adapter";
import { SyncScrollSettingTab } from "./obsidian/settings-tab";

export default class SyncScrollPlugin extends Plugin {
  settings: SyncScrollSettings = { ...DEFAULT_SETTINGS };

  private data: PluginData = createEmptyData();
  private pairStore = new PairStore();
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
      () => this.settings.independentScrollModifier
    );

    this.registerEditorExtension(syncScrollEditorExtensions);
    this.addSettingTab(new SyncScrollSettingTab(this.app, this));
    this.registerCommands();
    this.registerWorkspaceEvents();
    this.registerVaultEvents();
    this.registerDomEvent(window, "keydown", (event) => {
      this.session.onModifierKeyChange(event);
    });
    this.registerDomEvent(window, "keyup", (event) => {
      this.session.onModifierKeyChange(event);
    });
    this.registerDomEvent(window, "blur", () => {
      this.session.resetIndependentScroll();
    });
    this.registerDomEvent(window, "focus", () => {
      this.session.resetIndependentScroll();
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
  }

  async updateIndependentScrollModifier(modifier: IndependentScrollModifier): Promise<void> {
    this.session.resetIndependentScroll();
    this.settings.independentScrollModifier = modifier;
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
  }

  private registerWorkspaceEvents(): void {
    const refresh = () => this.session.refresh();
    this.registerEvent(this.app.workspace.on("layout-change", refresh));
    this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
    this.registerEvent(this.app.workspace.on("file-open", (file) => {
      if (file) {
        void this.restorePairsDeclaredBy(file);
      }
      refresh();
    }));
    this.registerEvent(this.app.workspace.on("resize", refresh));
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
    this.pairStore.set(firstPath, secondPath);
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
      this.pairStore.set(record.files[0], record.files[1]);
      await this.persistData();
      await this.reconcileRelationships();
      this.session.refresh();
      new Notice("The notes could not be unpaired. Their relationship was restored.");
      return;
    }

    this.session.refresh();
    new Notice("Current notes unpaired.");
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
      this.pairStore.set(file.path, targetPath);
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
    await this.restorePairsDeclaredBy(file);
    await this.reconcileRelationships();
    this.session.refresh();
  }

  private rootMarkdownViews(): MarkdownView[] {
    return this.app.workspace
      .getLeavesOfType("markdown")
      .filter((leaf) => leaf.getRoot() === this.app.workspace.rootSplit)
      .flatMap((leaf) => leaf.view instanceof MarkdownView ? [leaf.view] : []);
  }

  private async loadPluginData(): Promise<void> {
    const loaded: unknown = await this.loadData();
    const normalized = normalizePluginState(loaded);
    this.settings = normalized.settings;
    this.data = normalized.data;
    this.pairStore = new PairStore(this.data);
    if (normalized.migrated) {
      await this.persistData();
    }
  }

  private async persistData(): Promise<void> {
    this.data = this.pairStore.serialize();
    await this.saveData(serializePluginState(this.data, this.settings));
  }
}
