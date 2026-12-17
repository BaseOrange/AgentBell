# 08 · Qoder 适配与多 Agent 共享链路

> 版本：v0.5 增补（2026-12-17）  
> 适用：Qoder Desktop `0.6.9`、qodercli `1.0.8`、AgentBell 手机端 v0.5  
> 关联：[需求](01-requirements.md) · [架构](02-architecture.md) · [协议](05-protocol-api.md) · [测试与路线图](06-test-plan-roadmap.md)

Qoder 是继 DSH 之后第二个接入 AgentBell 的 Agent。它通过 Qoder 生命周期 hooks 把会话三态写入**同一个**本机 `agentbell-linkd`，并在 Qoder 对话内通过 MCP 工具、`/agentbell-pair` 命令和 `agentbell-pair` 技能展示手机配对二维码。手机端仍只有一个配对、一个会话板，按会话的 `agent` 字段区分 DSH 与 Qoder。

## 1. 多 Agent 模型

- **一台电脑一个 linkd**：DSH 与 Qoder 连接器都使用 `~/.agentbell`（可用 `AGENTBELL_HOME` 覆盖）。后启动的连接器先探测本机 IPC；已有 linkd 直接复用，没有时按需拉起，不会建立第二个状态库。
- **一次配对，全部 Agent 共用**：在 DSH 的「手机连接」或 Qoder 的 `/agentbell-pair` 生成的二维码都来自同一个 linkd，共用配对窗口和已配对设备。手机配对一次后，DSH 与 Qoder 的会话会进入同一个快照 / 增量流。
- **同屏会话**：手机端按 `agent` 字段显示品牌标记（DSH 默认 `dsh`/模型品牌，Qoder 固定 `qoder`）。同一 Agent 可同时有多个会话；DSH 与 Qoder 的会话可以同时处于进行中、需要人工介入或已完成。
- **会话隔离**：Qoder 会话 ID 为 `ses_` + `sha256("qoder:" + raw_session_id)` 前 32 位十六进制，与 DSH 会话 ID 空间分离；归约器、连线 ID、事件 ID 都由共享协议计算。
- **当前边界**：一台手机只绑定一台电脑（单 host）；多台电脑切换尚未实现。每个 Agent 只上报自己的事件，没有额外建立跨 Agent 的父会话关系。

## 2. Qoder hook 契约

Qoder 没有可订阅的持久化事件总线，插件以生命周期 hook 的 JSON 输入重建最小三态机。状态机是纯函数 `applyQoderHook(state, input, ctx, eventNameOverride?)`；状态只在 linkd 接受全部投影操作后才落盘。

| Hook 事件 | 条件 | 三态变化 | 输出 |
|---|---|---|---|
| `UserPromptSubmit` | 任意新 prompt | `running`，轮次 `+1`；首次有 prompt 时用清洗后的首句作为标题 | `session.upsert` |
| `PermissionRequest` | 当前 `running` | `waiting_input`（手机显示“需要人工介入”） | `session.upsert` |
| `PreToolUse` | `tool_name` 为 `AskUserQuestion` / `ask_user_question` / `AskFollowupQuestion` / `ask_followup_question` | `running` → `waiting_input` | `session.upsert` |
| `Notification` | `notification_type` 为 `permission_prompt` / `elicitation_dialog` / `permission_request` | `running` → `waiting_input` | `session.upsert` |
| `PostToolUse` / `PostToolUseFailure` / `PermissionDenied` | 当前 `waiting_input` | 回到 `running` | `session.upsert` |
| `Stop` | 会话非终态 | `idle`，结果 `completed` | `session.upsert` + `turn.ended` |
| `StopFailure` | 会话非终态 | `error`，结果 `failed` | `session.upsert` + `turn.ended` |
| `SessionEnd` | 会话非终态 | `idle`，结果 `cancelled` | `session.upsert` + `turn.ended` |
| 其他事件 / 条件不满足 | — | 不变 | 无操作 |

- **真实结束**：只把 `Stop`、`StopFailure`、`SessionEnd` 当作结束；`Notification`、权限事件、空闲或进程退出都不推断完成。终态会话再次收到结束 hook 不会重复产生结束记录。
- **轮次推进**：新 `UserPromptSubmit` 将轮次加一；如果上一轮的 Stop hook 丢失，不会补写假的结束记录。
- **标题清洗**：从首条 prompt 提取最多 80 个字符的纯文本，移除围栏代码块、行内代码、图片/链接目标、HTML 标签与 URL；没有可用文本时回退为「Qoder 会话」。标题只在首次得到可用 prompt 后固定。
- **结果映射**：`completed` 通知为「已完成」；`failed` 通知为「需要人工介入」；`cancelled` 不通知。`failed` 的详情与错误文本不进入手机端。
- **脱敏**：`turn.ended.summary` 恒为 `null`；记录只含 `event_id`、`host_id`、`session_id`、`session_title`、`agent`、`turn`、`result`、时间与时长。

