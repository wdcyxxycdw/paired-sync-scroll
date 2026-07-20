import {
  PluginSettingTab,
  Setting,
  type App
} from "obsidian";

import type SyncScrollPlugin from "../main";
import type { CalibrationModifier } from "../core/models";

export class SyncScrollSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SyncScrollPlugin) {
    super(app, plugin);
  }

  display(): void {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("Manual calibration modifier")
      .setDesc("Hold this modifier while wheel- or trackpad-scrolling to move only the current pane.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("alt", "Option / alt")
          .addOption("mod", "Cmd / ctrl")
          .addOption("shift", "Shift")
          .addOption("disabled", "Disabled")
          .setValue(this.plugin.settings.calibrationModifier)
          .onChange(async (value) => {
            await this.plugin.updateCalibrationModifier(value as CalibrationModifier);
          });
      });
  }
}
