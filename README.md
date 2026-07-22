# Paired Sync Scroll

[简体中文](README.zh-CN.md)

Synchronize vertical movement between two paired Obsidian Live Preview notes. Ordinary scrolling applies the same actual pixel displacement to both panes, while a configurable modifier temporarily lets you scroll only the pane under the pointer.

## Requirements

- Obsidian desktop 1.8.4 or later on macOS, Windows, or Linux
- Exactly two visible, horizontally adjacent Markdown panes in the central workspace
- Live Preview in both panes

Sidebars do not affect eligibility. Source mode, Reading view, vertical splits, layouts with three or more visible central panes, pop-out windows, mobile, and horizontal synchronization are not supported.

## Installation

### Community Plugins

After the plugin is accepted into the Obsidian Community directory:

1. Open **Settings → Community plugins**.
2. Select **Browse** and search for **Paired Sync Scroll**.
3. Install and enable the plugin.

### Manual installation

1. Download `main.js` and `manifest.json` from the latest [GitHub Release](https://github.com/wdcyxxycdw/paired-sync-scroll/releases).
2. Create `.obsidian/plugins/paired-sync-scroll/` inside your vault.
3. Copy both files into that directory.
4. Reload Obsidian, then enable **Paired Sync Scroll** under **Settings → Community plugins**.

`versions.json` belongs in the source repository and is not an installation file.

## Quick start

1. Open two different Markdown notes in a left/right split.
2. Put both panes in Live Preview.
3. Open the command palette and run **Paired Sync Scroll: Pair current left and right notes**.
4. Scroll either note. The other pane moves by the same vertical pixel displacement from its own current position.

Pairing:

- writes reciprocal `sync_scroll_pairs` properties to both notes;
- stores only the directionless relationship in plugin data;
- leaves both panes at their current positions;
- starts bidirectional vertical synchronization automatically.

A note can be paired with multiple other notes. Swapping a pair between the left and right panes keeps the same relationship. A note cannot be paired with itself.

Example frontmatter:

```yaml
---
sync_scroll_pairs:
  - "[[translation]]"
  - "[[proofread-version]]"
---
```

## Scroll behavior

Ordinary vertical movement is relative rather than position-based. When one pane moves by a number of pixels, the plugin applies the same pixel delta to the other pane from wherever it currently is.

This covers:

- wheel and trackpad scrolling;
- scrollbar dragging;
- keyboard paging;
- editor navigation that changes the vertical position.

The panes do not need to share the same absolute position. If one pane reaches the top or bottom first, it remains clamped there while the other pane can continue moving.

Opening, restoring, or temporarily leaving an eligible layout never realigns either pane. The plugin resumes from the positions currently visible.

## Independent scrolling

Hold **Option/Alt** while wheel- or trackpad-scrolling a pane to move only that pane. Releasing the modifier leaves both panes exactly where they are. The next ordinary scroll propagates only the new movement; it does not copy the offset accumulated during independent scrolling.

The modifier can be changed under **Settings → Paired Sync Scroll** to:

- Option / Alt
- Cmd / Ctrl
- Shift
- Disabled

Inside an active paired session, the plugin intercepts the selected modifier gesture so `Shift` remains vertical instead of becoming horizontal scrolling and `Cmd/Ctrl` does not trigger zoom. Outside an active session, or when disabled, native behavior is unchanged.

## Commands

- **Pair current left and right notes** — creates the relationship and reciprocal frontmatter links without moving either pane.
- **Unpair current left and right notes** — permanently removes the current relationship and its reciprocal frontmatter links. Other relationships remain unchanged.

There is no pause state or alignment/calibration command. Use the independent-scroll modifier whenever one pane should move temporarily on its own.

## Editing and file lifecycle

- Editing note contents does not require synchronization metadata updates.
- Renaming or moving a paired note inside the vault updates the stored path and reciprocal links.
- Temporarily deleting a paired file retains the relationship. Recreating a Markdown file at the tracked path allows the relationship to resume.
- Use **Unpair current left and right notes** before deleting a relationship permanently.

## Data migration

The current data schema stores only pair paths and the independent-scroll modifier. When upgrading from the anchor-based version, the plugin:

- preserves valid note relationships;
- preserves the configured modifier;
- permanently removes all stored anchors and obsolete calibration fields;
- saves the normalized version 2 data immediately.

Downgrading cannot restore deleted anchor records.

## Data storage and privacy

Paired Sync Scroll works entirely offline. It does not make network requests, collect telemetry, require an account or payment, display advertisements, or access files outside your vault.

The plugin writes:

- reciprocal `sync_scroll_pairs` properties in paired Markdown notes;
- settings and pair paths to `.obsidian/plugins/paired-sync-scroll/data.json`.

Disabling or uninstalling the plugin does not automatically remove frontmatter already written to notes. To cleanly remove a relationship, open the two notes in an eligible layout and run **Unpair current left and right notes** first.

## Troubleshooting

### A command says there is no eligible layout

Confirm that exactly two Markdown panes are visible side by side in the central workspace and that both use Live Preview. Hidden tabs do not count, but a third visible central pane makes the layout ineligible.

### Scrolling does not synchronize

Confirm that the notes are paired and currently displayed in an eligible layout. Temporary layout changes silently suspend synchronization; restoring an eligible layout resumes from both panes' current positions.

### Independent scrolling does not activate

Confirm that the configured modifier is not disabled and hold it while using a wheel or trackpad inside one of the two active paired panes.

### The panes no longer show corresponding content

Independent scrolling intentionally creates an offset that ordinary scrolling preserves. Hold the modifier and adjust either pane again if you want a different visual alignment.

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
