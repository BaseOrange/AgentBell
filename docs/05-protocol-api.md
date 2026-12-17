# 05 · 协议与 API

> 版本：v0.5（Qoder 多 Agent 共享链路增补） · 2026-12-17  
> 状态：与当前仓库实现对齐（DSH + Qoder + Android + LAN）。BLE 传输与手动配对码 PAKE 尚未实现，仅在文末保留规划摘要。  
> 关联：[需求](01-requirements.md) · [架构](02-architecture.md) · [DSH 适配](04-dsh-adapter.md) · [Qoder 适配](08-qoder-adapter.md) · [三态专题](07-focus-and-visual-pairing.md)

## 1. 范围与当前链路

本文定义电脑端连接器（DSH 插件、Qoder 插件，均写入同一个 `agentbell-linkd`）与手机 App 之间的网络接口。当前只有一条真实链路：

```
DSH 宿主事件 / Qoder 生命周期 hooks
  → 对应插件归约（三态 / 四结果）与串行提交
  → 本机 IPC → linkd SQLite 事件日志（epoch / seq）
  → TLS 1.3 + 证书指纹固定 + WSS（子协议 agentbell.v1）
  → 手机 SyncClient → 本地账号快照 → 三态首页 / 本机通知
```

- 没有公网 HTTP API、账号、云端、中继或推送服务。
- **配对入口**：DSH 的 `/agentbell/api/*` 在电脑浏览器与 DSH 宿主之间使用（见 [04 §5](04-dsh-adapter.md)）；Qoder 的 MCP `agentbell_pair` / `/agentbell-pair` 在同一 linkd 上创建或复用配对窗口（见 [08 §4](08-qoder-adapter.md)）。两者都不是手机调用接口。
- **多 Agent 共享**：同一电脑的 DSH 与 Qoder 共用一个 linkd、一份事件日志、配对窗口与已配对设备；手机端只有一个 host，按快照/增量中的 `agent` 字段区分会话品牌。
- 当前真实实现：LAN WSS 配对（扫码/粘贴邀请）、设备令牌鉴权、快照、增量事件、ack、心跳校时、重连。
- 尚未实现：BLE 传输、手动配对码 PAKE、手机端 SQLite/Keystore、通知点击深链。

## 2. LAN 传输

| 项目 | 当前实现 |
|---|---|
| 地址 | `wss://<lan-host>:<port>/agentbell/v1`；默认端口 `47820`（可配置） |
| TLS | 自签证书，手机固定邀请中的 SHA-256 证书指纹（64 位小写 hex）；首次连接前即校验，不匹配立即失败，不发送配对材料 |
| WebSocket 子协议 | 必须提供 `Sec-WebSocket-Protocol: agentbell.v1`；路径或子协议不符由 linkd 返回 HTTP 400 |
| 证书 | linkd 在数据目录生成并复用主机证书；证书轮换需重新配对（邀请携带新指纹） |
| 单条消息 | UTF-8 JSON，最大 64 KiB（`LIMITS.lanMessageBytes`） |
| 握手超时 | WebSocket 建立后 10 秒内须完成 hello（配对连接为 pair.request），超时服务端以 1008 关闭 |
| 心跳 | 鉴权后手机每 30 秒发 `ping`；服务端回 `pong { host_time }` |
| 后台 | 默认退后台即关闭连接；Android「后台守候（实验性）」开启时只维持进入后台前已建立的 WSS（见 §5.6） |
| 关闭码 | `1000` 正常/主动断开；`1008` 握手超时或版本/大小不可接受；`4001` 同一设备被新连接替换；`4003` 设备令牌被撤销/鉴权失败 |

> 证书指纹固定用于抵抗 LAN 内中间人；不要关闭或弱化指纹校验。当前 `ble` 字段只作为预留标记，linkd 默认 `ble_enabled=false`。

## 3. 消息信封与错误

除二进制快照块内容外，所有帧都是 JSON：

