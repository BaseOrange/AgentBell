# 02 · 系统架构设计

> 版本：v0.5（Qoder 多 Agent 接入增补） · 2026-12-17  
> 状态：与当前仓库实现对齐（DSH + Qoder + Android + LAN）；BLE、mDNS、手机端 SQLite、iOS 构建与其他 Agent 为后续项  
> 关联：[需求](01-requirements.md) · [UI 设计](03-ui-ux-design.md) · [DSH 适配](04-dsh-adapter.md) · [Qoder 适配](08-qoder-adapter.md) · [协议](05-protocol-api.md) · [三态专题](07-focus-and-visual-pairing.md)

## 1. 目标与边界

1. **无账号、无云端、无中继**：手机和电脑只在同一局域网直连；数据不经过任何第三方服务，不做远程推送。
2. **三态首页**：手机只把会话收敛为「进行中 / 已完成 / 需要人工介入」三组，每行只有品牌标记、标题与一行状态说明；不做详情页、收件箱、活动流或摘要展示。
3. **真实结束信号**：DSH 电脑端只把持久化事件 `turn/end` 当作本轮结束依据；Qoder 只把 `Stop` / `StopFailure` / `SessionEnd` 生命周期 hook 当作结束依据；空闲、超时、断链、快照刷新和子代理事件都不推断完成。
4. **手机本地通知**：收到 `turn.ended` 后由手机判断权限、前后台、结果开关、策略与新鲜度，并生成仅含「已完成 / 需要人工介入 + 会话标题」的本地通知。
5. **省电与护屏**：纯黑 OLED 基线，事件驱动，无轮询；Android 前台可按用户设置保持屏幕常亮（默认开启，可关闭，仅页面可见时生效）；后台仅在用户显式开启 Android「后台守候（实验性）」时保留已建立的 LAN 连接。
6. **绑定在电脑应用内完成**：DSH 会话窗口右上角「手机连接」弹窗，或 Qoder 对话中的 `/agentbell-pair` / MCP `agentbell_pair` 工具显示二维码，手机扫码并确认；CLI 只保留为诊断与备用入口。
7. **可扩展与共享链路**：协议与 UI 不绑定 DSH 专有字段；DSH 与 Qoder 已各自有适配器，并共用同一个电脑端 linkd、配对设备与手机会话板；Workbuddy、opencode、Claude Code、Codex 继续只新增适配器与各自的可视化入口。

### 1.1 当前实现与规划

| 能力 | v0.5 状态 |
|---|---|
| DSH 插件、`agentbell-linkd`、LAN TLS + WSS、快照/增量/ack | 已实现并经单测与真机 LAN 验证 |
| 手机端三态会话板、设置、扫码/图片/粘贴配对、演示模式 | 已实现 |
| 本地系统通知与两结果开关 | 已实现；锁屏送达取决于连接与系统限制 |
| Android 后台守候（实验性前台服务） | 已实现，默认关闭；机型耗电与锁屏稳定性仍需实测 |
| DSH 会话窗口「手机连接」二维码弹窗与解绑 | 已实现并随 bundle 分发 |
| Qoder 插件（生命周期 hook、`/agentbell-pair`、MCP 配对工具与技能） | 已实现并复用同一 linkd 与配对设备 |
| 多 Agent 会话同屏（DSH + Qoder 按 `agent` 字段混合展示） | 已实现；单 host（一台电脑）边界内 |
| BLE / ABF / mDNS 自动发现 | 尚未实现；当前使用二维码里的 LAN 地址 + TLS 指纹 |
| 手机端 SQLite / Keychain / Keystore | 尚未实现；当前偏好与连接快照保存在 localStorage |
| iOS 构建、iOS 后台能力 | 规划中；尚无真机验证 |
| 其他 Agent 适配器 | Workbuddy、opencode、Claude Code、Codex 规划中，先逐个验证真实结束语义 |

## 2. 总体架构

