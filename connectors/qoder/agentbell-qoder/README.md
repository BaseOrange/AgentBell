# AgentBell for Qoder

这是 AgentBell 的 Qoder 插件（v0.1.0）：通过 Qoder 生命周期 hooks 把会话三态（进行中 / 需要人工介入 / 已完成）同步到本机共享 linkd，再由 AgentBell 手机端实时显示并发送本地通知。它的 MCP 工具与 `/agentbell-pair` 命令可以在 Qoder 对话里直接展示手机配对二维码。已在 Qoder Desktop `0.6.9` 与 qodercli `1.0.8` 上验证。

## 安装

需要 Qoder Desktop / qodercli（插件使用 `${QODER_NODE_RUNTIME}` 运行 Node bundle）。手机端保持开启并处于同一局域网。插件内已经带有可执行 bundle `bin/agentbell-qoder.mjs`；共享 linkd 随连接器按需拉起，无需另装守护进程。

```bash
pnpm --filter @agentbell/qoder-connector build:bundle
qodercli plugins validate ./connectors/qoder/agentbell-qoder
qodercli plugins install ./connectors/qoder/agentbell-qoder
pnpm --filter @agentbell/qoder-connector register:desktop
```

最后一步用于把 qodercli 安装的插件补登记到 Qoder Desktop 自己的插件注册表（`~/.qoder/plugins/installed_plugins_v2.json`）并在 `settings.json` 的 `enabledPlugins` 中启用；跳过它时，Qoder Desktop 的插件页面只显示市场插件，AgentBell 不会加载。可用 `QODER_CONFIG_DIR` 指定其他 Qoder 配置目录。

安装后在 Qoder 中执行 `/plugins reload`（或重启 Qoder / 新开一个 Qoder 会话），确认插件出现在插件列表并启用，然后：

- 输入 `/agentbell-pair`：显示共享 host 的手机配对二维码（默认 5 分钟）；`/agentbell-pair refresh` 立即更换窗口；
- 对 Qoder 说“绑定手机 / 连接 AgentBell 手机”：技能自动调用 MCP `agentbell_pair`；
- 问“AgentBell 连上了吗 / 手机状态”：调用 MCP `agentbell_status` 查看共享主机、设备数与在线数，不生成二维码；
- 正常聊一句：`UserPromptSubmit` hook 上报进行中，结束或需要确认时自动更新为已完成 / 需要人工介入。

## 组件

- `hooks/hooks.json`：10 个生命周期事件（`UserPromptSubmit`、`PermissionRequest`、`PreToolUse`、`PostToolUse`、`PostToolUseFailure`、`PermissionDenied`、`Notification`、`Stop`、`StopFailure`、`SessionEnd`），全部调用同一 bundle 的 `hook <EventName>`。
- `mcp.json`：注册 MCP server `agentbell`，提供 `agentbell_pair`（把二维码 PNG 写到本地 `~/.agentbell/qoder/`，并返回一行可在 Qoder 回复中渲染的 Markdown 图片语法）与 `agentbell_status`。
- `commands/agentbell-pair.md` / `skills/agentbell-pair/SKILL.md`：在 Qoder 对话中触发配对、刷新与状态查询。
- `bin/agentbell-qoder.mjs`：esbuild 打包的 Node 22 ESM bundle（含共享 linkd、二维码与 MCP stdio 实现）。

## 与共享 linkd 的关系

Qoder 连接器按需启动同一个 `~/.agentbell` 的 linkd（如果 DSH 已经启动就直接复用），所以一台电脑的手机配对设备、事件日志与会话列表由 Qoder 和 DSH 共同使用；手机端按会话的 `agent` 字段显示 Qoder、DSH 或其他 Agent 的品牌标记。配对二维码只来自电脑端共享主机，Qoder 插件不保存凭据。

> **为什么二维码是本地文件 + Markdown 图片行？** Qoder Desktop `0.6.9` 不会把普通 MCP 工具结果里的 `image` 块直接渲染到聊天正文；它只渲染助手回复里的 markdown 图片，并且只读取本地文件（不读远程 URL）。因此 `agentbell_pair` 写入一次性 PNG，并明确要求助手把 `![AgentBell 手机配对二维码](<...>)` 原样单独输出；Qoder 会把该本地图片渲染成可扫码的二维码。

当前边界：一台手机只绑定一台电脑（单 host）；Qoder 与 DSH 的配对入口共享同一个 linkd 的配对窗口与设备列表。Qoder 会话 ID 采用独立 `ses_` 哈希前缀，不与 DSH 冲突。Qoder 不支持通过 hook 读取持久化事件总线，因此只以 `Stop` / `StopFailure` / `SessionEnd` 作为结束信号。

## 环境变量

- `AGENTBELL_HOME`：覆盖数据目录（默认 `~/.agentbell`）。客户端没有额外账号或云端配置。
- `AGENTBELL_QODER_CLI_ENTRY`：测试或自定义部署时覆盖共享 linkd 的启动入口；普通使用不需要设置。

## 状态与诊断

- 状态：`<dataDir>/qoder-state.json`（最多 80 个会话）+ `qoder-state.lock`；hook 先向 linkd 提交成功才原子落盘。
- 日志：`<dataDir>/qoder-plugin.log`，只记录事件名、会话短 ID、操作数量与错误分类；超过 512 KiB 轮转一次。
- 备份：安装/替换时 `qodercli` 会把旧插件快照放到 `~/.qoder/plugins/backups/`；若插件被阻止，检查 `~/.qoder/plugins/blocked.json` 并先解除阻止。
- 找不到插件：先确认 `qodercli plugins list` 里有 `agentbell-qoder@local` 且 enabled；若只在 CLI 里有、Qoder Desktop 插件页面没有，重新执行 `register:desktop` 后 `/plugins reload` 或重启 Qoder。Qoder Desktop 0.6.9 读取 `installed_plugins_v2.json`，qodercli 1.0.8 只写 `installed_plugins.json`。
- 重新加载：替换 bundle 或安装更新后执行 `/plugins reload`；必要时新开会话。

## 隐私与边界

- hooks 发送的 projection 只包含会话标题（清洗后的首条 prompt 摘要，最多 80 字符）与会话/轮次时间，不发送完整 prompt、工具输出、路径或代码内容；`turn.ended.summary` 恒为 `null`。
- 日志只写事件名、操作数量与会话短 ID，不记录 prompt 原文。
- hook 命令总是以退出码 0 结束，不阻断 Qoder 的对话和工具执行。
- 通知权限、前台/后台与提醒开关由 AgentBell 手机端本地决定；Qoder 插件不直接发手机通知。