## 3. 持久化与提交路径

- **状态文件**：`<dataDir>/qoder-state.json`，包含至多 80 个会话；超过上限时优先清理最久未活动的终态会话。损坏条目在加载时丢弃。
- **串行化**：hook 通过 `qoder-state.lock` 串行执行；锁超过 20 秒视为陈旧；状态文件原子替换。
- **先 ingest 后落盘**：hook 先确保共享 linkd 运行，再经本机 IPC `ingest` 提交投影。失败时重试一次；两次都失败则不推进本地状态，下一次 hook 可以继续重试。hook 命令始终以退出码 0 结束，不在 stdout 输出任何文本，避免阻断或被 Qoder 当作控制响应解析。
- **无操作事件**：不触发 linkd 启动，也不写日志或状态。
- **日志**：`<dataDir>/qoder-plugin.log` 仅记录时间、事件名、会话短 ID、操作数量与错误分类；不记录 prompt、工具参数或会话正文；单文件超过 512 KiB 轮转一次。

## 4. Qoder 内可视化配对

插件目录 `connectors/qoder/agentbell-qoder/` 通过 Qoder 插件清单声明：

| 组件 | 文件 | 作用 |
|---|---|---|
| 插件清单 | `.qoder-plugin/plugin.json` | 名称 `agentbell-qoder`，版本 `0.1.0`；注册 hooks、MCP、commands、skills |
| Hooks | `hooks/hooks.json` | 10 个生命周期事件，调用 `${QODER_PLUGIN_ROOT}/bin/agentbell-qoder.mjs hook <EventName>` |
| MCP | `mcp.json` | 使用 `${QODER_NODE_RUNTIME}` 启动同一 bundle 的 `mcp` 子命令，注册 `agentbell` server |
| 命令 | `commands/agentbell-pair.md` | Qoder 中输入 `/agentbell-pair [refresh]`，调用 `agentbell_pair` 并在回复中原样输出返回的 Markdown 图片行 |
| 技能 | `skills/agentbell-pair/SKILL.md` | 绑定/重新生成/状态查询的对话入口与行为约束 |
| 可执行 bundle | `bin/agentbell-qoder.mjs` | esbuild 打包的 Node 22 ESM，含 linkd、QR 编码与 MCP stdio 实现 |

MCP 工具：

- `agentbell_pair`：创建或复用配对窗口，把二维码 PNG 保存到 `<数据目录>/qoder/pair-<pairing_id>.png`，并返回一行本地 Markdown 图片语法（`![AgentBell 手机配对二维码](<绝对路径>)`）及文本说明（主机名、有效期、一次性提醒）。默认有效期 300 秒，可用 `ttl_seconds` 设 10–3600 秒；离过期不足 15 秒时自动换新；`refresh: true` 立即作废旧窗口。二维码载荷含一次性 secret，工具结果不单独返回 secret 文本。
- `agentbell_status`：返回 linkd 主机、LAN 地址、已配对/在线设备数量与共享会话状态，不生成二维码。

> **Qoder 0.6.9 渲染限制**：普通 MCP `tools/call` 结果里的 `image` 块不会直接出现在聊天正文。Qoder 的聊天 markdown 渲染器只解析助手回复中的图片语法，`readChatMarkdownImages` 只接受本地文件绝对路径（远程 URL 会被拒绝）。所以工具结果改为文本指令 + 本地 PNG，技能与命令要求助手原样输出该 Markdown 行；这是当前 Qoder 桌面端唯一不依赖额外窗口或 HTTP 服务的原生展示路径。

配对窗口由 linkd 统一管理，因此 Qoder 与 DSH 的二维码入口指向同一台主机；在 Qoder 中开新窗口会替换尚未消费的旧窗口，但不会影响已配对设备。

## 5. CLI 与安装

```bash
pnpm --filter @agentbell/qoder-connector build:bundle
~/.local/bin/qodercli plugins validate connectors/qoder/agentbell-qoder
~/.local/bin/qodercli plugins install ./connectors/qoder/agentbell-qoder
pnpm --filter @agentbell/qoder-connector register:desktop
```

最后一步是 Qoder Desktop 兼容桥：qodercli 1.0.8 把插件写入 `plugins/installed_plugins.json`，但 Qoder Desktop 0.6.9 的插件页面与加载器读取 `plugins/installed_plugins_v2.json` 和 `settings.json.enabledPlugins`；不补登记时插件只存在于 CLI，桌面端只显示市场插件、MCP 子进程也不会启动。`register:desktop` 会读取 CLI 注册表中的实际 `installPath`，幂等写入 v2 注册表（`scope: "user"`）并启用 `agentbell-qoder@local`；`QODER_CONFIG_DIR` 可覆盖配置目录。

