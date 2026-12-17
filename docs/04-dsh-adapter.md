# 04 · DSH 适配器设计

> 版本：v0.5 · 2026-12-17  
> 适用：DSH（DeepSeek Harness）`0.3.0-rc.2` 上核对过的只读接口；DSH 处于 RC 阶段，升级时先跑事件夹具与契约测试  
> 关联：[需求](01-requirements.md) · [架构](02-architecture.md) · [协议](05-protocol-api.md)

## 1. 范围与原则

首版适配器是运行在 DSH 内的本机插件（`connectors/dsh`，bundle 包名 `@agentbell/dsh-bundle`），以及同仓库的用户级进程 `agentbell-linkd`（`services/linkd`）。它部署在运行 Agent 的电脑上，直接向已配对手机提供状态，不经过云端或中继。

- 只读观察 DSH 已提交事件，维护手机需要的会话投影。
- 以持久化事件 `turn/end` 作为本轮结束的唯一权威信号。
- 不写 DSH 会话日志，不修改会话，不接收远程控制命令；手机不能操作电脑上的 Agent。
- 不向手机发送用户输入全文、推理、工具参数、工具输出、代码或完整工作目录。
- 摘要默认关闭；开启后也只发送最终助手消息的纯文本文本框，去掉代码与链接地址并截断至 160 字符。手机 v0.5 不展示摘要，通知正文永远只有结果与会话标题。
- 当前交付链路为 **LAN（TLS 1.3 + 证书指纹固定 + WSS）**；BLE、mDNS 与公网中继均未实现。

## 2. 已验证的 DSH 接口

以下事实来自对本机运行中 DSH（`0.3.0-rc.2`）的只读检查与源码核对：

| 接口 / 类型 | 验证到的事实 | 在适配器中的用途 |
|---|---|---|
| `session/event` | `(session: Session, event: SessionEvent) => void`；事件在提交后触发；监听器抛错不影响已提交日志。 | 唯一事件入口。 |
| `SessionEvent` | 信封 `{ type, seq, time, data }`，`seq` 在会话内单调递增。 | 生成 `source_seq`、幂等辅助与发生时间。 |
| `turn/start` | `data: { turn }`。 | 记录进行中的轮次。 |
| `turn/end` | `data: { turn, reason: TurnEndReason }`。 | 结束判定与结果映射的唯一来源。 |
| `step/start`, `step/end` | `data: { turn, step }`。 | 可选的步骤计数；v0.5 首页不展示。 |
| `assistant/message` | `data: { turn, step, message, stream, interrupted? }`。 | 可选摘要来源；`interrupted` 不单独判定结束。 |
| `tool/call` | 含 `turn, step, callId, name, arguments`。 | 仅投影工具名与活动状态；**不读取或转发 `arguments`**。 |
| `tool/result` | 含 `turn, step, message, error?`。 | 仅更新活动状态；**不读取输出或错误详情**。 |
| `user/message` | 事件类型存在。 | 标题回退候选；不转发正文。 |
| `TurnEndReason` | `kind`: `completed` / `aborted` / `blocked` / `error` / `max-tokens` / `interrupted` / `forked`；`error` 带内部失败详情。 | 结果映射；详情不离开电脑。 |
| `SessionHeader` | 含 `id`、`cwd?`、`parentSession?`、`origin?`、`delegationDepth?`、`agentPreset?`。 | 区分顶层会话与派生会话。 |
| `session/created` | `(session: Session) => void`。 | 发现后续创建的新会话并登记初始投影。 |
| `api-session/removed` | `(sessionId) => void`。 | 从手机板移除被删除会话。 |
| `ctx.sessions` | 可选服务，提供 `list()`、`get(id)` 等。运行中 `list()` 可能为空，不代表没有持久化会话。 | 启动时优先枚举；为空时用 `sessionQuery` 兜底。 |
| `ctx.get('sessionQuery')` | 可选服务；`listSessions(signal?)` 返回 newest-first 的 `{ header, live, persisted? }`；`listEvents(sessionId)` 返回 `{ type, seq, time, surface }`；`readEvent({ sessionId, seq, before, after })` 返回完整事件。 | 启动枚举与未闭合轮次 hydration；不是结束信号。 |

