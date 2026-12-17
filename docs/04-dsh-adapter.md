# 04 · DSH 适配器设计

> 版本：v0.4 · 2026-12-17
> 适用：DSH（DeepSeek Harness）`0.3.0-rc.2` 只读实测接口；DSH 处于 RC 阶段，以契约测试锁版本  
> 关联：[需求](01-requirements.md) · [架构](02-architecture.md) · [协议](05-protocol-api.md)

## 1. 范围与原则

首版连接器暂定名 `@agentbell/dsh-connector`（占位名），由 **DSH 插件**与同包分发的本机链路助手 **`agentbell-linkd`** 组成。它部署在运行 Agent 的电脑上，直接向已配对手机提供状态，不经过云端或中继。

- 只读观察 DSH 已提交的会话事件，维护手机需要的会话投影。
- 以 DSH 持久化事件 `turn/end` 作为本轮结束的唯一权威信号。
- 不写 DSH 会话日志，不修改 DSH 会话，不接收远程控制命令。
- 不上传或下发用户输入全文、模型推理、工具参数、工具输出、代码与完整工作目录；这些数据没有离开电脑的通道。
- 摘要默认关闭；开启后也只发送最终助手消息的**纯文本文本框**，去掉代码与链接地址，截断至 160 字符。
- 同一份投影同时服务 LAN 与 BLE 两条本机直连链路；链路层协议见 [05](05-protocol-api.md)。

## 2. 已验证的 DSH 接口

以下事实来自 2026-12-16 对本机运行中 DSH 的只读检查（版本 `0.3.0-rc.2`）：

| 接口 / 类型 | 验证到的事实 | 在适配器中的用途 |
|---|---|---|
| `session/event` | 签名为 `(session: Session, event: SessionEvent) => void`；事件在**提交后**触发；监听器抛错不影响已提交日志；`session.seq` 已包含整批事件。 | 唯一的事件入口。 |
| `SessionEvent` | 通用信封 `{ type, seq, time, data }`；`seq` 在会话内单调递增。 | 生成 `source_seq`、幂等辅助与事件发生时间。 |
| `turn/start` | `data: { turn }`。 | 开始一轮，记录 `turn` 与开始时间。 |
| `turn/end` | `data: { turn, reason: TurnEndReason }`。 | 结束判定与结果映射的唯一来源。 |
| `step/start`, `step/end` | `data: { turn, step }`。 | 更新步骤计数与活动文案。 |
| `assistant/message` | `data: { turn, step, message: AssistantMessage, stream, usage?, interrupted? }`。 | 可选摘要文本来源；`interrupted` 只是辅助信息，不单独判定结束。 |
| `tool/call` | `data: { turn, step, callId, name, arguments }`。 | 当前工具名与工具调用计数；**不读取或转发 `arguments`**。 |
| `tool/result` | `data: { turn, step, message: ToolResultMessage, error?, meta? }`。 | 结束当前工具活动、更新固定活动文案；**不读取输出内容或错误详情**。 |
| `user/message` | 事件类型存在于 `SessionEventMap`。 | 仅作为标题回退候选（消息结构在 M1 验证）。 |
| `TurnEndReason` | `kind`: `completed` / `aborted` / `blocked` / `error` / `max-tokens` / `interrupted` / `forked`；`aborted` 带取消原因；`error` 带 `LlmFailure`。 | 结果映射；错误详情不离开电脑。 |
| `SessionHeader` | 含 `id`、`cwd?`、`parentSession?`、`origin?`（`subagent` / `side` / `rewind`）、`delegationDepth?`、`agentPreset?` 等。 | 区分顶层会话与子代理 / 派生会话。 |
| `session/created` | 签名 `(session: Session) => void`；存在。 | 发现后续创建的新会话（与启动枚举配合，语义在 M1 复核）。 |
| `api-session/status` | 参数 `(sessionId, running)`；属于 live registry 状态。 | 仅作为连接后的初始对账提示；**不作为结束信号**。 |
| `api-session/removed` | 签名 `(sessionId) => void`；存在。 | 会话移除候选信号，M1 确认与 DSH 会话删除的对应关系。 |
| `ctx.sessions` | 可选服务，提供 `list()`、`get(id)` 等；Desktop `0.3.0-rc.2` 运行中 `list()` 可能为空，不代表没有持久化会话。 | 启动时优先枚举；为空时用可选的 `sessionQuery` 兜底。 |
| `ctx.get('sessionQuery')` | 可选服务；`listSessions(signal?)` 返回 newest-first 的 `{ header, live, persisted? }`，`listEvents(sessionId)` 返回轻量 `{ type, seq, time, surface }`，`readEvent({ sessionId, seq, before, after })` 返回完整目标事件。 | 启动枚举与活动轮次 hydration；不是结束信号。 |
| `ctx.commands` | 可注册命令。 | P1 可提供 DSH 内配对命令；M1 先交付独立 CLI。 |

