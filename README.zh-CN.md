# Paired Sync Scroll

[English](README.md)

按照 Markdown 正文逻辑行同步两篇已配对的 Obsidian Live Preview 笔记，并通过持久化对齐锚点支持翻译、双语对照和校对工作流。

Paired Sync Scroll 面向长度不同的文档。它不只按照滚动百分比同步，而是映射 Markdown 逻辑行，并允许为每对笔记保存多个对齐锚点；关闭或重启 Obsidian 后，这些锚点仍然有效。

## 使用要求

- macOS、Windows 或 Linux 上的 Obsidian 桌面版 1.8.4 或更高版本
- 中央工作区恰好有两个可见、水平相邻的 Markdown 窗格
- 两个窗格都使用 Live Preview

侧边栏不影响布局资格。当前不支持 Source mode、Reading view、上下分栏、中央区域同时显示三个或更多窗格、弹出窗口、移动端以及水平滚动同步。

## 安装

### 社区插件

插件通过 Obsidian 社区目录审核后：

1. 打开 **设置 → 第三方插件**。
2. 选择 **浏览**，搜索 **Paired Sync Scroll**。
3. 安装并启用插件。

### 手动安装

1. 从最新的 [GitHub Release](https://github.com/wdcyxxycdw/paired-sync-scroll/releases) 下载 `main.js`、`manifest.json` 和 `styles.css`。
2. 在仓库中创建以下目录：

   ```text
   .obsidian/plugins/paired-sync-scroll/
   ```

3. 将下载的三个文件复制到该目录。
4. 重新加载 Obsidian，然后在 **设置 → 第三方插件** 中启用 **Paired Sync Scroll**。

`versions.json` 只属于源码仓库，不是安装文件。

## 快速开始

1. 将两篇不同的 Markdown 笔记左右分栏打开。
2. 确保两个窗格都处于 Live Preview。
3. 分别滚动两个窗格，让希望对齐的行位于顶部。
4. 打开命令面板，运行 **Paired Sync Scroll: Pair current left and right notes**。
5. 滚动任意一篇笔记，另一篇会按照保存的行映射跟随。

配对两篇笔记时，插件会：

- 向双方写入互相引用的 `sync_scroll_pairs` 属性；
- 根据双方当前顶部正文行创建首个锚点；
- 在插件数据文件中保存配对关系和锚点；
- 自动开始双向垂直同步。

一篇笔记可以同时与多篇笔记配对。配对关系没有方向，因此交换左右位置后仍使用同一组映射。笔记不能与自身配对。

frontmatter 示例：

```yaml
---
sync_scroll_pairs:
  - "[[translation]]"
  - "[[proofread-version]]"
---
```

## 命令

- **Pair current left and right notes** — 建立配对关系并创建首个锚点。
- **Unpair current left and right notes** — 永久删除当前配对、对应锚点和双方 frontmatter 引用；两篇笔记上的其他配对不受影响。
- **Pause or resume current sync** — 只暂停或恢复当前配对。在本次插件会话内，临时布局变化不会清除明确的暂停状态。
- **Undo last anchor calibration** — 将当前配对的锚点恢复到最近一次成功校正之前。重新加载 Obsidian 或插件后，撤销历史会被清空。

## 手动对齐

按住 **Option/Alt**，使用滚轮或触控板滚动一侧窗格。操作期间只有这一侧移动；松开修饰键时，插件会将双方顶部正文行记录为锚点，然后恢复同步。

可以在 **设置 → Paired Sync Scroll** 中将修饰键改为：

- Option / Alt
- Cmd / Ctrl
- Shift
- Disabled（禁用）

只有垂直滚轮或触控板操作会创建锚点。如果顶部逻辑行没有实际变化，则不会保存锚点。拖动滚动条、键盘翻页和编辑器导航仍然按正常同步操作处理。

如果候选锚点会导致端点重复、锚点倒序或映射区间重叠，插件会拒绝保存，继续使用旧映射，重新对齐跟随侧，显示通知，并短暂高亮相邻冲突行。

## 行映射规则

- YAML frontmatter 不计入正文行。
- Markdown 正文第一行是逻辑行 1。
- 正文空行也计数。
- 在首个锚点之前，相同行号互相映射。
- 每个锚点开启一个固定偏移区间，并且只影响下一个锚点之前的内容。
- 两篇笔记中的锚点都必须严格递增且保持一对一。
- 反向映射中的空档会吸附到最近的精确边界。
- 目标超出笔记末尾时，会停在最后一条正文逻辑行。

插件会优先使用 CodeMirror 的可见行块。如果图片、嵌入内容或组件使视窗顶部无法精确对应源码行，则使用最近可定位的正文逻辑行。如果目标位于折叠内容中，跟随侧会展开所需折叠区域并保持展开。

## 编辑与文件生命周期

- 在锚点之前插入或删除正文行，会移动该笔记中后续锚点。
- 删除或替换锚点所在行会移除该锚点；对应区间回退到前一个锚点或相同行号映射。
- 普通编辑不会自动创建锚点。
- 在仓库内重命名或移动已配对笔记时，插件会更新保存的路径、保留锚点并重写双方引用。
- 删除已配对文件时，关系和锚点会保留；在原跟踪路径重新创建 Markdown 文件后可以恢复同步。
- 如果要永久删除关系，请先运行 **Unpair current left and right notes**。

## 数据存储与隐私

Paired Sync Scroll 完全离线运行，不会发起网络请求、收集遥测数据、要求账号或付费、展示广告，也不会访问仓库以外的文件。

插件会写入：

- 已配对 Markdown 笔记中的双向 `sync_scroll_pairs` 属性；
- `.obsidian/plugins/paired-sync-scroll/data.json` 中的设置、配对路径和行锚点。

禁用或卸载插件不会自动删除已经写入笔记的 frontmatter。若要完整清理某个关系，请先将两篇笔记放入合格布局，然后运行 **Unpair current left and right notes**。要彻底移除插件，可先解除不再需要的配对，禁用插件，再删除 `.obsidian/plugins/paired-sync-scroll/`。

## 故障排查

### 命令提示当前布局不合格

确认中央工作区恰好显示两个左右相邻的 Markdown 窗格，并且双方都使用 Live Preview。隐藏标签页不计入数量，但第三个可见的中央窗格会使布局不合格。

### 滚动时没有同步

确认两篇笔记已经配对，并且当前同步没有暂停。临时布局变化会静默挂起同步；恢复合格布局后会自动继续。

### 手动对齐没有创建锚点

必须在垂直滚轮或触控板操作期间按住已配置的修饰键，并且在松开按键前实际改变该窗格的顶部逻辑行。

### 目标行没有精确置顶

渲染组件和嵌入内容可能导致视窗边缘无法对应精确源码行。此时插件会有意降级到最近可定位的逻辑行。

## 与百分比同步的区别

Paired Sync Scroll 专注于长度不同、长期维护的笔记对。它按照 Markdown 正文行映射，为每对笔记持久化多个锚点，在正文编辑后维护锚点，并在 frontmatter 中记录双向笔记关系。因此，当源文/译文或草稿/校对稿的长度差异使滚动百分比不再可靠时，它仍能提供稳定对齐。

## 开发

```bash
npm install
npm test
npm run typecheck
npm run build
```

`npm run build` 会生成 GitHub Release 使用的生产版 `main.js`。

## 支持

请通过 [GitHub Issues](https://github.com/wdcyxxycdw/paired-sync-scroll/issues) 报告问题或提出功能建议，并附上 Obsidian 版本、操作系统、窗格布局和复现步骤。

## 许可证

Paired Sync Scroll 使用 [MIT License](LICENSE) 发布。
