# agy-search-jump

Antigravity 搜索对话**直达定位到命中消息**扩展（独立插件版，零依赖汉化补丁，同时兼容 `chuanban-antigravity-theme-patch` 的 `user/` 挂载）。

![agy-search-jump 主图](assets/cover.jpg)

![原生搜索与 agy-search-jump 对比](assets/comparison.jpg)

## 背景

Antigravity 原生搜索对话时，后端 `searchConversations` 接口其实已经返回了精确命中步号 `matchedStepIndex`，会话页内部也早已实现按步号加载历史切片的 `navigateTo(stepIndex)`，但前端点击搜索结果时只传了 `cascadeId`，导致每次都会一头掉进会话最底端的最新一条消息。

本插件把两端直接接通，搜索点进去直接跳到命中位置。

## 功能特性

- **直达千轮历史切片**：点击或回车选中搜索窗（`Ctrl+K` / 左上角放大镜）中的会话结果后，直接读取后端精确 `matchedStepIndex` 并调用内置切片导航 `navigateTo(step - 6)`，跨几千步历史零翻页直达，无需一批批手动点加载更早消息。
- **摘要打分锁定目标行**：同一会话多处命中时，结合搜索摘要 `snippet` 精确锁定预览里对应的那一条，平滑滚到视口中央。
- **原生双色高亮 + 呼吸光圈**：基于浏览器原生 `CSS.highlights` 渲染全部命中（琥珀淡黄）与当前焦点（橙金）双色高亮，配合消息块呼吸脉动光圈，不侵入 React 文本节点。
- **极简亚克力浮条**：右上角展示 `「关键词」 #步号 · 当前/总数`，支持 `↑ / ↓`（或 `F3` / `Shift+F3`）在当前切片内切换上下条命中，按 `Esc`、点 `×` 或切换其他会话自动清场不串台。
- **兼容折叠长文本与无步号兜底**：兼容 `agy-paste-card` 折叠的历史长文本气泡定位；若搜索命中标题等无步号场景则自动降级为温和翻旧兜底。
- **独立免汉化 & 零冲突**：自带零第三方依赖的 CDP 自动注入 MCP 守护进程，与 `agy-paste-card`、`agy-compact-button`、`agy-selection-translate` 完全隔离无冲突。

## 安装方式

### 方式一：作为独立 Antigravity 插件安装（零依赖汉化补丁与第三方 npm 包）

1. **环境前置**：本机已安装 `Node.js 22+`（使用内置 `WebSocket` 与 `fetch`，无需 `npm install`），且 Antigravity 启动带有调试端口参数（如快捷方式目标末尾加 `--remote-debugging-port=0` 或 `--remote-debugging-port=9222`；已使用 `DevToolsActivePort` 或 `9222` 时均自动识别）。
2. 下载本仓库或 Release 中的 `AGY搜索定位插件_v1.0.0.zip` 并解压到 Antigravity 插件目录：
   - Windows 默认路径：`%USERPROFILE%\.gemini\config\plugins\agy-search-jump\`
   - 目录内需包含 `plugin.json`、`mcp_config.json`、`assets/`、`server/`、`custom.js`、`custom.css`。
3. 在 Antigravity 插件管理中启用 `agy-search-jump`（或重启 Antigravity），MCP 守护进程会自动每 2 秒检查并注入脚本与样式。

### 方式二：已有 `theme-patch` 用户直接挂载

若本机已安装 [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)，也可直接将根目录的 `custom.js` 与 `custom.css` 放入 `theme-patch/user/` 目录（已启用其它 `user/` 脚本时直接合并追加即可）。

## 说明

- **适用版本**：Antigravity `2.36 ~ 2.39`（已在 `2.39.0` 实测跨 5700+ 步长会话与冷会话直达通过）。
- 若命中内容藏在官方默认折叠的思考过程或工具输出日志内部，插件仍会定位到对应步数切片并提示「可能在折叠工具/思考块内」，不会擅自展开折叠面板。
- 本插件仅作前端只读查询与 UI 定位增强，不修改 Antigravity 核心二进制文件。

## License

MIT