```json
{ "v": 1, "type": "message.type", "req_id": "optional", "payload": { } }
```

- `v` 必须为 `1`，否则 `UNSUPPORTED_VERSION`。
- `type` 为 1–64 字符；`req_id` 可选、≤32 字符，用于请求/响应关联。
- `payload` 必须是对象。已知消息按类型校验字段；未知 `type` 在校验层放行（前向兼容），但 linkd 路由当前会回 `BAD_REQUEST`。
- 解析或校验失败返回 `error`；超限/版本不支持还可能随后关闭连接。

### 3.1 错误帧

```json
{ "v": 1, "type": "error", "payload": { "code": "PAIR_FAILED", "message": "配对请求无效", "retry_after_ms": 0 } }
```

`message` 为可展示说明（≤512 字符）；`retry_after_ms` 可选。当前错误码全集：

| 错误码 | 含义 | 备注 |
|---|---|---|
| `BAD_REQUEST` | JSON/字段/消息类型错误 | |
| `UNSUPPORTED_VERSION` | 协议版本不支持 | 服务端还会关闭连接 |
| `NOT_AUTHENTICATED` | 未完成鉴权或设备未知 | |
| `TOKEN_REVOKED` | 设备令牌已撤销/不匹配 | 服务端随后关闭 4003 |
| `PAIRING_REQUIRED` | 当前需要配对或 hello | 设备解绑等场景 |
| `PAIR_WINDOW_CLOSED` | 配对窗口已过期或关闭 | |
| `PAIR_FAILED` | 配对 secret、pairing_id 错误或手动 PAKE 未启用 | |
| `PAIR_LOCKED` | 配对窗口错误次数达到 5 次 | 窗口随后关闭 |
| `CURSOR_TOO_OLD` | 增量游标超出事件保留 | 走 resync；保留用于扩展 |
| `CURSOR_EPOCH_MISMATCH` | 请求的 epoch 与当前不符 | |
| `SNAPSHOT_INVALID` | 快照不完整、摘要不符或解析失败 | 手机侧错误 |
| `PAYLOAD_TOO_LARGE` | 超过传输上限 | 服务端还会关闭连接 |
| `BAD_FRAGMENT` | 分片错误 | BLE 规划保留，LAN 未使用 |
| `BAD_HMAC` | 安全帧校验失败 | BLE 规划保留 |
| `RATE_LIMITED` | 频率受限 | 限流参数保留，当前仅配对尝试次数生效 |
| `PAIR_TIMEOUT` | 配对超时 | 保留 |
| `INTERNAL` | 服务端内部错误 | |

## 4. 配对与邀请

### 4.1 邀请链接

linkd 打开配对窗口后生成深链（有效窗口默认 5 分钟；过期或被替换即失效）：

```
agentbell://pair?v=1&host_id=host_<16hex>&name=<电脑名>&pairing_id=pair_<16hex>&secret=<43字符>&lan=<主机:端口>&fp=<64hex>&ble=0
```

| 参数 | 说明 |
|---|---|
| `v` | 必须为 `1` |
| `host_id` | `host_` + 16 位小写 hex |
| `name` | 电脑名（手机上限制长度；链接内按 URL 参数编码） |
| `pairing_id` | `pair_` + 16 位小写 hex；对应一个未使用配对记录 |
| `secret` | 43 字符 base64url 一次性配对密钥；仅存在于邀请/二维码与配对请求中 |
| `lan` | `host:port`；IPv6 须写为 `[addr]:port` |
| `fp` | 当前主机证书 SHA-256 指纹（64 位小写 hex） |
| `ble` | 预留标记，当前 `0` |

手机 `invite.ts` 解析并校验以上字段，随后构造 `wss://…/agentbell/v1` 与指纹。支持扫码、二维码图片和粘贴原始链接或 `agentbell-dsh pair --json` 输出的 JSON（取 `qr_payload`）。DSH「手机连接」与 Qoder `agentbell_pair` 的二维码都指向同一个 linkd 配对窗口；任一入口刷新都会替换未消费旧窗口，不影响已配对设备。

