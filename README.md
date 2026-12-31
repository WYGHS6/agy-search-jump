# agy-search-jump

Antigravity **正文精搜与跨会话直达定位**扩展（`v2.1.0` 独立插件版，零依赖汉化补丁，同时兼容 `chuanban-antigravity-theme-patch` `v6.5.2` 及以下版本的 `user/` 挂载与自动互让）

![agy-search-jump 主图](assets/cover.jpg)

![原生搜索与 agy-search-jump 对比](assets/comparison.jpg)

## v2.1.0 核心特性

- **本窗正文精搜（`Ctrl+Shift+F`）**：严格只搜用户提问与 AI 回复正文，过滤工具日志噪声；宽屏自动右停靠并避让官方侧栏与概览面板，窄屏顶部展开；输入时不自动乱滚，支持方向键/单击选择、点击或 `Enter` 精准跳转
- **独立跨会话搜索弹窗（`Ctrl+Alt+F`）**：支持「全部 / 活跃 / 归档」筛选，直调宿主检索接口获取精确步号 `matchedStepIndex`，跳过翻页直接定位到千轮历史切片，跳转后可保持侧栏展开继续精搜
- **原生双色高亮 + 呼吸光圈**：基于 `CSS.highlights` 渲染全部命中与当前焦点双色高亮，不侵入 React DOM 节点，兼容折叠后的长文本卡片，按 `Esc` 或切换会话自动清场
- **独立运行 & 多插件共存**：自带零第三方依赖的 CDP 自动注入守护进程，可单独安装，也可与同系列其它 3 款插件（一键压缩、长文本折叠、划词翻译）同时启用无冲突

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
4. **下载并落盘**：从本仓库最新 Release 下载 `AGY搜索定位-v2.1.0.zip`（或拉取仓库文件），解压到上述目标目录，确保目录根下直接包含 `plugin.json`、`mcp_config.json`、`custom.js`、`custom.css`、`assets/`、`server/`；若存在 `SHA256.json`，逐项核对文件哈希
5. **避免重复挂载**：
   - 本插件自带 `theme-patch` 检测与互让机制，若用户已通过 `theme-patch/user/` 挂载同一插件，请勿重复写入两份
   - 可与 `agy-compact-button`、`agy-paste-card`、`agy-selection-translate` 共存，无需卸载它们
6. **安全边界**：**严禁**强杀或重启正在运行的 Antigravity 宿主进程，**严禁**修改 `app.asar`；文件落盘并校验完成后，提示用户在 Antigravity 的插件管理中启用 `agy-search-jump`（或方便时自行重启 Antigravity）即可生效

---

## 手动安装方式

### 方式一：独立 Antigravity 插件安装（推荐，零依赖汉化补丁）

1. 确保本机已安装 `Node.js 22+`，且 Antigravity 启动已开启调试端口（如 `--remote-debugging-port=9222` 或已生成 `DevToolsActivePort`）
2. 下载本仓库根目录或 Release 中的 `AGY搜索定位-v2.1.0.zip`，完整解压至：
   - `%USERPROFILE%\.gemini\config\plugins\agy-search-jump\`
3. 在 Antigravity 插件管理中启用 `agy-search-jump`（或重启 Antigravity）即可自动注入

### 方式二：已有 `theme-patch` 用户挂载

若本机已安装 [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)，也可将根目录的 `custom.js` 与 `custom.css` 合并追加至 `theme-patch/user/` 目录，按 `Ctrl+R` 热重载生效

---

## 同系列插件（可独立安装，也可四件套共存）

- 一键压缩：[WYGHS6/agy-compact-button](https://github.com/WYGHS6/agy-compact-button)
- 长文本折叠：[WYGHS6/agy-paste-card](https://github.com/WYGHS6/agy-paste-card)
- 搜索定位（本仓库）：[WYGHS6/agy-search-jump](https://github.com/WYGHS6/agy-search-jump)
- 划词翻译：[WYGHS6/agy-selection-translate](https://github.com/WYGHS6/agy-selection-translate)

## 说明

- **适用版本**：Antigravity `2.36 ~ 2.43+`（已在 `2.43.1` 与 `theme-patch v6.5.2` 实测兼容）
- 本插件仅调用宿主自带检索接口做只读定位增强，不修改 Antigravity 核心二进制文件

## License

MIT
