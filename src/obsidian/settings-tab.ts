import {
  PluginSettingTab,
  Setting,
  type App
} from "obsidian";

import type SyncScrollPlugin from "../main";
import type { IndependentScrollModifier } from "../core/models";

export class SyncScrollSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SyncScrollPlugin) {
    super(app, plugin);
  }

  display(): void {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("Independent scroll modifier")
      .setDesc("Hold this modifier while wheel- or trackpad-scrolling to move only the current pane. Releasing it leaves both panes in place.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("alt", "Option / alt")
          .addOption("mod", "Cmd / ctrl")
          .addOption("shift", "Shift")
          .addOption("disabled", "Disabled")
          .setValue(this.plugin.settings.independentScrollModifier)
          .onChange(async (value) => {
            await this.plugin.updateIndependentScrollModifier(value as IndependentScrollModifier);
          });
      });
  }
}