> 当前 DSH 弹窗通过 `/agentbell/api/overview` 直接得到 `qr_payload` 与 `qr_image`，不暴露独立 secret 字段或设备令牌。

### 4.2 配对消息流程

```text
手机                          linkd
  │── WSS 连接（固定 fp） ─────▶│
  │── pair.request ───────────▶│  校验窗口/配对记录/secret（恒定时间比较）
  │◀─ pair.ok ──────────────────│  创建 device_id + token，单次消费配对
  │── hello（用新 token） ─────▶│
  │◀─ hello.ok ─────────────────│  之后进入 §5 会话同步
```

`pair.request`：

```json
{
  "pairing_id": "pair_…",
  "method": "qr",
  "secret": "…",
  "device": { "name": "我的手机", "platform": "android", "app_version": "0.5.0" }
}
```

- 未通过 hello 鉴权的连接，只要主机存在活动配对窗口，只能发送 `pair.request`（以及无鉴权 `ping`）；其他业务消息返回 `PAIRING_REQUIRED` 或 `NOT_AUTHENTICATED`。
- `method` 当前必须为 `qr`；`pair.pake` / `pair.complete` 会被拒绝并返回 `PAIR_FAILED`（手动码 PAKE 未启用）。
- 窗口过期、`pairing_id`/`secret` 不匹配、记录已使用：拒绝；错误一次累加 attempts，达到 5 次锁定并关闭窗口（`PAIR_LOCKED`）。
- 设备名长度上限 40 Unicode 码点，平台仅 `android` / `ios`；服务端会清洗控制字符并截断。
- 配对成功后 linkd 立即关闭窗口；同一连接可继续发送 `hello`。服务端只保存 `sha256(salt || token)` 与单独的 BLE 派生材料（`ble_root`），不保存明文 token。

`pair.ok`：

```json
{
  "device_id": "dev_…",
  "token": "43 字符 base64url",
  "host": { "host_id": "host_…", "name": "…", "agent": "dsh", "app_version": "…" },
  "epoch": 1,
  "head_seq": 42,
  "policy": { "notify_on_aborted": false, "share_summary": true },
  "ble_enabled": false
}
```

手机收到 `pair.ok` 后保存账号快照（含 token），随即在同一传输上发 `hello` 验证并建立同步。当前手机把账号、token、会话投影与偏好存于 WebView localStorage（后续迁移 SQLite + Keystore/Keychain）。

### 4.3 刷新、解绑与吊销

- **刷新二维码**：linkd 关闭旧窗口并新建 `pairing_id`/secret，旧邀请立即失效；旧设备连接不受影响。
- **手机解除配对**：鉴权连接发送 `unpair { device_id }`；服务端校验 `device_id` 必须等于当前连接设备，撤销设备、回 `unpair.ok {}` 并关闭连接（1000）。
- **电脑端解绑**：DSH 弹窗 API 或 CLI 吊销设备；linkd 立即撤销记录，若该设备在线则以 4003 关闭；该设备后续 hello 得到 `TOKEN_REVOKED`。
- 设备列表接口只返回设备元数据与在线状态，不返回 token、secret、token hash 或二维码载荷。

## 5. 鉴权与会话同步

### 5.1 `hello` / `hello.ok`

手机在已固定证书且完成配对的 WSS 上发送：

```json
{
  "device_id": "dev_…",
  "token": "…",
  "link": "lan",
  "cursor": { "epoch": 1, "seq": 41 },
  "app_version": "0.5.0"
}
```

- `link` 在 LAN 必须为 `lan`；`client_nonce` 仅 BLE 使用。
- 服务端按 `sha256(salt || token)` 恒定时间校验；未知设备得到 `NOT_AUTHENTICATED`，撤销/不匹配得到 `TOKEN_REVOKED`，并关闭 4003。同一 `device_id` 的新连接会替换旧连接（旧连接关闭 4001）。
- `cursor` 可省略（首次连接/本地无游标）。