明确**不可**作为结束判定：`agent/status`（只表示 idle ⇄ running）、`agent/turn-stopping`（尚未持久化结束）、`whenIdle()`（多轮 follow-up 可共享一个 running 区间）、`api-session/status(false)`、长时间无新事件、链路断开或电脑休眠。

> 未在本次检查中完整确认：`AssistantMessage` 内容块字段、持久化事件回放接口、标题更新入口、`api-session/removed` 的精确时机。它们列入第 10 节 M1 验证项；确认前不得硬编码猜测字段，也不得据此生成结束记录。

## 3. 包结构、进程与配置

```text
@agentbell/dsh-connector
├─ plugin/            DSH bundle 入口：事件监听、归约、会话枚举、向 linkd 提交事件
├─ cli/               agentbell-dsh pair / status / devices / doctor / unpair
├─ linkd/             随包分发的 Rust 二进制：本机事件日志、LAN WSS、BLE 外设、配对、mDNS
├─ shared/            归约器、脱敏与截断工具（插件与测试共用）
└─ tests/             DSH 事件夹具与契约测试
```

**职责边界**

- **DSH 插件**只做四件事：监听 `session/event`；读取 DSH 会话元信息；把事件归约成统一的会话快照与增量意图；通过用户级 IPC 提交给 `agentbell-linkd`。它不直接持有 TLS 证书、BLE GATT 或设备令牌。
- **`agentbell-linkd`** 由插件按需启动，随插件卸载停止；它是独立于 DSH 主进程的用户级进程。负责持久化事件日志、分配 `host_seq`、维护连接、配对、令牌哈希、快照生成与 mDNS / BLE 广播。DSH 主进程不直接承担网络 I/O。
- **IPC** 使用本机用户域通道（Unix domain socket，权限 `0600`；Windows 命名管道，仅当前用户 ACL）。IPC 不监听 TCP 端口，不进入 LAN 协议。
- **失败隔离**：DSH 向 linkd 提交事件采用异步队列，IPC 失败不阻塞也不抛出到 DSH 事件总线；linkd 未启动时由插件拉起，连续失败时退避重试并记录降级状态。

### 3.1 配置项

配置随 DSH profile 保存，由 `agentbell-dsh` CLI 和插件读取；不在 DSH 会话日志里写配置：

| 键 | 默认 | 说明 |
|---|---|---|
| `connectorName` | 电脑主机名 | 手机配对列表中显示的名称；≤ 48 字符，用户可改。 |
| `lanEnabled` | `true` | 是否启用 LAN WSS 与 mDNS。关闭后仅保留 BLE（平台支持时）。 |
| `bleEnabled` | `true`（平台支持时） | 是否启用 BLE GATT 外设；不支持的平台自动置为不可用。 |
| `listenPort` | `47820` | LAN WSS 首选端口；被占用时顺延并在 mDNS 中公布实际端口。 |
| `shareSummary` | `false` | 是否在结束记录中附带 160 字符助手纯文本摘要。 |
| `notifyOnAborted` | `false` | 是否允许手机对 `aborted` 结果发出提醒（仍需手机端同时允许）。 |
| `includeDerivedSessions` | `false` | 是否把 `side` / `rewind` 派生会话作为独立会话显示；`subagent` 始终折叠。 |

- 连接器**不配置中继 URL**，也没有中继凭据；电脑地址由手机配对时保存的 LAN 地址与 BLE 身份确定。
- 每台配对手机一条独立 256 bit 设备令牌，电脑只保存加盐哈希及 BLE 根密钥材料；令牌明文只在配对成功时交给手机一次（见 [05 §4](05-protocol-api.md)）。
- 修改 `shareSummary` 或 `notifyOnAborted` 后，linkd 更新本地设置，并通过 `policy.updated` 增量通知在线手机；`shareSummary` 关闭时同时清除电脑快照与事件日志中已有摘要，手机收到后清空对应摘要（协议见 [05 §5.6](05-protocol-api.md)）。

### 3.2 配对与命令行（M1 基线，v0.4 起作为诊断/备用入口）