明确**不可**作为结束判定：`agent/status`、`agent/turn-stopping`、`whenIdle()`、`api-session/status(false)`、长时间无新事件、链路断开或电脑休眠。

## 3. 组件、进程与数据流

```text
DSH Desktop
 ├─ 会话日志 / 事件总线（唯一事实来源）
 ├─ agentbell 插件（connectors/dsh）
 │    ├─ reducer.ts        事件 → 投影操作
 │    ├─ bridge.ts         有界队列、重试、IPC 提交
 │    ├─ daemon.ts         拉起 / 查询 linkd、IPC 请求分发
 │    ├─ pairing-ui.ts     同源配对 API 与会话窗口入口客户端
 │    └─ host.ts / config.ts / ipc.ts
 └─ DSH Web UI
      └─ 会话窗口右上角「手机连接」弹窗（packages/dsh-bundle 分发）

agentbell-linkd（services/linkd，Node 进程）
 ├─ SQLite 事件日志与投影（node:sqlite）
 ├─ 配对窗口、设备令牌哈希、吊销
 ├─ 自签证书 + TLS 1.3 + WSS（LAN）
 └─ 快照 / 增量 / ack / policy.updated
```

- **插件**只做四件事：监听事件；把事件归约为统一投影操作；对未闭合轮次做启动 hydration；通过本机 IPC 提交给 linkd。它不持有 TLS 证书或设备令牌。
- **linkd** 由插件按需拉起/复用（默认端口 47820，被占用时顺延），随插件卸载停止。负责落库、分配 `host_seq`、维护连接、配对与快照。
- **IPC** 使用本机用户域通道（Unix domain socket；默认数据目录），不监听 LAN；LAN 外只有 WSS 端口。
- **失败隔离**：提交采用有界异步队列，IPC 失败不阻塞 DSH；插件重试并在需要时重新拉起 linkd，linkd 通过 `(session_id, kind, identity)` 去重。
- **权限现状**：当前 Node linkd 为按需启动，不是系统守护进程；DSH 退出后不会长期保留 linkd（Android 后台守候仅指手机侧保持既有连接）。

### 3.1 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `shareSummary` | `false` | 是否在结束记录中附 160 字符助手纯文本摘要。关闭时电脑端清理已有摘要。手机不展示；不影响通知正文。 |
| `notifyOnAborted` | `false` | 是否允许手机对 `aborted` 结果发出通知；仍需手机端「需要人工介入」开启。 |
| `includeDerivedSessions` | `false` | `subagent` 始终折叠；是否额外显示 `side` / `rewind` 派生会话。 |

- 当前不暴露 `bleEnabled`、`lanEnabled`、`listenPort` 等完整配置入口：均为当前 LAN-only 实现的内部默认值，配对 UI 只消费 linkd 状态。
- 没有中继地址或云端凭据；没有“静音”“仅聚焦会话”等旧偏好。

### 3.2 事件归约

- **结束映射**：`turn/end.reason.kind` → 协议结果：
  | DSH kind | 协议 `result` | 手机列表 | 手机通知 |
  |---|---|---|---|
  | `completed` | `completed` | 已完成 | 「已完成」（需开启「已完成」） |
  | `blocked` | `failed` | 需要人工介入 | 「需要人工介入」（需开启「需要人工介入」） |
  | `error` / `max-tokens` | `failed` | 需要人工介入（状态 `error`） | 同上 |
  | `aborted` | `aborted` | 进入已完成分组的「已中止」（非已完成状态） | 仅电脑策略与手机开关**同时**允许时提醒「需要人工介入」 |
  | `interrupted` | `cancelled` | 需要人工介入（最近轮未完成） | 不通知 |
  | `forked` | 不生成结束记录 | 更新会话状态，不提醒 | 不通知 |
