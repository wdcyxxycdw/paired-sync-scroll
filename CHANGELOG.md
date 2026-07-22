# Changelog / 更新日志

All notable changes to Paired Sync Scroll are documented here.

Paired Sync Scroll 的重要版本变化记录于此。

## Unreleased

### English

- Replace logical-line and anchor mapping with equal vertical pixel-delta synchronization from each pane's current position.
- Add modifier-held independent scrolling that leaves both panes in place on release; keep Option/Alt, Cmd/Ctrl, Shift, and Disabled choices.
- Remove anchor creation, persistence, validation, edit maintenance, conflict highlighting, calibration undo, and pause/resume state.
- Migrate stored data to version 2, preserving note pairs and the modifier preference while permanently deleting legacy anchors.
- Keep pairing, unpairing, reciprocal `sync_scroll_pairs` links, rename continuity, and automatic eligible-layout recovery.

### 简体中文

- 使用双方当前位置之间的相同垂直像素位移同步，取代逻辑行和锚点映射。
- 增加按住修饰键的单侧独立滚动；松键时双方保持原位，并保留 Option/Alt、Cmd/Ctrl、Shift 和 Disabled 选项。
- 移除锚点创建、持久化、校验、编辑维护、冲突高亮、校正撤销以及暂停/恢复状态。
- 将持久化数据迁移到版本 2，保留笔记配对和修饰键偏好，永久删除旧锚点。
- 保留配对、解除配对、双方 `sync_scroll_pairs` 引用、重命名连续性和合格布局自动恢复。

## 0.1.0 — 2026-07-20

### English

Initial public release.

- Synchronize exactly two horizontally split Live Preview Markdown panes by body logical line.
- Support bidirectional scrolling with the actively scrolled pane as the source.
- Persist directionless, many-to-many note relationships through reciprocal `sync_scroll_pairs` frontmatter links.
- Persist multiple strictly increasing, one-to-one alignment anchors for each note pair.
- Add Option/Alt, Cmd/Ctrl, or Shift wheel/trackpad calibration with session undo.
- Maintain or remove anchors when body lines are edited.
- Preserve relationships across note rename, move, temporary deletion, and recreation.
- Expand folded target ranges and fall back to the nearest locatable line for complex Live Preview rendering.
- Add pause/resume and permanent unpair commands.
- Work entirely offline with no telemetry, accounts, payments, or advertisements.

Requirements and known limits:

- Obsidian desktop 1.8.4 or later.
- Live Preview only.
- One Obsidian window with exactly two visible horizontal Markdown panes in the central workspace.
- No mobile, Reading view, Source mode, multi-window, or horizontal-scroll support.

### 简体中文

首次公开发布。

- 按正文逻辑行同步恰好两个左右分栏的 Live Preview Markdown 窗格。
- 支持双向滚动，当前主动滚动的一侧作为同步来源。
- 通过双方 `sync_scroll_pairs` frontmatter 引用持久化无方向、多对多笔记关系。
- 为每对笔记持久化多个严格递增、一对一的对齐锚点。
- 支持 Option/Alt、Cmd/Ctrl 或 Shift 加滚轮/触控板校正，并可在当前会话撤销。
- 正文行编辑后自动移动或删除受影响的锚点。
- 笔记重命名、移动、临时删除和恢复后保留关系。
- 自动展开目标折叠区域；复杂 Live Preview 渲染无法精确定位时使用最近可定位行。
- 提供暂停/恢复和永久解除当前配对命令。
- 完全离线运行，无遥测、账号、付费或广告。

使用要求与已知限制：

- Obsidian 桌面版 1.8.4 或更高版本。
- 仅支持 Live Preview。
- 单个 Obsidian 窗口，中央工作区恰好显示两个左右 Markdown 窗格。
- 不支持移动端、Reading view、Source mode、多窗口或水平滚动同步。