- `agentbell-dsh pair`：启动或连接 linkd，创建 5 分钟、一次性的配对会话；终端打印二维码（`agentbell://pair?...`，含 LAN 地址/证书指纹与 BLE 开关）与 8 位手动码。关闭终端窗口不会结束配对，等待手机在有效期内认领。
- SSH 或窄终端无法完整显示二维码时，打印高亮的手动码与配对页面地址；手动码走 SPAKE2，不把配对 secret 暴露在局域网明文里。
- `agentbell-dsh status`：显示 linkd 是否运行、配对设备数、最近提交/同步时间、事件日志尾部 `host_seq`、在线链路（LAN / BLE），不显示令牌。
- `agentbell-dsh doctor`：检查 DSH 版本、插件订阅是否加载、IPC 连通性、本机事件日志可写、证书与 BLE 外设可用性、端口占用；输出不含令牌与摘要。
- `agentbell-dsh devices`：列出已配对设备（名称、平台、配对时间、最后确认游标），不输出令牌与配对材料。
- `agentbell-dsh unpair <device_id|--all>`：由电脑侧清除该设备的记录、令牌哈希、游标与配对材料，并立即关闭其在线连接（LAN Close `4003` / BLE 断开，手机按 `TOKEN_REVOKED` 清除本机令牌与游标）；不删除 DSH 数据。
- 若 M1 验证 `ctx.commands` 能安全承载交互，再增加 DSH 内 `/agentbell pair` 快捷入口；配对协议不变。**v0.4 已改用下方 3.3 的可视化入口作为主路径。**

### 3.3 可视化「手机连接」（v0.4 主路径）

- **入口**：DSH 会话窗口右上角工具栏，client 通过 `conversation.session.header.utilities` slot 注册 `id: agentbell-connect`、`order: 35`、`label: AgentBell 手机连接` 的按钮；点击弹出同源模态框。
- **同源 API**：Host 通过 `ctx.webServer.register({ kind: 'exact', path, handler })` 注册 `/agentbell/api/overview`（GET）、`/agentbell/api/refresh`（POST）、`/agentbell/api/revoke`（POST）。接口只返回主机名/ID、配对窗口公开信息、由 `qrcode-generator` 生成的二维码 data URL 与已绑定设备列表；**不返回 pairing secret**，请求体上限 4 KiB，响应 `cache-control: no-store`。
- **配对窗口**：弹窗打开/刷新时复用尚未过期的 pending pairing（留 2.5 s 安全余量），否则调用 linkd IPC `pair.create` 新开 5 分钟窗口；弹窗展示倒计时、电脑名、局域网地址与证书短指纹。
- **设备管理**：设备列表来自 linkd IPC `devices` 与 status.online；`revoke` 调用 `unpair`（设备记录软删除，旧令牌立即失效并断开在线连接），需二次点击确认；列表隐藏已吊销设备。
- **错误与降级**：linkd 未就绪时显示可重试的中文提示；配对窗口创建失败时保留主机信息并显示 `invite_error`；不输出堆栈、内部路径或密钥。
- **加载边界**：bundle 同时包含 Host 入口（`index.js`）与浏览器模块 `client.js`（`window.__ModuleLoader__.load`）；新路由与按钮需 DSH 重新加载该 bundle 后生效。未加载时不影响已配对手机继续同步。

## 4. 会话投影

### 4.1 投影数据

归约器为每个纳入范围的会话维护状态：

```ts
interface ActiveTurn {
  turn: number;
  startedAt: string;            // 对应 turn/start 的 SessionEvent.time
  step: number;
  toolCalls: number;
  currentTool?: string;         // 仅工具名，≤ 48 字符
  lastActivity: string;         // 固定短语，≤ 80 字符
  summaryCandidate?: string;    // 仅 shareSummary=true 时提取
}

interface SessionProjection {
  sessionId: string;
  agent: "dsh";
  origin: "user" | "derived";
  parentSessionId: string | null;
  title: string;                // ≤ 120 字符
  activeTurns: Map<number, ActiveTurn>;
  lastTurn?: {
    turn: number;
    result: "completed" | "failed" | "cancelled" | "aborted";
    sourceReason: TurnEndReason["kind"];
    startedAt: string | null;
    occurredAt: string;
    durationMs: number | null;
    summary?: string;           // 仅 shareSummary=true 时存在
  };
  lastMeaningfulReason?: TurnEndReason;   // 不含 forked，用于派生 state
  firstEventAt?: string;
  lastActivityAt?: string;
  createdAt: string;
}
```

- 一轮可以有多个未闭合的 turn（例如排队的 follow-up）。投影用 `activeTurns` 跟踪，**所有 active turn 结束才会话离开 running**。
- 界面使用的 `turn` 取 active turn 中编号最大者；没有 active turn 时取最近一次结束的 turn；再没有则为 0。
- `SessionView.started_at` 取当前 active turn（编号最大者）的开始时间；无 active turn 时取最近一次有意义结束轮次的开始时间；都没有则 `null`。
- `SessionView.activity`：有 active turn 时取编号最大者的 `{text, step, tool_calls}`；无 active turn 时为 `null`。
- `lastTurn` 记录最近一次**面向用户**的结束（`forked` 不覆盖它）；每次非 `forked` 结束都会生成一条独立 `TurnRecord`。

### 4.2 事件归约