```mermaid
flowchart LR
    subgraph PC["电脑 · 多 Agent 宿主（共用一个 linkd）"]
        DSH["DSH 会话日志与事件总线<br/>唯一事实来源"]
        PLUG["agentbell-dsh 插件<br/>观察事件 · 归约 · IPC 提交"]
        QAPP["Qoder 会话与生命周期 hooks<br/>Stop / StopFailure / SessionEnd"]
        QPLUG["agentbell-qoder 插件<br/>hook 归约 · 状态锁 · MCP 配对"]
        UI["DSH「手机连接」弹窗<br/>/agentbell/api/*"]
        QUI["Qoder /agentbell-pair<br/>MCP agentbell_pair"]
        LINKD["agentbell-linkd<br/>SQLite 事件日志 · 配对 · LAN TLS/WSS"]
        DSH --> PLUG
        QAPP --> QPLUG
        PLUG <-- "本机 IPC（Unix socket）" --> LINKD
        QPLUG <-- "本机 IPC（共享 host / ingest）" --> LINKD
        UI <--> LINKD
        QUI <--> QPLUG
    end

    subgraph PHONE["手机 · Tauri 2"]
        REACT["React UI<br/>三态会话板 · 设置 · 配对"]
        SYNC["TS 同步核心<br/>SyncClient · 通知资格 · localStorage"]
        RUST["Tauri Rust 壳<br/>证书指纹固定 WebSocket 客户端"]
        OS["系统本地通知"]
        REACT <--> SYNC
        SYNC <--> RUST
        SYNC --> OS
    end

    LINKD == "LAN：TLS 1.3 + 证书指纹固定 + WSS<br/>子协议 agentbell.v1" ==> RUST
```

### 2.1 分层职责

| 组件 | 位置 | 职责 |
|---|---|---|
| DSH 插件 | `connectors/dsh/src/plugin.ts`、`bridge.ts`、`reducer.ts`、`brands.ts` | 订阅 `session/event`、`session/created`、`api-session/removed`；将 DSH 事件归约为统一投影操作；从 `request/context` 的模型 / 提供方识别 `agent` 品牌 key；用 `sessionQuery` 兜底枚举并 hydrate 未闭合轮次与最新品牌事件；经本机 IPC（`ipcCall`）交给 linkd |
| DSH 可视化配对入口 | `connectors/dsh/src/pairing-ui.ts` + `packages/dsh-bundle` | 注册 host 路由 `/agentbell/api/overview`、`refresh`、`revoke` 与会话窗口按钮；展示二维码、倒计时、连接信息与设备列表 |
| Qoder 插件 | `connectors/qoder/src` + `connectors/qoder/agentbell-qoder` | 10 个生命周期 hook 入口调用 `applyQoderHook` 三态归约；状态文件 + 锁串行提交；按需启动或复用共享 linkd；提供 `agentbell_pair` / `agentbell_status` MCP 工具、`/agentbell-pair` 命令与技能；bundle 随插件分发 |
| linkd | `services/linkd` | SQLite 事件日志与 `host_seq`；配对窗口、令牌哈希与设备吊销；自签证书、TLS WSS、快照/增量/ack、在线连接管理；DSH 与 Qoder 写入同一事件流、共用同一配对窗口与设备 |
| 手机同步核心 | `apps/mobile/src/sync` | `SyncClient` 状态机（配对 → hello → 快照/增量 → ack）、断线重连、通知资格与本地通知、前台/后台切换、后台守候保持 |
| Rust 传输 | `apps/mobile/src-tauri/src/lib.rs` | Tauri 命令 `lan_connect` / `lan_send` / `lan_close`；TLS 1.3 自签证书 SHA-256 指纹固定；通过 `lan-event` 事件回传状态与帧 |
| 手机界面 | `apps/mobile/src/App.tsx`、`components`、`model.ts` | 三态分组与计数、设置、方向偏好、配对流程、演示模式；不展示详情、收件箱或活动流 |
| 后台守候 | `apps/mobile/src-tauri/plugins/standby`、`src/sync/standby.ts` | Android `specialUse` 前台服务与低干扰常驻通知；保持进程与已建立 WSS，不发起新连接或重试 |