`hello.ok`：

```json
{
  "host": { "host_id": "host_…", "name": "…", "agent": "dsh", "app_version": "…" },
  "device_id": "dev_…",
  "epoch": 1,
  "head_seq": 42,
  "server_time": "2026-12-17T04:00:00.000Z",
  "policy": { "notify_on_aborted": false, "share_summary": true },
  "dedupe_ttl_days": 7,
  "ble_enabled": false
}
```

- `server_time` 用于初始化手机时钟偏移（`HostClock`）。
- `epoch` 每当事件日志重置/重建而递增；`seq` 在 epoch 内单调递增。
- `policy.notify_on_aborted` 控制 `aborted` 是否允许通知；`share_summary` 控制是否生成/保留 ≤160 字符可选的助手纯文本摘要。摘要仅存于协议/本地状态，**不显示在首页，也不进入通知**。

### 5.2 初始同步与快照

- **无 cursor**：服务端在 `hello.ok` 后发送 `resync { epoch, head_seq, reason }`。手机以 `snapshot.get` 请求快照。
- **有同 epoch 且未过旧 cursor**：服务端在 `hello.ok` 后按序补发 `seq > cursor.seq` 的增量事件。
- **cursor 过旧/记录不足**：返回 `resync`，手机丢弃旧游标并走快照；旧快照/缺口不得产生完成或通知。
- 手机接收 `resync` 或检测到序号跳变/快照失败时，重新请求快照；快照期间到达的增量先缓存在 `deferred`，快照原子替换后按序重放。

`snapshot.get`：

```json
{ "epoch": 1, "chunk_bytes": 46080 }
```

- `epoch` 必须等于当前 epoch，否则 `CURSOR_EPOCH_MISMATCH`；`chunk_bytes` 为 256–46080 的整数（LAN 上限 `LIMITS.snapshotLanChunkBytes = 45 KiB`；客户端默认直接使用该值）。
- 服务端按以下顺序发送，且快照期间**不夹带**增量事件：

```text
snapshot.begin { snapshot_id, epoch, head_seq, chunk_count, generated_at }
snapshot.chunk { snapshot_id, index, data }   × chunk_count
snapshot.end   { snapshot_id, digest }
```

- 负载是 UTF-8 JSON：`{ "sessions": SessionView[], "turns": TurnRecord[] }`；`sessions` 最多 100 条（按 `session_id` 排序规范化），`turns` 最多 200 条（最近 `host_seq` 的记录）。负载字节按 `chunk_bytes` 切片，逐块标准 Base64 放入 `data`；`digest` 是完整 JSON 字节的 SHA-256 小写 hex。
- 手机按 `snapshot_id` 最多同时重组 3 个快照（默认 30 秒过期）；要求 `index` 从 0 连续、数量等于 `chunk_count`、Base64 合法、块大小不超限且摘要匹配。任一失败丢弃该快照，不部分应用。
- 重组成功后校验所有 `SessionView` / `TurnRecord`（含重复 `session_id` 检查），整体替换本地会话投影与结束记录，设置 `cursor = { epoch, seq: head_seq }`，随后处理缓存的增量事件。

### 5.3 增量事件

服务端在 `hello.ok` 之后补发（按 `seq` 升序）且实时广播以下四类事件；每类 payload 都含 `seq`（正整数）与 `epoch`：

| `type` | payload | 手机本地动作 |
|---|---|---|
| `session.upsert` | `{ seq, epoch, session: SessionView }` | 按 `session_id` 插入/替换；更新三态分组与品牌 Logo；不通知 |
| `session.removed` | `{ seq, epoch, session_id, reason }` | 从本地投影删除会话；其历史结束记录按保留期处理；不通知 |
| `turn.ended` | `{ seq, epoch, record: TurnRecord }` | 若 `record.event_id` 未见过则加入结束记录并调用通知判定；重复不处理 |
| `policy.updated` | `{ seq, epoch, policy: HostPolicy }` | 更新本机策略副本；不直接触发通知 |