| DSH 事件 | 投影动作 | 对外结果 |
|---|---|---|
| `turn/start {turn}` | 写入 `activeTurns[turn]`，`startedAt = event.time`，步骤 0、工具 0；活动「开始本轮」；记录 `lastActivityAt`。 | 立即提交新的 `session.upsert`。 |
| `step/start {turn, step}` | 更新对应 active turn 的 `step`（首个 step 记为 1 或按 DSH 值，不自行加一）与活动「等待模型返回」。 | 节流后 `session.upsert`。 |
| `step/end {turn, step}` | 不产生新的结束语义；保留最近活动。 | 默认不发；需要时随下一次 upsert 合并。 |
| `user/message` | 若尚无标题，记录首条用户消息的纯文本候选；不改变轮次状态。 | 不单独发；标题确定后随 upsert 下发。 |
| `assistant/message` | 若 `turn` 属于 active turn，更新活动「模型已回复」；若为最终消息且 `shareSummary=true`，提取纯文本候选。`interrupted` 仅记录。 | 节流后 `session.upsert`；**不携带摘要**。 |
| `tool/call {turn, step, name}` | 更新 `currentTool = sanitizeToolName(name)`、`toolCalls += 1`、活动「正在调用工具 {name}」；忽略 `arguments`。 | 节流后 `session.upsert`。 |
| `tool/result {turn, step, error?}` | 清除 `currentTool`；有 `error` 时活动「工具返回错误」，否则「工具已完成」；忽略 `message` 与错误详情。 | 节流后 `session.upsert`。 |
| `turn/end {turn, reason}` | 按第 5 节映射；从 `activeTurns` 移除该 turn；非 `forked` 时生成结束记录并覆盖 `lastTurn`；更新 `lastMeaningfulReason` 与 `lastActivityAt`。 | 同一事务内先 `session.upsert`，再 `turn.ended`（`forked` 仅 upsert）。 |
| `api-session/status` | 仅作初始对账，不结束轮次、不改变结果。 | 不单独发。 |
| `api-session/removed`（M1 确认后启用） | 删除该会话投影；未闭合轮次不生成记录。 | `session.removed`；保留已发出的结束记录。 |

补充规则：

- 未知事件类型忽略，不报错，不推断结束。
- 已知事件的必要字段缺失或类型不符：不生成 `turn.ended`；不猜测结果；保留该会话上一个已确认状态并记录脱敏诊断。若之前没有可确认状态，则不对外发布该会话的投影，直到收到完整事件。
- `session/event` 是每条已提交事件触发一次；`event.seq` 重复、回退或乱序时按会话内 `source_seq` 丢弃重复项；若同一 `(session, turn)` 已生成结束记录，不再生成第二条。

### 4.3 标题、摘要与活动文案

**标题**（≤ 120 字符，优先取稳定来源，避免每轮变化）：

1. DSH 提供的会话显示标题（M1 确认接口后启用）。
2. 首条 `user/message` 的纯文本前 48 个 Unicode 字符（M1 确认结构后启用）。
3. `DSH 会话`。

标题去掉控制字符、Markdown 标记与多余空白，以 Unicode 字符截断。标题更新来源在 M1 确认；未确认前不主动改写已确定的标题。

**摘要**（默认关闭，≤ 160 字符）：

- 仅当 `shareSummary=true` 且收到该轮合法的 `turn/end` 时生成，取自该轮**最后一条** `assistant/message`。
- 只取文本内容块，按顺序拼接；**整段丢弃围栏代码块与行内代码**，去掉 HTML 标签、图片与链接 URL（链接只保留可读文字）、Markdown 强调符号、控制字符，空白折叠为单空格。
- 不包含 `stream`、`thinking` / reasoning、工具调用块、工具输出、用户输入、文件路径或错误堆栈。
- 若最终消息没有可用文本块（例如只有工具调用），摘要为 `null`，不回退到更早消息。
- 不额外延迟等待「最终摘要消息」：`turn/end` 到达时，取当时已归约的最后一条助手文本。若 M1 证明文本与 `turn/end` 的到达顺序存在异步，按 04 契约测试结论调整，但不得把 `turn/end` 本身延后或猜测。
- `shareSummary=false` 时，快照、增量、事件日志与 `turn.ended` 一律不出现摘要字段（`summary: null` 或省略由协议定义，取 [05](05-protocol-api.md) 的 `null`）。

**活动文案**只用固定短语：`开始本轮`、`等待模型返回`、`模型已回复`、`正在调用工具 {name}`、`工具已完成`、`工具返回错误`、`结束本轮`。`name` 清洗控制字符与换行、截取 48 字符；最终文案总长 ≤ 80 字符。工具名不是命令，不含参数。

### 4.4 顶层与派生会话