### 2.2 信任边界

- DSH 插件只读观察事件，不写 DSH 会话日志，不接收远程控制命令。
- Qoder 插件只通过生命周期 hook 读取最小事件字段，不读取或写 Qoder 会话正文文件；它是 linkd 的另一个本机写入方，不新增远程入口。
- 两个 Agent 的配对二维码都来自同一个 linkd；Qoder 的 MCP 工具与命令只在本机对话中返回二维码，不保存设备令牌。
- linkd 只通过本机用户域 IPC 与插件通信；IPC 不作为 LAN 协议的一部分暴露。
- 手机在配对确认页核对电脑名、LAN 地址与证书指纹；之后每次 TLS 连接固定校验该指纹。
- 手机不接收完整对话、推理、工具参数/输出、错误详情或完整工作目录。协议中的可选摘要不进入三态首页或通知；摘要关闭时电脑端会清理已有摘要。

## 3. 组件设计

### 3.1 DSH 插件与归约器

- 事件入口：`session/event(session, event)`、`session/created(session)`、`api-session/removed(sessionId)`。
- 启动枚举：优先 `ctx.sessions.list()`；为空时回退 `ctx.get('sessionQuery').listSessions()`（取前 100 条）。通过 `listEvents` 找最新 `turn/start` 边界，再用 `readEvent` 读取并合成 `turn/start` 注入 backlog，恢复进行中的轮次；已有结束记录不会重复生成。
- 归约输出：`session.upsert`、`session.removed`、`turn.ended`、`policy.updated`。`turn/end` 时同一事务内先 `session.upsert` 后 `turn.ended`，`forked` 不生成结束记录。
- 提交路径：有界异步队列 + 重试；IPC 失败由插件拉起或重启 linkd 后重提，linkd 按 `(session_id, kind, identity)` 去重。
- 配置与限制：`shareSummary`、`notifyOnAborted`、`includeDerivedSessions` 等随 linkd 配置保存；摘要默认关闭且不进入通知正文。

### 3.2 Qoder 插件与归约器

- 插件由 `connectors/qoder/agentbell-qoder/.qoder-plugin/plugin.json` 声明；hooks、MCP（`agentbell` server）、`/agentbell-pair` 命令与技能共用同一 Node 22 ESM bundle。
- 事件入口：10 个 Qoder 生命周期 hook（`UserPromptSubmit`、`PermissionRequest`、`PreToolUse`、`PostToolUse`、`PostToolUseFailure`、`PermissionDenied`、`Notification`、`Stop`、`StopFailure`、`SessionEnd`），通过 `applyQoderHook(state, input, ctx, eventNameOverride?)` 归约为与 DSH 相同的协议投影。
- 真实轮次结束只认 `Stop`（completed）、`StopFailure`（failed）与 `SessionEnd`（cancelled）；`PermissionRequest`、AskUserQuestion 类工具、权限类 `Notification` 进入 `waiting_input`；`PostToolUse` / `PostToolUseFailure` / `PermissionDenied` 回到 `running`；不根据空闲、超时或进程退出推断结束。
- 状态与提交：`<dataDir>/qoder-state.json` 最多保存 80 个会话，经 `qoder-state.lock` 串行化；先经共享 IPC `ingest` 提交成功后才原子落盘，失败重试一次；无操作事件不启动 linkd。hook 始终以退出码 0 结束，stdout 保持空。
- 配对入口：MCP `agentbell_pair` 复用/刷新 linkd 的 5 分钟配对窗口并返回 PNG 二维码，`agentbell_status` 返回共享主机与设备摘要；不绕过 linkd 自建配对。
- 隐私与边界：标题只取首条 prompt 清洗后的前 80 字符；不发送完整 prompt、工具参数/输出、代码或路径；`summary` 恒为 `null`。详见 [08](08-qoder-adapter.md)。

