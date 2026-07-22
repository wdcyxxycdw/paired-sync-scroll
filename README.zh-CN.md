# Paired Sync Scroll

[English](README.md)

同步两篇已配对的 Obsidian Live Preview 笔记的垂直移动。普通滚动会向另一侧应用相同的实际像素位移；按住可配置修饰键时，可以临时只滚动指针所在的一侧。

## 使用要求

- macOS、Windows 或 Linux 上的 Obsidian 桌面版 1.8.4 或更高版本
- 中央工作区恰好有两个可见、水平相邻的 Markdown 窗格
- 两个窗格都使用 Live Preview

侧边栏不影响布局资格。当前不支持 Source mode、Reading view、上下分栏、中央区域同时显示三个或更多窗格、弹出窗口、移动端以及水平同步。

## 安装

### 社区插件

插件通过 Obsidian 社区目录审核后：

1. 打开 **设置 → 第三方插件**。
2. 选择 **浏览**，搜索 **Paired Sync Scroll**。
3. 安装并启用插件。

### 手动安装

1. 从最新的 [GitHub Release](https://github.com/wdcyxxycdw/paired-sync-scroll/releases) 下载 `main.js` 和 `manifest.json`。
2. 在仓库中创建 `.obsidian/plugins/paired-sync-scroll/`。
3. 将两个文件复制到该目录。
4. 重新加载 Obsidian，然后在 **设置 → 第三方插件** 中启用 **Paired Sync Scroll**。

`versions.json` 只属于源码仓库，不是安装文件。

## 快速开始

1. 将两篇不同的 Markdown 笔记左右分栏打开。
2. 确保两个窗格都处于 Live Preview。
3. 打开命令面板，运行 **Paired Sync Scroll: Pair current left and right notes**。
4. 滚动任意一篇笔记，另一侧会从自己的当前位置移动相同的垂直像素距离。

配对时，插件会：

- 向双方写入互相引用的 `sync_scroll_pairs` 属性；
- 在插件数据中只保存无方向的配对关系；
- 保持两个窗格当前位置不变；
- 自动开始双向垂直同步。

一篇笔记可以同时与多篇笔记配对。交换一对笔记的左右位置不会改变关系。笔记不能与自身配对。

frontmatter 示例：

```yaml
---
sync_scroll_pairs:
  - "[[translation]]"
  - "[[proofread-version]]"
---
```

## 滚动行为

普通垂直同步是相对位移，而不是绝对位置映射。当一侧移动一定像素时，插件会让另一侧从其当前位置移动相同的像素距离。

支持的滚动来源包括：

- 滚轮和触控板；
- 拖动滚动条；
- 键盘翻页；
- 会改变垂直位置的编辑器导航。

两侧不需要处于相同的绝对位置。如果某一侧先到达顶部或底部，它会停在边界，另一侧仍可继续移动。

打开、恢复或暂时离开合格布局时，插件不会重新对齐任何窗格；恢复后从双方当前可见位置继续同步。

## 单侧独立滚动

按住 **Option/Alt**，使用滚轮或触控板滚动某个窗格，此时只移动该窗格。松开修饰键后，两侧都保持当前位置。下一次普通滚动只传播新的位移，不会把独立滚动期间积累的偏移复制到另一侧。

可以在 **设置 → Paired Sync Scroll** 中将修饰键改为：

- Option / Alt
- Cmd / Ctrl
- Shift
- Disabled（禁用）

在有效的配对会话中，插件会拦截所选修饰键的原生动作，因此 `Shift` 仍执行垂直滚动而不会变成横向滚动，`Cmd/Ctrl` 也不会触发缩放。会话外或禁用后，保留原生行为。

## 命令

- **Pair current left and right notes** — 建立关系和双方 frontmatter 引用，不移动任何窗格。
- **Unpair current left and right notes** — 永久删除当前关系和双方 frontmatter 引用；其他配对不受影响。

插件不再提供暂停状态或对齐/校正命令。需要临时只移动一侧时，直接使用独立滚动修饰键。

## 编辑与文件生命周期

- 编辑笔记内容不需要更新任何同步位置数据。
- 在仓库内重命名或移动已配对笔记时，插件会更新保存的路径和双方引用。
- 临时删除已配对文件时会保留关系；在原跟踪路径重新创建 Markdown 文件后可以恢复关系。
- 如果要永久删除关系，请先运行 **Unpair current left and right notes**。

## 数据迁移

当前数据结构只保存配对路径和独立滚动修饰键。从锚点版本升级时，插件会：

- 保留有效的笔记配对关系；
- 保留已配置的修饰键；
- 永久删除全部旧锚点和废弃的校正字段；
- 立即写回规范化后的版本 2 数据。

降级到旧版本无法恢复已删除的锚点。

## 数据存储与隐私

Paired Sync Scroll 完全离线运行，不会发起网络请求、收集遥测数据、要求账号或付费、展示广告，也不会访问仓库以外的文件。

插件会写入：

- 已配对 Markdown 笔记中的双向 `sync_scroll_pairs` 属性；
- `.obsidian/plugins/paired-sync-scroll/data.json` 中的设置和配对路径。

禁用或卸载插件不会自动删除已经写入笔记的 frontmatter。若要完整清理某个关系，请先将两篇笔记放入合格布局，然后运行 **Unpair current left and right notes**。

## 故障排查

### 命令提示当前布局不合格

确认中央工作区恰好显示两个左右相邻的 Markdown 窗格，并且双方都使用 Live Preview。隐藏标签页不计入数量，但第三个可见的中央窗格会使布局不合格。

### 滚动时没有同步

确认两篇笔记已经配对，并且当前显示在合格布局中。临时布局变化会静默挂起同步；恢复合格布局后，会从双方当前位置继续。

### 单侧独立滚动没有生效

确认独立滚动修饰键没有被禁用，并在两个有效配对窗格之一使用滚轮或触控板时持续按住该按键。

### 两侧不再显示对应内容

独立滚动会有意形成偏移，之后的普通滚动会保留这个偏移。如果希望调整视觉对齐，请再次按住修饰键移动任意一侧。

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