- 默认纳入：`SessionHeader.parentSession` 为空且 `origin !== "subagent"` 的顶层会话，输出 `origin = "user"`。
- `origin === "subagent"` 的会话**永不**进入手机投影或通知链路，无论 `includeDerivedSessions` 取值；父会话是否运行只由父会话自己的事件决定。
- `side` / `rewind` 派生会话在 `includeDerivedSessions=false`（默认）时折叠：不单独显示、不单独通知，其 `turn/end` 不生成结束记录。
- 开启 `includeDerivedSessions=true` 时，`side` / `rewind` 作为独立会话输出，`origin = "derived"`，`parent_session_id` 指向父会话（若存在）；仍只以它们自己的 `turn/end` 判定结束。
- 没有 `parentSession` 但 `origin` 为 `side` / `rewind` 的会话同样遵循上述开关。
- 会话移除时：若 M1 确认 `api-session/removed` 对应删除或归档，则输出 `session.removed`；仅清投影，不删除历史结束记录。

## 5. 结束结果映射

`TurnEndReason` 先映射为协议的四种结果，再决定手机能否提醒：

| DSH `reason.kind` | 协议 `result` | 手机结果文案 | `notify_on_aborted` | 收件箱 | 说明 |
|---|---|---|---|---|---|
| `completed` | `completed` | 本轮已完成 | 不适用 | 写入 | 正常完成。 |
| `error` | `failed` | 本轮出错 | 不适用 | 写入 | 只传结果，不传 `LlmFailure` 详情。 |
| `blocked` | `failed` | 本轮出错 | 不适用 | 写入 | 需要人工介入；会话状态记为 `waiting_input`。 |
| `max-tokens` | `failed` | 本轮出错 | 不适用 | 写入 | 达到输出上限。 |
| `interrupted` | `cancelled` | 本轮已取消 | 不适用 | 写入 | 系统或外部中断。 |
| `aborted` | `aborted` | 本轮已中止 | `false` 时手机不提醒；`true` 时仍需手机允许 | 写入 | 用户主动停止或运行环境取消；把 `reason` 进一步细分留给诊断，不改变协议结果。 |
| `forked` | 不生成记录 | — | 不适用 | 不写入 | 只更新内部投影与必要 upsert，不覆盖 `lastTurn`。 |

- 结果结论由电脑端根据**真实 `turn/end`** 得出；`notify_on_aborted=false` 只限制手机提醒，不阻止记录进入收件箱。
- `turn/end` 缺少可识别 `reason`、字段类型异常或出现未知的未来 `kind`：不生成记录、不通知；会话保持上一个已确认状态，记录脱敏诊断并计入降级健康状态。
- `assistant/message.interrupted=true` 但未收到 `turn/end`：不结束、不生成记录。
- `occurred_at` 取该 `SessionEvent.time`（DSH 持久化的发生时间）；`started_at` 取同轮 `turn/start` 的 `time`；`duration_ms = occurred_at - started_at`，缺失或为负时置 `null`。不使用电脑墙钟观察时间替代发生时间。
- 电脑时钟与手机时钟不必一致：手机依据 `hello.ok.server_time` / `pong.host_time` 校正后判断 120 秒新鲜度与时间显示（[05 §6](05-protocol-api.md)）。
- 同一会话仍有其他 active turn 时，本次 `turn/end` 仍生成自己的结束记录；`session.state` 仍为 `running`，直到最后一个 active turn 结束。

## 6. 身份、幂等与本地事件日志

### 6.1 标识

- `host_id` 由 linkd 在首次启动时生成（`host_` + 16 位小写十六进制），随本机数据持久化；重装/清空本机数据才会改变。
- `epoch` 为正整数，首次创建或本机数据重置时更新并持久化；正常重启、升级不改变。
- `host_seq` 由 linkd 在本地 SQLite 事务内分配，递增且持久化；`session.upsert`、`session.removed`、`turn.ended`、`policy.updated` 每次各占一个 `seq`。
- `event_id = notification_id = sha256("agb:v1:" + host_id + ":" + session_id + ":" + turn)` 的前 32 位小写十六进制。`(host_id, session_id, turn)` 唯一；同一轮无论重放几次都只有一条结束记录。
- `source_seq` 仅作为可选诊断字段随事件记录，不参与跨会话排序。`source = { agent: "dsh", session_seq: event.seq, kind: event.type }` 可在诊断中查看，不保证在协议中传输（如传输则不得含正文）。

### 6.2 本机存储与事件日志

- linkd 以 SQLite（WAL）保存：主机身份（`host_id` / `epoch` / `host_seq`）、会话投影、增量事件日志、每台设备的确认游标、配对材料与令牌哈希、配置。具体驱动随 M1 的 Rust 工具链锁定。
- 每一个对外事件与它的 `host_seq` 在同一事务提交；提交后才通知在线手机会话；快照从已提交投影生成，`head_seq` 包含生成快照前的全部事件。
- 事件日志保留最近 **2,000 条**增量或 **7 天**（任一先到即清理）。清理后，设备游标低于最小保留 `seq - 1` 时，链路握手返回 `resync`（`CURSOR_TOO_OLD`），由手机拉取快照。
- 设备 `ack` 只更新其确认游标，用于诊断与重连补发，不作为删除事件日志的条件；日志不按设备分别无限增长。
- 快照上限：`sessions` 最近活跃 100 条（运行中优先，必含全部 active；仅包含纳入范围的会话）；`turns` 最近 200 条，按 `seq` 升序；不删除手机端更早收件箱记录。
- 本机存储清理或 `epoch` 变化后，手机游标全部失效并走快照；旧 `epoch` 的消息一律丢弃。