### 3.3 agentbell-linkd

- **身份与日志**：首次启动生成 `host_id`、`epoch` 与自签证书；SQLite（WAL）保存事件日志、会话投影、轮次记录、策略、设备与游标。
- **LAN 服务**：TLS + WSS 监听，路径 `/agentbell/v1`，要求子协议 `agentbell.v1`；未携带子协议或使用明文请求会被拒绝。
- **配对**：`pair.create` 创建 5 分钟一次性配对窗口；手机 `pair.request` 换取设备令牌；令牌只存哈希。`consumePairing` 单次消费，过期/重复使用被拒绝；错误次数达到上限会锁定。
- **同步**：`hello` 校验令牌与游标；游标有效则补发增量，游标缺失/过期/epoch 不符返回 `resync` 后走分块快照；事件带单调 `host_seq`，手机通过 `ack` 回报游标。
- **设备管理**：`devices` 列出已配对设备（不含令牌）；`unpair` 吊销设备并关闭其在线连接；已吊销设备不再出现在配对弹窗列表。
- **端口**：默认 `47820`，被占用时尝试后续可用端口并写入运行状态；轮询/发现由配对信息中的实际地址决定。
- **多 Agent 共享**：linkd 不区分上游是 DSH 还是 Qoder；两个连接器都通过同一个本机 IPC 写入共享事件流。DSH 与 Qoder 的会话 ID 分别由各自命名空间哈希生成（Qoder 为 `ses_` + `sha256("qoder:" + raw_session_id)` 前缀），避免不同 Agent 的原始 ID 碰撞。
- **当前限制**：仅 LAN，不实现 mDNS、BLE、外网穿透或系统服务安装；由 DSH 或 Qoder 连接器按需拉起并复用同一进程。

### 3.4 应用内可视化绑定（DSH 与 Qoder）

- Host 入口 `registerPairingUi` 在 `ctx.webServer` 注册同源路由：
  - `GET /agentbell/api/overview`：主机名/ID、当前配对窗口公开信息与二维码 data URL、已绑定设备列表。
  - `POST /agentbell/api/refresh`：作废旧窗口并创建新的 5 分钟配对窗口。
  - `POST /agentbell/api/revoke`：`{ device_id }` 吊销设备并断开其在线连接。
- 响应不返回独立的 secret 字段或设备令牌；二维码载荷本身含一次性配对 secret，只在本机弹窗中生成和显示，不写日志。响应设置 `cache-control: no-store`、`x-content-type-options: nosniff`；POST 仅接受 4 KiB 内的 JSON。
- 当前接口由 DSH 本机 Web 服务承载，尚未单独校验 `Origin` / `Sec-Fetch-Site` 或自定义请求头；跨站读取还依赖浏览器同源策略与 JSON 预检，后续加固。
- 客户端模块通过 DSH slot `conversation.session.header.utilities` 注册「手机连接」按钮，点击打开弹窗；二维码过期、linkd 未就绪、刷新与二次确认解绑均给出可操作提示。
- 弹窗需要 DSH 重新加载本地 bundle 后生效；手机一旦配对，后续同步不依赖弹窗保持打开。
- Qoder 侧入口：`/agentbell-pair [refresh]` 命令或 `agentbell-pair` 技能调用 MCP `agentbell_pair`，把返回的 `image/png` 内容块原样展示在对话中；`refresh: true` 作废旧窗口并生成新二维码，默认 300 秒、离过期不足 15 秒自动换新。两个入口共用同一 linkd 配对窗口与设备列表。

### 3.5 手机端