续传规则（手机 SyncClient）：

- 仅接受 `epoch == cursor.epoch` 且 `seq == cursor.seq + 1`；`seq <= cursor.seq` 丢弃；`epoch` 不符或跳号触发协议失败并重连/重同步。
- 增量在快照进行中被延迟，待快照替换后重放。
- 手机每累计 50 条增量或约 2 秒（以较早者为准）发送 `ack { epoch, seq }`；服务端按设备记录用于诊断/追踪，不回包，不改变事件保留策略。手机发送 ack 不等于通知已发；通知去重使用本地 `notified` 列表。

### 5.4 会话与结束记录字段

`SessionView`（见 `packages/protocol/src/types.ts`）：

```json
{
  "session_id": "ses_…",
  "title": "会话标题",
  "agent": "deepseek",
  "origin": "user",
  "state": "running",
  "turn": 2,
  "started_at": "2026-12-17T03:59:00.000Z",
  "last_activity_at": "2026-12-17T03:59:30.000Z",
  "activity": { "text": "…", "step": 3, "tool_calls": 2 },
  "parent_session_id": null
}
```

- `state` 四值 `running | waiting_input | idle | error`；`origin` 二值 `user | derived`；`turn` 为非负整数；`activity` 可为 `null`。
- `agent`（1–32 字符）是电脑端归约后的品牌 key（如 `deepseek`、`kimi`、`zhipu`、`claude-code`、`qwen`、`opencode`、`codex`，DSH 兼容默认 `dsh`，Qoder 为 `qoder`）；手机据此离线选择内置 Logo 与品牌名，未知 key 显示原值/首字母。真实模型的 `model` / `provider` 原文不进入协议或数据库，由 DSH reducer 从 `request/context` 在电脑端归约成该 key（见 [04 §3.2](04-dsh-adapter.md)）；同一会话后续模型切换会经 `session.upsert` 更新 `agent`。Qoder 使用独立的 `ses_` 会话 ID（`sha256("qoder:"+raw)` 前缀），与 DSH 的 ID 不冲突。
- v0.5 手机不展示 `activity`、轮次详情、摘要或结束记录列表；它只参与协议传输与后续扩展。仍须遵守长度上限并脱敏。

`TurnRecord`：

```json
{
  "event_id": "32 位小写 hex",
  "host_id": "host_…",
  "session_id": "ses_…",
  "session_title": "会话标题",
  "agent": "deepseek",
  "turn": 2,
  "result": "completed",
  "occurred_at": "2026-12-17T04:00:00.000Z",
  "duration_ms": 45000,
  "summary": null
}
```

- `result` 四值 `completed | failed | cancelled | aborted`；`duration_ms` 可为 `null`；`summary` 可为 `null` 且 ≤160 码点。`agent` 取该轮结束时的会话品牌 key，只用于记录归属，不改变通知文案。
- 手机三态映射（`model.ts`）：`session.state === running → 进行中`；`waiting_input | error → 需要人工介入`；空闲且最近一轮结果非 `completed` 或最近一轮为 failed 等 → `需要人工介入`；空闲且最近一轮 `completed` → `已完成`。协议 `result` 不因展示文案收敛而变化。

### 5.5 长度与内容上限

| 字段 | 上限 / 规则 |
|---|---|
| 标题 `title` / `session_title` | 120 码点；允许空串（界面回退「未命名会话」） |
| `agent` / `host.app_version` / `device.app_version` | 1–32 字符 |
| `host.name` | ≤32 字符；`device.name` ≤40 码点 |
| `activity.text` | ≤80 码点；`summary` ≤160 码点 |
| `reason`、`error.message` | ≤64 / ≤512 字符 |
| JSON 帧 | ≤64 KiB；快照单块原始字节 ≤45 KiB；Base64 后整帧仍须 ≤64 KiB |
| 标识 | `host_`/`dev_`/`pair_` + 16 hex；`event_id` 32 hex；`session_id` `ses_` + 1–60 安全字符；token/secret 43 base64url 字符 |