### 6.3 提交路径与 outbox 语义

插件在 `session/event` 中同步完成纯内存归约，**不执行网络、磁盘或 BLE 操作**；随后把待提交的归一化操作放入有界异步队列，由 IPC worker 交给 linkd。linkd 分配 `host_seq` 并落库后返回提交结果。

- IPC 失败、linkd 重启中或超时：worker 退避重试（250ms 起，×2，上限 10 秒，带抖动）；不阻塞 DSH。
- 已提交给 linkd 但 DSH 未收到返回的操作可能重复提交；linkd 依据操作携带的 `(session_id, kind, identity)`（例如结束记录使用 `(session_id, turn)`）去重，不分配第二个 `host_seq`。
- 未提交到 linkd 就随 DSH 与插件一同崩溃的事件，只有 M1 确认 DSH 持久化回放可用时才能恢复；否则不生成记录，也不从「DSH 现在空闲」推断完成。
- 插件不直接写 SQLite，也不与手机建立连接；LAN / BLE / 配对全由 linkd 负责。

## 7. 启动、重连与异常恢复

### 7.1 插件 / 连接器启动

1. 读取配置与凭据；无配对设备时仍启动 linkd，但不广播配对码（除非用户执行 `pair`）。
2. linkd 恢复 `host_id`、`epoch`、`host_seq`、投影、事件日志与已配对设备。
3. 插件确认 IPC 可用，订阅 `session/event`、`session/created`；枚举当前会话：先读 `ctx.sessions.list()`，为空时回退到 `ctx.get('sessionQuery').listSessions()`（取前 100 条 header 并按第 4.4 节筛选），随后提交初始 upsert。
4. 对上述前 100 个会话，若 `sessionQuery.listEvents` 与 `readEvent` 可用：读取每个会话的轻量事件列表，找到最新的 `turn/start` / `turn/end` 边界；边界是 `turn/start` 时再用 `readEvent` 取该事件并把合成 `turn/start` 注入 backlog 最前面，使连接时仍处于活动状态的轮次显示为 `running`。已完成会话不注入结束记录。
5. 启动枚举与新事件竞争时，以 `(session_id, source_seq)` 和事件时间归并；不得因为启动顺序把正在运行的轮次标为 idle。`api-session/status` 仍只作对账提示，不单独产生完成记录。
6. 启动时无法确认活动轮次的会话不发送猜测的 `idle` / `error`；linkd 中已有的结束记录不因重启丢失。若 linkd 中没有该会话，枚举到的会话（含已完成会话）会以 header 初始 upsert 进入投影，以支持历史查看。

### 7.2 插件未运行期间结束的轮次

- 若 M1 确认 DSH 提供持久化事件回放接口，插件加载后可按 `source_seq` 回放未观察的 `turn/end`。回放得到的结束记录照常进入事件日志；`occurred_at` 仍是原始 `SessionEvent.time`，手机按新鲜度决定是否提醒（超过 120 秒只入收件箱、不提醒）。
- 若无法回放，插件未运行或电脑关机期间发生的结束**不会**产生推送或收件箱记录；重启后快照只反映 DSH 当前状态，不虚构完成记录。
- 插件已经提交给 linkd 的 `turn.ended` 不依赖 DSH 继续保持运行；DSH 退出后它仍在事件日志中，等待手机连接。

### 7.3 DSH 进程重启或插件热重载

- 已有 active turn 若在重启后拿不到 `turn/end`，不生成完成记录；投影保留「上一已确认状态」，直到合法事件或会话移除更新它。
- 若启动枚举能确认该会话仍在运行（M1 验证 `api-session/status` 与 `ctx.sessions` 语义），可维持 `running` 并等待下一次 `turn/end`；无法确认时不伪造完成，也不把未知当 idle 通知。
- 插件局部状态丢失但 linkd 仍在：linkd 的投影是当前已知状态；插件重新枚举后以新事件对齐。已写入 linkd 的结束记录不重复生成。
- 热重载后同一 turn 的重复 `turn/end` 由 `(session_id, turn)` 去重。

### 7.4 事件处理失败与降级