- **界面**：两项导航（会话 / 设置）。compact 用底部两项 Tab；short/split 用左侧 Rail。会话页仅页头、三组会话、空状态与演示操作；设置页只有提醒、显示→屏幕方向、连接/解除配对、演示重置/退出与关于。
- **同步核心**：`useSync` 创建进程级 `SyncClient`，读写 `agentbell.syncMode`、`agentbell.account` 与偏好；配对成功后保存账号快照。前台时连接，退到后台默认断开；Android 开启后台守候且用户允许时，保持已建立连接但不新开连接或重试。
- **Rust 传输**：WebSocket 客户端使用 rustls，仅信任邀请中携带的 SHA-256 证书指纹，并在握手时声明 `Sec-WebSocket-Protocol: agentbell.v1`；帧经 Tauri 事件桥接给 TS。
- **存储现状**：偏好、方向、账号快照与通知去重记录均在 localStorage；尚未接入 SQLite 或系统安全存储，这是 M2 后续项。
- **方向与布局**：方向偏好 `system` / `portrait` / `landscape` 持久化并调用 `set_screen_orientation`；布局档位只由窗口尺寸决定，旋转只重排，不重连、不重同步、不重载 WebView。

### 3.6 通知与后台守候

- `useSync` 收到 `turn.ended` 后调用 `evaluateNotification`：权限、前台状态、结果开关（`completed` / `attention`）、`notify_on_aborted` 策略、120 秒新鲜度、时钟校正与 `event_id` 去重全部通过才显示本地通知。
- 通知标题只有「已完成」或「需要人工介入」，正文为会话标题；`cancelled` 不通知；前台只更新三态列表。
- Android 设置内「后台守候（实验性）」默认关闭。开启前请求通知权限；开启后启动前台服务并显示低干扰常驻通知，维持进入后台前已建立的 LAN WSS 与心跳；关闭开关、退出应用或任务被划掉时停止。
- 后台守候断链后不自动重连；回到前台再恢复连接与补齐，错过的旧结束不会补发系统通知。
- Android 设置内「保持屏幕常亮」默认开启，仅当 AgentBell 页面可见且开关开启时由原生窗口设置 `FLAG_KEEP_SCREEN_ON`；页面不可见、应用退出或开关关闭时清除。它与后台守候相互独立，不申请 `WAKE_LOCK`，也不阻止用户主动锁屏。

## 4. 关键流程

### 4.1 DSH 事件到手机三态

```mermaid
sequenceDiagram
    participant D as DSH
    participant P as DSH 插件
    participant L as linkd
    participant M as 手机 SyncClient
    participant N as 系统通知

    D->>P: session/event turn/end
    P->>P: 归约：生成 session.upsert + turn.ended
    P->>L: IPC ingest（事务写入 host_seq）
    L-->>M: WSS session.upsert / turn.ended
    M->>M: 推进游标、更新快照、按 event_id 去重
    alt 满足通知资格
        M->>N: 本地通知（已完成 / 需要人工介入 + 会话标题）
    else 否
        M->>M: 只更新三态列表
    end
    M->>L: ack(cursor)
```

### 4.2 手机连接与配对（主路径）

1. 用户在 DSH 会话窗口右上角打开「手机连接」，或在 Qoder 对话输入 `/agentbell-pair` / 说「绑定手机」触发 `agentbell_pair`。
2. 插件向共享 linkd 请求或复用未过期配对窗口（双方入口等价，新窗口会替换未消费的旧窗口），在 DSH 弹窗或 Qoder 对话里生成二维码。
3. 手机点「连接电脑」→ 扫码（或拍照/选图；粘贴链接折叠为备选）。
4. 手机解析邀请，展示电脑名、LAN 地址与证书指纹；用户确认后手机建立 TLS + WSS 连接并发送 `pair.request`。
5. linkd 验证配对窗口与 secret，签发设备令牌；手机发送 `hello`，之后按游标补差或拉取快照。
6. 配对成功后直接进入手机三态首页；失败显示可读错误并可重试。

### 4.3 重连与收敛

- 手机重连携带保存的 `cursor` 与 `epoch`：有效则只补 `seq > cursor` 的增量；无效由电脑端返回 `resync`，手机随后拉取分块快照，原子替换投影并以 `head_seq` 更新游标。
- 出现 `host_seq` 跳号、快照校验失败或协议错误时丢弃不完整快照并按退避重连。
- 断链/电脑休眠/DSH 退出/快照刷新都不改变“最后已知状态”为“完成”，也不会为过旧事件补发通知。

