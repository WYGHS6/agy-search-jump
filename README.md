# agy-search-jump

Antigravity **正文精搜与跨会话直达定位**扩展（`v3.0.1` 独立插件版，零依赖汉化补丁，同时兼容 `chuanban-antigravity-theme-patch` `v6.5.2` 及以下版本的 `user/` 挂载与自动互让）。懒得手动折腾的话，也可以直接把本仓库链接丢给你的 AI Agent 一键代装。

![agy-search-jump 主图](assets/cover.jpg)

![原生搜索与 agy-search-jump 对比](assets/comparison.jpg)

## 背景

Antigravity 原生搜索对话时，后端 `searchConversations` 接口其实已经返回了精确命中步号 `matchedStepIndex`，会话页内部也早已实现按步号加载历史切片的 `navigateTo(stepIndex)`，但前端点击搜索结果时只传了 `cascadeId`，导致每次都会一头掉进会话最底端的最新一条消息。

本插件把两端直接接通，搜索点进去直接跳到命中位置，并在 `v3.0.1` 补齐了本窗正文精搜侧栏与独立跨会话搜索弹窗。

## 功能特性

- **本窗正文精搜（`Ctrl+Shift+F`，v2.0+ 新增）**：严格只扫用户提问与 AI 回复正文，过滤工具日志噪声；宽屏自动右停靠并实时避让官方右侧面板与概览浮层，窄屏顶部展开；输入时不自动乱滚，支持方向键/单击选择、点击或 `Enter` 精准跳转
- **独立跨会话搜索弹窗（`Ctrl+Alt+F`，v3.0.1 新增）**：支持「全部 / 活跃 / 归档」筛选，直调宿主 `searchConversations` 接口获取精确步号 `matchedStepIndex`，跨几千步历史零翻页直达，无需一批批手动点加载更早消息；跳转后可保持侧栏展开继续精搜
- **摘要打分锁定目标行**：同一会话多处命中时，结合搜索摘要 `snippet` 精确锁定对应消息行并平滑滚到视口中央；若搜索命中标题等无步号场景则自动降级为温和翻旧兜底
- **原生双色高亮 + 呼吸光圈**：基于浏览器原生 `CSS.highlights` 渲染全部命中（琥珀淡黄）与当前焦点（橙金）双色高亮，配合消息块呼吸脉动光圈，不侵入 React 文本节点；兼容 `agy-paste-card` 折叠的长文本气泡，支持 `↑ / ↓`（或 `F3` / `Shift+F3`）切换，按 `Esc`、点 `×` 或切换会话自动清场不串台
- **独立免汉化 & 多插件共存**：自带零第三方依赖的 CDP 自动注入守护进程，可单独安装，也可与 `agy-paste-card`、`agy-compact-button`、`agy-selection-translate` 同时启用完全隔离无冲突

---

## 🤖 懒人一键安装（给 AI Agent 看）

如果你懒得手动折腾，直接把本仓库链接发给你的 AI 助手（Antigravity / Claude Code / Codex 等），说一句：

> **帮我按这个仓库的 README 安装 `agy-search-jump` 插件**

### AI Agent 执行指引

当用户要求你安装本插件时，请严格按以下步骤操作：

1. **检查环境**：确认本机已安装 `Node.js >= 22.0.0`（本插件仅使用内置 API，无需执行 `npm install`）
2. **确定安装目录**：
   - Windows：`%USERPROFILE%\.gemini\config\plugins\agy-search-jump\`
   - macOS / Linux：`~/.gemini/config/plugins/agy-search-jump/`
3. **备份已有目录（如有）**：若目标目录已存在且有文件，先完整备份到同级或 `backups\` 目录，严禁无备份覆盖用户自定义修改
4. **下载并落盘**：从本仓库最新 Release 下载 `AGY搜索定位-v3.0.1.zip`（或拉取仓库文件），解压到上述目标目录，确保目录根下直接包含 `plugin.json`、`mcp_config.json`、`custom.js`、`custom.css`、`assets/`、`server/`；若存在 `SHA256.json`，逐项核对文件哈希
5. **避免重复挂载**：
   - 本插件自带 `theme-patch` 检测与互让机制，若用户已通过 `theme-patch/user/` 挂载同一插件，请勿重复写入两份
   - 可与 `agy-compact-button`、`agy-paste-card`、`agy-selection-translate` 共存，无需卸载它们
6. **安全边界**：**严禁**强杀或重启正在运行的 Antigravity 宿主进程，**严禁**修改 `app.asar`；文件落盘并校验完成后，提示用户在 Antigravity 的插件管理中启用 `agy-search-jump`（或方便时自行重启 Antigravity）即可生效

---

## 手动安装方式

### 方式一：独立 Antigravity 插件安装（推荐，零依赖汉化补丁）

1. 确保本机已安装 `Node.js 22+`，且 Antigravity 启动已开启调试端口（如 `--remote-debugging-port=9222` 或已生成 `DevToolsActivePort`）
2. 下载本仓库根目录或 Release 中的 `AGY搜索定位-v3.0.1.zip`，完整解压至：
   - `%USERPROFILE%\.gemini\config\plugins\agy-search-jump\`
3. 在 Antigravity 插件管理中启用 `agy-search-jump`（或重启 Antigravity），MCP 守护进程会自动每 2 秒检查并注入脚本与样式

### 方式二：已有 `theme-patch` 用户挂载

若本机已安装 [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)，也可将根目录的 `custom.js` 与 `custom.css` 合并追加至 `theme-patch/user/` 目录，按 `Ctrl+R` 热重载生效

---

## 同系列插件（可独立安装，也可四件套共存）

- 一键压缩：[WYGHS6/agy-compact-button](https://github.com/WYGHS6/agy-compact-button)
- 长文本折叠：[WYGHS6/agy-paste-card](https://github.com/WYGHS6/agy-paste-card)
- 搜索定位（本仓库）：[WYGHS6/agy-search-jump](https://github.com/WYGHS6/agy-search-jump)
- 划词翻译：[WYGHS6/agy-selection-translate](https://github.com/WYGHS6/agy-selection-translate)

## 说明

- **适用版本**：Antigravity `2.36 ~ 2.43+`（已在 `2.43.1` 与 `theme-patch v6.5.2` 实测兼容，支持跨 5700+ 步长会话与冷会话直达）
- 若命中内容藏在官方默认折叠的思考过程或工具输出日志内部，插件仍会定位到对应步数切片并提示「可能在折叠工具/思考块内」，不会擅自展开折叠面板
- 本插件仅作前端只读查询与 UI 定位增强，不修改 Antigravity 核心二进制文件

## License

MIT