- **三态投影**：会话 `state` 由 DSH 状态与最近结束原因得出；`waiting_input` 与 `error` 是「需要人工介入」的两个来源。explain 行见 [03](03-ui-ux-design.md)。
- **写入顺序**：`turn/end` 在同一事务内先写 `session.upsert` 再写 `turn.ended`，确保手机不会先收到结束再看到旧状态。
- **结束条数**：同一会话多轮各自独立记录，按轮次键去重；手机只展示最近 5 条已完成会话，但计数覆盖全部会话。

## 4. 启动枚举与 hydration

1. 先尝试 `ctx.sessions.list()`；为空时回退 `ctx.get('sessionQuery')?.listSessions()`，最多取前 100 条。
2. 对每个候选查找最新未闭合的 `turn/start`（通过 `listEvents` 定位边界，再用 `readEvent` 读取）。
3. 将「已结束轮次」的补全交给事件日志边界；对仍在运行的轮次把轮次开始事件注入内存 backlog，由归约器恢复运行态，**不伪造 `turn/end`**。
4. 恢复出的活动轮次只用于显示「进行中」，不产生本地通知。
5. 运行中若 `sessionQuery` 不可用，记录降级日志，不抛到 DSH 事件总线。

## 5. 在 DSH 内可视化配对

- 入口位于会话窗口右上角（slot `conversation.session.header.utilities`，按钮「手机连接」）。
- 插件启动时注册同源路由（由 `ctx.webServer` 承载）：

| 方法与路径 | 作用 | 返回 |
|---|---|---|
| `GET`（允许 `HEAD`）/ `agentbell/api/overview` | 确保 linkd 就绪，复用未过期的配对窗口；读取在线设备 | `{ ok, host:{name,host_id}, invite:{pairing_id,expires_at,host_name,lan_host,lan_port,fingerprint,qr_payload,qr_image} \| null, invite_error, devices:[{device_id,name,platform,app_version,created_at,last_seen_at,online}] }` |
| `POST /agentbell/api/refresh` | 丢弃缓存并新建配对窗口 | 同上结构 |
| `POST /agentbell/api/revoke` `{device_id}` | 调用 linkd 吊销设备并断开其连接 | 同上 + `removed` 数量 |

- 响应不返回设备令牌，也不应返回配对 secret；当前返回的 `invite` 含二维码载荷（配对窗口的公开内容本身），二维码载荷只代表 5 分钟有效的一次性窗口。
- 响应头：`cache-control: no-store`、`x-content-type-options: nosniff`、`content-type: application/json; charset=utf-8`；POST 请求体限制 4 KiB 且必须为 `application/json`。
- 设备列表在 linkd 查询后过滤掉已吊销设备，并按在线集合标注 `online`。
- 弹窗流程：显示二维码与剩余时间；过期可点「刷新二维码」；PC 名、LAN 地址和证书指纹后缀随二维码展示；设备可二次确认解除绑定；linkd 未就绪或刷新失败给出可读提示。
- 弹窗需要加载本地 bundle 并刷新 DSH 页面后生效；之后同步独立于弹窗是否打开。
- 当前没有独立 CLI 作为配对主入口；`agentbell-dsh` CLI/doctor 属于后续待办（现有 `packages/dsh-bundle` 为插件分发入口）。

## 6. 验证与限制

- 已通过：DSH 事件夹具 16 组归约测试、真实 linkd 的 LAN 端到端（配对 → `turn/end` → 三态更新 → 通知）、Android 真机连接（在事件桥接生效前曾出现 0 会话，后已修复）。
- 已知限制：
  - DSH 升级可能改变事件信封、服务名或 slot 名称；每次升级前先重跑夹具与弹窗冒烟。
  - 标题更新事件尚未单独订阅；会话标题以创建/投影值为准，更新延迟到下次会话事件或重连快照。
  - 删除事件与 DSH 会话删除的精确时机仍需持续核对。
  - 当前仅 DSH 桌面端验证；DSH Web/CLI 运行环境未验证。
- 后续工作：补齐 `doctor`、多 Agent 适配器统一投影接口、DSH 真实事件流回归夹具、卸载清理。