### 5.6 心跳、时钟与重连

- 手机鉴权后每 30 秒发送 `ping {}`；服务端回 `pong { host_time }`。手机以最小 RTT 样本校正偏移；`hello.ok` 初始化偏移。`HostClock` 未可信时不做通知资格通过。
- 重连仅在**前台**且期望在线时发生：退避序列 `[1s, 2s, 4s, 8s, 16s, 30s]`（封顶 30 秒）；重连成功并完成 hello/同步后重置退避。
- `setForeground(false, backgroundStandby=false)`：关闭 WSS 并停止重连（默认行为）。
- Android 后台守候开启（实验性，用户显式打开）：进入后台时**不主动关闭已建立连接**并继续心跳；后台不发起新连接/重试；连接断开后回前台再补齐。关闭守候、退出 App 或划掉任务后停止服务与常驻通知。
- 断链期间的变化由下次 hello + 快照/增量补齐；补齐不会为历史 `turn.ended` 发送通知（见 §6）。

## 6. 手机本地状态与通知规则（v0.5）

手机在 `model.ts` / `useSync.ts` 维护：

- 账号快照（当前 localStorage）：`device_id`、`token`、`host { host, endpoint, policy, cursor, sessions, turns, notified, paired_at }`。
- 本机偏好：`completed`、`attention`、`backgroundStandby`、`keepScreenOn`（`NotifyPrefs`），默认为 `{ completed: true, attention: true, backgroundStandby: false, keepScreenOn: true }`（后台守候仅 Android 可开且默认关；屏幕常亮仅 Android 前台生效且默认开，可关闭；不申请 `WAKE_LOCK`）。
- 其他本机状态：屏幕方向偏好、通知权限状态。

### 6.1 通知文案（固定两结局 + 会话标题）

`buildNotificationCopy({ sessionTitle, result })`：

| `result` | 通知标题 | 通知正文 |
|---|---|---|
| `completed` | `已完成` | 会话标题（空标题回退「未命名会话」） |
| `failed` / `aborted` | `需要人工介入` | 会话标题 |
| `cancelled` | 不发送 | — |

不包含摘要、时长、路径、错误、工具名或任何对话内容。`notificationSessionName` 仍提供 20 码点截断能力，但当前通知正文直接使用标题（空标题回退「未命名会话」，不建议在来源端重复截断）。系统通知的点击当前只由系统打开 App，不深链到会话。

### 6.2 资格判定（仅手机本地）

`evaluateNotification(input)`（`packages/protocol/src/notification.ts`）按当前实现判定：

1. `alreadyNotified` → 不发（`duplicate`）。
2. `foreground === true` → 不发（`foreground`）：前台只更新三态列表。
3. 通知总开关关闭 / 权限未授予 → 不发。
4. 结果开关：`allowCompleted = prefs.completed`；`allowFailed = allowAborted = prefs.attention`；`allowCancelled = false`。对应结果不允许则不发。
5. `aborted` 额外要求电脑端策略 `hostPolicy.notify_on_aborted === true`；否则不发。
6. 可选静音/静默字段（`muted`、`quietHours`）当前 UI 不使用；旧输入保留兼容。
7. 时钟不可信或无法解析 `occurred_at` → 不发；用 `HostClock.ageMs` 计算年龄 `phoneNow - offset - occurred_at`：
   - 年龄 > 120,000 ms → `stale`，不补发历史通知；
   - 年龄 < -120,000 ms → `future_skew`，不通知。
8. 全部通过才发送。