### 4.4 解除绑定

- 在 DSH 弹窗中二次确认解除：linkd 吊销设备并关闭在线连接；手机收到 `TOKEN_REVOKED` 后清除本地账号并回到未配对状态。
- 在手机设置中点「解除配对」：手机调用链接层 unpair 并清除本地账号；电脑端设备记录按 linkd 语义处理。

## 5. 一致性与数据所有权

| 数据 | 权威来源 | 说明 |
|---|---|---|
| 会话是否存在/运行状态/轮次结果 | DSH 会话日志 | 插件观察并归约，linkd 落库并分配 `host_seq` |
| Qoder 会话三态/轮次结果/标题 | Qoder 生命周期 hook 输入 + `<dataDir>/qoder-state.json` | Qoder 插件归约并串行提交；linkd 是跨 Agent 的共享事件真源 |
| 事件日志 / `host_seq` / `epoch` | linkd SQLite | 7 天 / 2,000 条；游标过旧走快照 |
| 结束记录 | linkd 由 `turn/end` 生成 | `event_id` 唯一；`forked` 不生成 |
| 三态列表 | 手机根据投影与最近结果计算 | `running` / `waiting_input`或`error`或非 completed 最近轮 / 其余已完成 |
| 通知开关、方向偏好、后台守候与屏幕常亮开关、去重记录 | 手机本地 | 当前保存于 localStorage |
| 设备令牌 | 手机持有；电脑只存哈希 | 吊销后失效 |

- 结束记录与对应 `host_seq` 同事务；重复/乱序/重放通过 `event_id`、轮次键与游标保证不重复提醒、不重复状态。
- 同一会话多轮独立记录；手机已完成分组最多展示最近 5 个，但顶部计数统计全部会话。

## 6. 技术选型

| 领域 | 选择 | 说明 |
|---|---|---|
| 手机端 | Tauri 2 + React 18 + TypeScript + Vite | 一套 UI 覆盖 Android/iOS；Rust 壳负责原生传输与插件 |
| 电脑端插件 | TypeScript（运行于 DSH 的 Node 环境）+ bundle | Host 路由与客户端模块同包分发 |
| Qoder 插件 | TypeScript + esbuild Node 22 ESM bundle + Qoder hooks/MCP/commands/skills | 插件目录自包含；`agentbell_pair` 返回 PNG，hook 与 MCP 共用 bundle |
| linkd | TypeScript + Node（实验性 `node:sqlite`） | SQLite 事件日志、WSS/TLS 服务；后续可评估独立二进制 |
| LAN 传输 | TLS 1.3 自签证书 + 证书指纹固定 + WSS | Rust `rustls` + `tokio-tungstenite`；子协议 `agentbell.v1` |
| 通知 | 系统本地通知（Tauri notification 插件 / Web Notification 预览） | 无 APNs/FCM、无推送服务器 |
| 相机扫码 | `getUserMedia` + `jsQR`；图片识别降级 | 相机权限按需请求，拒绝时仍可粘贴链接 |
| 后台保持 | Android `specialUse` 前台服务插件（默认关） | 仅用户显式开启时运行；iOS 后续规划 |

## 7. 安全与隐私

