# Paired Sync Scroll

[简体中文](README.zh-CN.md)

Synchronize two paired Obsidian Live Preview notes by Markdown body line, with persistent alignment anchors for translations, parallel texts, and proofreading workflows.

Paired Sync Scroll is designed for documents whose lengths differ. Instead of synchronizing by scroll percentage alone, it maps logical Markdown lines and lets you save multiple pair-specific alignment anchors that survive Obsidian restarts.

## Requirements

- Obsidian desktop 1.8.4 or later on macOS, Windows, or Linux
- Exactly two visible, horizontally adjacent Markdown panes in the central workspace
- Live Preview in both panes

Sidebars do not affect eligibility. Source mode, Reading view, vertical splits, layouts with three or more visible central panes, pop-out windows, mobile, and horizontal scroll synchronization are not supported.

## Installation

### Community Plugins

After the plugin is accepted into the Obsidian Community directory:

1. Open **Settings → Community plugins**.
2. Select **Browse** and search for **Paired Sync Scroll**.
3. Install and enable the plugin.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest [GitHub Release](https://github.com/wdcyxxycdw/paired-sync-scroll/releases).
2. Create this directory inside your vault:

   ```text
   .obsidian/plugins/paired-sync-scroll/
   ```

3. Copy the three downloaded files into that directory.
4. Reload Obsidian, then enable **Paired Sync Scroll** under **Settings → Community plugins**.

`versions.json` belongs in the source repository and is not an installation file.

## Quick start

1. Open two different Markdown notes in a left/right split.
2. Put both panes in Live Preview.
3. Scroll each pane until the lines you want to align are at the top.
4. Open the command palette and run **Paired Sync Scroll: Pair current left and right notes**.
5. Scroll either note. The other note follows using the saved line mapping.

Pairing two notes:

- writes a reciprocal `sync_scroll_pairs` property to both notes;
- creates the initial anchor from their current top body lines;
- stores the relationship and anchors in the plugin data file;
- starts bidirectional vertical synchronization automatically.

A note can be paired with multiple other notes. Relationships are directionless, so swapping the notes between the left and right panes preserves their mapping. A note cannot be paired with itself.

Example frontmatter:

```yaml
---
sync_scroll_pairs:
  - "[[translation]]"
  - "[[proofread-version]]"
---
```

## Commands

- **Pair current left and right notes** — creates a relationship and its initial anchor.
- **Unpair current left and right notes** — permanently removes the current relationship, its anchors, and the reciprocal frontmatter links. Other relationships on either note remain unchanged.
- **Pause or resume current sync** — pauses or resumes only the current pair. An explicit pause survives temporary layout changes for the rest of the plugin session.
- **Undo last anchor calibration** — restores the anchor set from before the latest successful calibration for the current pair. Undo history is cleared when Obsidian or the plugin reloads.

## Manual alignment

Hold **Option/Alt** while wheel- or trackpad-scrolling one pane. During the gesture, only that pane moves. When you release the modifier, the plugin records the two top body lines as an anchor and resumes synchronization.

The modifier can be changed under **Settings → Paired Sync Scroll** to:

- Option / Alt
- Cmd / Ctrl
- Shift
- Disabled

Only vertical wheel or trackpad movement creates an anchor. A gesture that does not change the top logical line creates nothing. Scrollbar dragging, keyboard paging, and editor navigation remain normal synchronized operations.

A candidate anchor is rejected if it would create duplicate endpoints, reverse the anchor order, or overlap mapped intervals. The plugin then keeps the previous mapping, realigns the following pane, shows a notice, and briefly highlights the neighboring conflict lines.

## Line mapping

- YAML frontmatter lines do not count.
- The first Markdown body line is logical line 1.
- Blank body lines count.
- Before the first anchor, equal line numbers map to each other.
- Each anchor starts a constant-offset segment and affects only the interval before the next anchor.
- Anchors must remain strictly increasing and one-to-one in both notes.
- Reverse-mapping gaps snap to the nearest exact boundary.
- Targets beyond the end of a note stop at its final body line.

The plugin uses CodeMirror's visible line blocks when available. If rendered content such as an image, embed, or widget prevents an exact reading at the viewport top, it uses the nearest locatable body line. If a target is inside folded content, the required folds in the following pane are expanded and remain expanded.

## Editing and file lifecycle

- Inserting or deleting body lines before an anchor shifts later anchors on that note.
- Deleting or replacing an anchor's own line removes that anchor. The interval falls back to the preceding anchor or equal-line mapping.
- Normal editing never creates anchors.
- Renaming or moving a paired note inside the vault updates stored paths, preserves anchors, and rewrites reciprocal links.
- Deleting a paired file retains the relationship and anchors. Recreating a Markdown file at the tracked path allows synchronization to resume.
- Use **Unpair current left and right notes** before deleting a relationship permanently.

## Data storage and privacy

Paired Sync Scroll works entirely offline. It does not make network requests, collect telemetry, require an account or payment, display advertisements, or access files outside your vault.

The plugin writes:

- reciprocal `sync_scroll_pairs` properties in paired Markdown notes;
- settings, pair paths, and line anchors to `.obsidian/plugins/paired-sync-scroll/data.json`.

Disabling or uninstalling the plugin does not automatically remove frontmatter already written to notes. To cleanly remove a relationship, open the two notes in an eligible layout and run **Unpair current left and right notes** first. To remove the plugin completely, disable it and delete `.obsidian/plugins/paired-sync-scroll/` after unpairing any relationships you no longer want in frontmatter.

## Troubleshooting

### A command says there is no eligible layout

Confirm that exactly two Markdown panes are visible side by side in the central workspace and that both use Live Preview. Hidden tabs do not count, but a third visible central pane makes the layout ineligible.

### Scrolling does not synchronize

Confirm that the notes are paired and that the current sync is not paused. Temporary layout changes silently suspend synchronization; restoring an eligible layout resumes it automatically.

### Manual alignment creates no anchor

The configured modifier must be held during a vertical wheel or trackpad gesture, and the pane's top logical line must actually change before the modifier is released.

### The target line is not exact

Rendered widgets and embedded content can make an exact source line unavailable at the viewport edge. The plugin intentionally falls back to the nearest locatable logical line.

## How this differs from percentage-based synchronization

Paired Sync Scroll is focused on long-lived note pairs whose content lengths differ. Its mapping is based on Markdown body lines, supports multiple persistent anchors per pair, maintains anchors when body lines are edited, and records reciprocal note relationships in frontmatter. This makes it suitable for source/translation and draft/proofread pairs where proportional scroll positions are not enough.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

`npm run build` generates the production `main.js` used in GitHub Releases.

## Support

Report bugs or request features through [GitHub Issues](https://github.com/wdcyxxycdw/paired-sync-scroll/issues). Include your Obsidian version, operating system, pane layout, and reproduction steps.

## License

Paired Sync Scroll is released under the [MIT License](LICENSE).