- 归约失败：捕获异常，记录脱敏诊断（事件类型、会话 ID 短哈希、错误分类，不含正文），跳过该事件；不把异常转换为结束记录。
- 连续失败达到阈值（建议 5 次/10 分钟）时，linkd 通过诊断接口暴露 `degraded`，手机诊断页可见；仍继续监听。
- 未知事件类型静默忽略；未知结束原因不结束、不通知。
- `session.removed` 若 M1 未能可靠确认，则仅在投影清理周期达到上限时输出移除；不根据链路断开删除会话。

## 8. 与本地链路的对接

### 8.1 快照与增量

- 连接器通道遵循 [05](05-protocol-api.md)：手机 `hello` → `hello.ok`（含 `epoch`、`head_seq`、`policy`）→ 游标有效时按 `host_seq` 补发增量；游标缺失/过期/不符时发 `resync`，手机拉取 `snapshot.begin/chunks/end`。
- `session.upsert`、`session.removed`、`turn.ended` 的字段以 [05 §5](05-protocol-api.md) 为准。linkd 在投影提交后生成这些消息；DSH 来源序号只放诊断字段。
- `turn/end` 触发的 `session.upsert` 与 `turn.ended` 在**同一个本地事务**写入并依次分配 `host_seq`：先 `session.upsert`，后 `turn.ended`。快照 `head_seq` 会同时覆盖二者。
- `shareSummary` 关闭时，linkd 先清空事件日志与投影中已有摘要，再提交 `policy.updated`；手机在收到后清空该主机各结束记录的摘要（保留记录）。
- 进度类 `session.upsert` 按会话最多 1 条/秒合并，状态迁移（开始运行、等待输入、出错、idle）立即提交；`turn.ended` 不节流、不合并。

### 8.2 链路与通知的关系

- linkd 不知道手机的通知开关、静音与静音时段；它只维护事件日志与当前的 `policy { notify_on_aborted, share_summary }`，由手机本地决定是否提醒。
- 手机不在线时事件保留在日志中；手机重连后按游标补齐。链路层断开、BLE 在后台被系统回收、电脑睡眠都**不是**结束信号。
- 电脑端不主动发送「提醒」或「请通知」消息；`turn.ended` 是唯一提醒候选来源。

### 8.3 示例

`turn.ended` 的 `record`（外层 `seq` / `epoch` 与信封由 linkd 填入；这里是字段示意）：

```json
{
  "event_id": "c4d9e2b7a1f04e388f6c2b5d7a901e3f",
  "host_id": "host_9f3a6c1e2b7d4a80",
  "session_id": "ses_3a7f",
  "session_title": "修复登录接口的超时问题",
  "agent": "dsh",
  "turn": 42,
  "result": "completed",
  "occurred_at": "2026-12-16T02:31:08.412Z",
  "duration_ms": 93412,
  "summary": null
}
```

- 该 `event_id` 是按第 6.1 节公式对占位 ID 计算后的示意值；实现时统一由 linkd 生成。
- `occurred_at` 来自 DSH 事件时间；`duration_ms` 为 `occurred_at - turn/start.time`。

## 9. 与手机状态的对应

| DSH 事实 | 手机会话投影 / 通知 |
|---|---|
| `turn/start`，active 集合非空 | `state = running`；`turn` 取 active 中最大编号；`started_at` 为该轮开始时间；`activity` 取该轮最新归约。 |
| 非 `forked` 的 `turn/end`，仍有其他 active | `state = running`；照常产生一条结束记录并按手机规则决定是否提醒。 |
| 最后一个 active 以 `completed` 结束 | `state = idle`；`turn.ended` 产生 `completed` 记录。 |
| 最后一个 active 以 `blocked` 结束 | `state = waiting_input`；`turn.ended` 产生 `failed` 记录。 |
| 最后一个 active 以 `error` 结束 | `state = error`；`turn.ended` 产生 `failed` 记录。 |
| 最后一个 active 以 `interrupted` 结束 | `state = idle`；`turn.ended` 产生 `cancelled` 记录。 |
| 最后一个 active 以 `aborted` 结束 | `state = idle`；`turn.ended` 产生 `aborted` 记录，默认不提醒。 |
| `forked` | 不产生结束记录、不覆盖 `lastTurn`；只更新投影（active 移除并按状态规则重算）。 |
| 子代理结束 | 完全忽略；父会话由自己的事件决定。 |
| `side` / `rewind` 结束且未开启派生会话 | 忽略，不产生记录。 |
| 仅有 `api-session/status(false)`、长时间无事件、链路断开 | 不产生结束记录；会话状态不自动变为 idle。 |
| `session.removed` | 移除会话投影；收件箱历史保留。 |
| `policy.updated` | 更新手机保存的电脑策略；关闭摘要时清除该主机历史摘要。 |

## 10. M1 验证清单与契约测试

开工首周必须用真实 DSH 插件与真实 linkd 完成以下验证，并把事件序列固化为夹具：