- **传输**：LAN 仅接受携带 `agentbell.v1` 子协议的 WSS；TLS 客户端逐字节校验证书 SHA-256 指纹，不匹配即断开，无“继续”入口。
- **配对**：二维码载荷一次性、5 分钟过期，载荷内 secret 是配对凭证；电脑端只存哈希并校验；弹窗接口不额外返回 secret 字段或设备令牌，响应 `no-store`；手机确认页展示电脑名、地址与指纹。
- **多 Agent 入口**：Qoder 的 `agentbell_pair` 与 DSH 的「手机连接」都经 linkd 创建/复用同一配对窗口；Qoder hook 的输入不含完整转录，只取状态机需要的字段与清洗后的标题。
- **接口边界**：配对弹窗 API 依赖 DSH 本机 Web 服务与同源页面，POST 体限 4 KiB；尚未实现显式 Origin/Sec-Fetch-Site 校验或自定义请求头，已列为后续加固项。
- **令牌**：设备令牌仅在配对成功后返回手机；linkd 保存哈希；吊销立即拒绝旧连接。当前手机端存 localStorage 属于已知限制，后续迁移系统安全存储。
- **输入与展示**：会话标题按纯文本展示并截断；错误信息仅给可读分类，不显示堆栈、路径或令牌；通知正文只有结果与标题。
- **日志**：插件日志仅记录主机短 ID、数量、错误分类等诊断信息；不记录令牌、配对 secret、会话正文或摘要。
- **网络边界**：除配对弹窗的同源本机路由与 WSS 局域网端口、以及 Tauri 本地资源外，不主动访问公网；无遥测。

## 8. 可靠性、性能与功耗预算

- **事件日志**：7 天或 2,000 条上限；快照会话 ≤100、结束记录 ≤200；手机重连补差或快照恢复。
- **界面性能**：首页只渲染三组会话；已完成最多 5 条；无虚拟列表与详情页，状态更新由数据驱动。
- **功耗**：无轮询接口；未连接时按退避重连；进入后台默认停止连接与重试；Android 后台守候仅维持既有连接与心跳，不扫描、不新建连接。界面列表保持纯黑静态，仅 38 px 品牌标记允许小面积三态动效（进行中 4.8 s 环绕弧、需要人工介入 3.2 s 描边呼吸、已完成静态）；App 不可见时暂停，系统减少动效时关闭。Android 保持屏幕常亮由用户可控且只在 App 前台可见时生效；其余时间恢复系统熄屏策略。品牌 SVG 随包加载，不发起图标网络请求。
- **本地时间**：应用仅在前台每分钟重算一次“已运行 N 分钟”的展示；其余状态只在数据变化时更新。

## 9. 部署与限制

- 电脑端：DSH Desktop 加载本地 bundle（或安装插件包）；Qoder 通过 `qodercli plugins install ./connectors/qoder/agentbell-qoder` 安装并 `/plugins reload`。任一连接器或 MCP 配对工具按需启动 linkd，另一方直接复用同一 `~/.agentbell` 数据目录；可用 `AGENTBELL_HOME` 覆盖。
- 手机端：Android 安装 debug APK 用于验收；iOS 需 Xcode 工程与签名，当前未构建。
- 使用条件：手机与电脑处于同一局域网；电脑防火墙允许 linkd 端口入站；DSH 或 Qoder 连接器与 linkd 运行中；Qoder 插件需在 Qoder 中完成 `/plugins reload`。
- 不承诺：电脑休眠、DSH 退出、linkd 停止、手机被系统杀死或系统限制后台时不会收到实时通知；重新打开 App 后按同步结果更新状态，不补发旧通知。
- 运行限制：无中继、无公网访问、无远程操作、无多电脑并行 UI、无 BLE、无手机端 SQLite；多电脑与 BLE 留待后续评审。

## 10. 演进路线

1. **手机持久化与安全存储**：将账号快照、偏好与通知去重迁移到 SQLite，令牌迁移到 Keystore/Keychain。
2. **通知点击与多电脑**：补齐点击深链（当前点击只打开会话首页）、多台电脑的显式切换与设备清理。
3. **BLE 与后台公信力**：在保留“不猜结束”的前提下实现 BLE GATT/ABF 或明确收缩为 LAN-only 产品；Android 后台守候做机型耗电与送达实测。
4. **iOS**：补齐 Xcode 工程、权限与后台能力验证。
5. **多 Agent 适配器**：Qoder 已接入并与 DSH 共用 linkd、一次配对与同一手机三态板；继续按 06 路线图逐个验证 Workbuddy、opencode、Claude Code、Codex 的真实结束语义，并各自实现可视化配对入口。