手机在发送后把 `event_id` 记入 `notified`（有界，最多 200 条）；同一事件重放/重连补发不会再次通知。权限被拒绝时不反复弹窗。`useSync` 中 `cancelled` 永远不通知；`failed`/`aborted` 只在 `attention` 打开且（对 `aborted`）主机策略允许时通知。

> 通知权限、系统锁屏可见性由 OS 控制；后台被系统杀死后无法实时通知，下次回到前台只补齐三态列表。会话标题可能包含敏感信息，用户可在系统设置隐藏锁屏通知内容。

## 7. 安全与隐私约束

- 手机仅接受邀请中的证书指纹；无 HTTPS 降级、无跳过校验开关。
- 设备 token 不出现在 URL、二维码、日志或通知中；配对 secret 仅用于一次配对请求，服务端只保存哈希。当前手机 localStorage 存储限制详见 [02 §9](02-architecture.md) 与 [06 §7](06-test-plan-roadmap.md)。
- 状态投影不包含对话正文、推理、代码、工具参数/输出；`activity.text` 与可选 `summary` 为有限元数据并须脱敏，通知永不使用它们。
- linkd 事件日志默认保留 7 天/2,000 条，手机 `notified` 去重最多 200 条，turns 最多 2,000 条；不要依赖去重列表做长期审计。
- 错误信息不回显 token/secret；配对接口与 DSH 弹窗 API 的来源校验现状与缺口见 [04 §5](04-dsh-adapter.md)。
- Qoder 侧只上报生命周期 hook 的三态投影与清洗后的会话标题；不把完整 prompt、工具参数/输出、代码或路径写入 IPC 或协议。`agentbell_pair` 返回的 PNG 来自共享 linkd 的配对窗口，不单独返回 secret 文本；Qoder 插件不保存设备令牌。Qoder 自身 MCP 与命令的运行权限边界详见 [08 §6](08-qoder-adapter.md)。

## 8. 规划中：BLE（未实现，勿依赖）

以下仅保留设计方向，**当前版本不可用**：

- 计划由 linkd 充当 GATT Server/外设，使用 Service/RX/TX/Info UUID（`BLE` 常量）与 ABF 分片、HMAC/会话密钥派生；具体分片与加密格式尚未接入实现。
- 通知优先级与分片：BLE 上结束事件应优先于快照块；移动端后台扫描/重连策略、iOS `bluetooth-central`、Android 前台服务 BLE 版本均未验证。
- `abf.ts`、`secure.ts` 及 `pair.pake` 类型是早期基础/保留，linkd 当前拒绝 BLE 鉴权与手动 PAKE。恢复 BLE 前必须先补齐协议实现、测试与真实机型后台验证，并更新本文。

## 9. 本版变更（v0.5 与 Qoder 增补）

- 清理旧版 v0.3 的收件箱/详情/焦点/静音时段/连接模式/公网 relay 描述，协议文档只描述当前 LAN 实现与明确的保留/规划项。
- 明确实际握手：`pair.request → pair.ok → hello → hello.ok`，手动码 PAKE 未启用；明确错误码、关闭码、配对尝试与窗口限制。
- 明确快照上限（100 会话 / 200 结束记录 / 45 KiB 块 / 64 KiB 帧）与客户端重组规则；明确 ack、心跳、退避重连与 Android 后台守候约束。
- 通知文档改为 v0.5 两结局文案 + 本地资格：`prefs.completed` 与 `prefs.attention`；`cancelled` 不通知；`aborted` 需主机策略与手机偏好同时允许；`±120s` 新鲜度与 `event_id` 去重。
- 其余旧规划内容（BLE、PAKE、云中继）移出当前承诺，只留规划说明。
- **Qoder 增补**：同一 linkd / 配对设备 / 事件流服务 DSH 与 Qoder 两个连接器；Qoder hook 只使用 `Stop`/`StopFailure`/`SessionEnd` 作为结束，`agent` 固定为 `qoder`，会话 ID 采用独立 `ses_` 哈希前缀；配对入口增加 MCP `agentbell_pair` / `/agentbell-pair`。