| 编号 | 验证项 | 通过标准 |
|---|---|---|
| D-01 | bundle 安装到 `0.3.0-rc.2` 并接收 `session/event` | 真实会话事件触发投影与 `host_seq` 提交，不写 DSH 会话日志。 |
| D-02 | `AssistantMessage` 纯文本块字段与代码剥离 | 只取文本块，围栏代码/行内代码/链接 URL 被移除；截断至 160 字符。 |
| D-03 | 标题来源与更新入口 | 确认显示标题或首条用户消息结构；否则固定使用 `DSH 会话` 回退。 |
| D-04 | 持久化事件回放能力 | 明确能否读取插件未运行期间的 `turn/end`；不能则记录限制并保持不补发。 |
| D-05 | 插件生命周期 | DSH 退出、热重载、插件禁用/启用后不产生重复或虚假结束；linkd 数据不丢。 |
| D-06 | 多轮与 follow-up | 多轮各自产生结束记录；running 区间内多次 follow-up 不被误判为结束；并发的 active turn 各自收束。 |
| D-07 | 子代理与派生会话 | 子代理不产生投影/通知；`side` / `rewind` 按 `includeDerivedSessions` 处理；父轮完成才通知父会话。 |
| D-08 | DSH 进程外网络与 IPC | linkd 不可达/重启时 DSH 正常运行；IPC 恢复后补交队列事件，不重复结束记录。 |
| D-09 | 会话移除与状态对账 | 确认 `api-session/removed`、`ctx.sessions.list()`、`ctx.get('sessionQuery')`、`api-session/status` 的实际语义；Desktop `0.3.0-rc.2` 已观察到 `ctx.sessions.list()` 为空而 `sessionQuery.listSessions()` 返回 295 条，插件用其兜底并 hydrate 最新未闭合 `turn/start`；启动枚举不把运行中误标 idle。 |
| D-10 | 策略更新 | `shareSummary` 从开改关后，电脑事件日志/快照不再含摘要，手机收到 `policy.updated` 后清空该主机摘要。 |

自动化契约夹具至少覆盖：

1. 单轮 `completed`：含工具调用、多步骤、最终有纯文本；结束记录结果为 `completed`，摘要只在开启时存在。
2. 三轮连续 `completed`：每轮独立 `event_id` 与结束记录。
3. `error`、`blocked`、`max-tokens` 各产生 `failed`；`interrupted` 产生 `cancelled`；载荷不含错误详情或工具输出。
4. `aborted`：生成 `aborted` 记录；`notify_on_aborted=false` 时手机不提醒但入收件箱，设为 `true` 且手机允许时可提醒。
5. `forked`：不产生 `TurnEvent`、不覆盖 `lastTurn`，但正确移除 active turn。
6. 子代理结束被忽略；`side` / `rewind` 在默认关闭时被忽略，开启时作为 `origin = "derived"` 独立处理。
7. 收到 `api-session/status(false)` 但没有 `turn/end` → 不产生结束记录。
8. 长时间无事件 → 不产生结束记录。
9. 同一事件重放、重连后重复发送、乱序发送 → 一条结束记录、一个 `event_id`。
10. 同一会话两个 active turn：一个结束不使 `state` 变 idle；两个结束各有记录；只有最后一个结束才按规则进入 idle / waiting_input / error。
11. 连接器重启且 DSH 中仍有未闭合 turn → 不虚构完成；恢复后状态为 running、unknown 或上次已确认状态，均可解释。
12. `turn/end` 缺字段/未知 `reason` → 无记录、无通知、不猜测状态，诊断记录有错误分类。
13. 摘要关闭时任何快照/增量/日志都不含摘要；开启后仅取最终助手纯文本、去掉代码与 URL、≤160 字符；最终消息无文本则摘要为 `null`。
14. 顶层会话识别：`parentSession`、`origin=subagent/side/rewind` 的组合符合第 4.4 节。
15. 结束事务顺序：先 `session.upsert` 后 `turn.ended`，`head_seq` 覆盖二者；快照应用后合并增量不重复。
16. `policy.updated`：`shareSummary` 关闭后电脑快照摘要清空，手机摘要清空；`notify_on_aborted` 变化只改变后续提醒资格。

## 11. 兼容与升级

- bundle 声明 `engines.dsh` 兼容范围；升级 DSH 前先运行契约夹具。
- linkd 不依赖 DSH 私有运行时类型，只消费插件提交的归一化事件；协议版本由 `hello` 的 `v` 协商。
- DSH 若修改 `session/event`、`turn/end` 或 `SessionHeader` 语义，优先依据 M1 验证结论更新本文档与夹具，再改实现。
- 其他 Agent 适配器不复用 DSH 私有字段，只实现统一转换层：事件观察 → 会话投影 → 本机事件日志 → 同一套 LAN/BLE 协议；接入契约见 [06 §8](06-test-plan-roadmap.md)。