安装/更新后在 Qoder 中执行 `/plugins reload`（或新开一个 Qoder 会话）。用户视角：

1. 在 Qoder 中输入 `/agentbell-pair`，或在对话中说「绑定手机 / 连接 AgentBell 手机」。
2. 扫描助手展示的二维码（微信扫一扫/系统扫码均可），在 AgentBell 手机端核对主机名、地址与证书指纹后确认。
3. 之后正常使用 Qoder；每次对话与结束时自动更新手机端三态，无需额外操作。

`agentbell-qoder` 独立 CLI 用于诊断与备用：

```text
agentbell-qoder pair [--ttl 300] [--json]   # 终端二维码；必要时自动拉起共享 linkd
agentbell-qoder status [--json]             # linkd 与配对状态
agentbell-qoder serve [--port 47820]        # 前台运行共享 linkd
agentbell-qoder doctor                      # 检查数据目录、共享 host 入口与 linkd 状态
agentbell-qoder hook <EventName>            # 由 Qoder hooks 调用，不写 stdout
agentbell-qoder mcp                         # MCP stdio server，由 Qoder 调用
```

环境变量：`AGENTBELL_HOME` 覆盖数据目录；`AGENTBELL_QODER_CLI_ENTRY` 仅用于测试/自定义共享 host 入口（DSH 连接器入口优先，其次 qodercli）。

## 6. 共享状态与权限

- 共享数据目录下新增 `qoder-state.json`、`qoder-plugin.log` 与短暂存在的 `qoder-state.lock`；其余仍是 linkd 的 `host.sqlite`、证书、runtime 与 `config.json`。
- 配对弹窗 API 路径与 DSH 相同（`/agentbell/api/overview|refresh|revoke`），由 DSH 宿主承载；Qoder 侧只通过 linkd 的 `pair.create` IPC 请求窗口，不读取设备令牌。
- 插件需要本机 Qoder hooks、MCP 与本地文件访问；不向公网发请求、不收集遥测、不读取 Qoder 转写文件。`transcript_path` 字段会被忽略。
- 设备解绑可在 DSH 弹窗或手机端发起，解除后 Qoder 会话仍会在快照中，但未配对手机无法获取。

## 7. 验证记录（2026-12-17）

- **单元测试**：`connectors/qoder` 8 项通过（状态机、状态串行化/重试、MCP 协议与邀请复用、QR PNG）；全仓 `pnpm test` 共 84 项通过（protocol 14 / linkd 17 / dsh 26 / mobile 19 / qoder 8），`pnpm typecheck` 通过。
- **共享链路 E2E（隔离 `AGENTBELL_HOME`）**：由 Qoder 插件 bundle 启动一个 linkd，依次送入 `UserPromptSubmit → PermissionRequest → PostToolUse → Stop` hook，同时经 IPC 写入一个 DSH 会话；最终同一快照返回 `agent: "qoder"`（idle，turn 1）与 `agent: "deepseek"`（running，turn 1），结束记录 `result: "completed"` 且 `summary: null`；`agentbell-qoder pair --json` 返回与 `status` 相同的 `host_id`，TTL 300 秒；bundle 的 MCP `agentbell_status` 调用成功。
- **Qoder 宿主侧**：qodercli 插件校验通过（10 个 hook 事件、1 个 MCP server）；本机 qodercli 显示 `agentbell-qoder@local` enabled，安装路径 `~/.qoder/plugins/cache/local/agentbell-qoder/local`。
- **Qoder Desktop 宿主侧（本机 0.6.9）**：qodercli 安装后桌面端插件页面只显示 3 个市场插件；定位到桌面端读取 `installed_plugins_v2.json`、CLI 只写 `installed_plugins.json` 的注册表差异。补登记后 Qoder Desktop 进程启动了 `.../bin/agentbell-qoder.mjs mcp` 子进程；仓库新增 `register:desktop` 脚本把这一步固定进安装流程。
- **待完成**：用户在本机 Qoder 会话中执行 `/plugins reload` 后跑一次 `/agentbell-pair` 真机绑定，并确认 Qoder 与 DSH 两个 Agent 的会话同时在已配对手机上出现、结束通知正常。真实手机端多 Agent 同屏是这一阶段的最终验收项。

## 8. 已知限制

- 只能在 Qoder 暴露上述 hook 的会话中同步；未触发 hook 的操作不会产生状态。
- 标题取首条 prompt，Qoder 后续重命名对话或恢复非常旧会话时不会回填；标题不含完整上下文。
- 上下文压缩、子 Agent 与后台任务没有独立三态，统一反映在主会话上。
- 同一台电脑上仅一个 linkd；多电脑切换、通知点击深链、iOS 构建仍属后续工作。
