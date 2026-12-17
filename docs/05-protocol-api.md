# 05 · 直连协议与接口规范

> 版本：v0.3（协议 `v=1`）· 2026-12-16  
> 关联：[架构](02-architecture.md) · [DSH 适配](04-dsh-adapter.md) · [UI 设计](03-ui-ux-design.md)  
> 本文定义电脑端（DSH 连接器插件 + `agentbell-linkd`）与手机 App 之间的**全部网络接口**。AgentBell 没有 HTTP API、没有中继、没有账号、没有远程推送；手机只通过局域网（LAN）或低功耗蓝牙（BLE）直连自己的电脑。

## 1. 传输概览

| 项目 | 模式 A：LAN | 模式 B：BLE |
|---|---|---|
| 物理条件 | 手机与电脑处于同一 Wi-Fi / 热点 / 有线网段，或手动输入可达的局域网地址 | 手机与电脑相距约 10 米内，双方蓝牙开启 |
| 发现 | mDNS / Bonjour `_agentbell._tcp.local`；二维码或手动输入 `IP:端口` 兜底 | BLE 广播（仅配对窗口与正常重连）；配对时过滤 `host_id` |
| 承载 | TLS 1.3 + WebSocket（`wss://IP:端口/agentbell/v1`，子协议 `agentbell.v1`） | GATT 外设（电脑）/ Central（手机），LE Secure Connections + 应用层 HMAC |
| 服务器证书 | 自签，首次启动生成；手机固定 SHA-256 指纹 | 不适用（BLE 链路加密 + 应用层密钥） |
| 端口 | 默认 TCP `47820`，可配置；仅监听局域网接口 | 无端口 |
| 单条应用消息上限 | 64 KiB | 16 KiB（含安全封装，分片传输） |
| 监听 / 保活 | 手机前台，或 Android 后台守候时保持已建立连接；应用心跳 30 s | 活动链路心跳 60 s；手机后台依赖系统蓝牙能力 |
| 后台提醒能力 | 默认断开、不提醒；Android P0 可选「后台守候（实验性）」前台服务保持已建立的 LAN WSS 并由本机提醒；iOS LAN 进后台断开 | 系统允许时由蓝牙唤醒并本地提醒（best-effort）；用户强杀 App 后无效 |
| 数据方向 | 手机只能读会话投影与结束记录；不能写电脑端数据或触发助手动作 | 同 LAN |

两种链路使用**完全相同的应用层消息**。差别只在发现、承载、加密与分片（§2、§3、§4）。

### 1.1 消息公共格式

除 BLE 传输封装外，所有消息为 UTF-8 JSON：

```json
{
  "v": 1,
  "type": "hello",
  "req_id": "c-01",
  "payload": {}
}
```

- `v`：协议主版本，本规范为 `1`。收到不同主版本 → 回 `error{code:"UNSUPPORTED_VERSION"}` 后断开。
- `type`：消息类型，见 §5。
- `req_id`：可选，客户端生成，字符串 ≤ 32 字符；响应与错误原样带回。电脑端主动推送不带 `req_id`。
- `payload`：按类型定义的对象；未知字段必须忽略（向前兼容），类型错误回 `BAD_REQUEST`。
- 时间：ISO 8601 UTC 毫秒精度（如 `2026-12-16T02:31:08.412Z`）。序号为非负整数，仅在各自作用域内单调递增。
- 字符串长度：按 UTF-8 Unicode 字符计数（不按字节）；超出截断的字段在 §5 标注。
- 二进制字段（nonce、PAKE、base64）统一用 RFC 4648 标准 Base64。

### 1.2 通用错误

```json
{
  "v": 1,
  "type": "error",
  "req_id": "c-01",
  "payload": { "code": "CURSOR_TOO_OLD", "message": "cursor not in event window", "retry_after_ms": 0 }
}
```

`message` 只用于开发诊断，UI 必须按 `code` 显示固定文案。`retry_after_ms` 仅 `RATE_LIMITED` / `PAIR_LOCKED` 使用。完整错误码见 §9。

## 2. 局域网（LAN）传输

### 2.1 监听与地址

- `agentbell-linkd` 仅在局域网可达接口（私有 IPv4、IPv6 ULA / link-local）上监听 TCP，默认 `47820`；不得绑定 `0.0.0.0` 于公网接口，不做 UPnP / 端口映射。插件启动时若默认端口被占用，可顺延到下一个可用端口，并把实际端口写入本机运行状态文件（`0600`）。
- WebSocket 路径 `/agentbell/v1`，子协议 `agentbell.v1`；只接受 `wss`。不接受明文 Upgrade，不提供明文降级。
- TLS 1.3，密钥交换 X25519（或 P-256），AEAD `TLS_AES_128_GCM_SHA256` / `TLS_CHACHA20_POLY1305_SHA256`。证书为自签 P-256 证书，CN 为 `agentbell/<host_id>`，有效期 10 年；首次启动生成，私钥保存在本机 `0600` 文件。证书轮换后指纹变化，已配对手机需要重新配对。
- 不校验系统 PKI 链；手机只校验 §2.2 的证书指纹、后续的 `hello` 主机身份与设备令牌。

### 2.2 证书指纹固定

- 指纹 = `SHA-256(DER(leaf_certificate))` 的 64 位小写十六进制。
- 配对二维码与 `agentbell-dsh pair` 终端展示的指纹必须与手机计算值一致；展示格式分组为 8 组 4 字符（仅展示，传输为裸 64 位 hex）。
- 任何情况下（首次配对、重连、发现地址变化、手动输入地址）指纹不匹配 → 立即断开，显示「电脑证书指纹不一致」，**不得**提供「仍然继续」。
- 手机按 `host_id` + 指纹匹配电脑；同一 `host_id` 出现新指纹时按新电脑处理并拒绝自动连接，直到用户重新配对。

### 2.3 mDNS 服务发现

- 服务类型：`_agentbell._tcp.local`；实例名：`<display_name> (<host_id 后 6 位>)`（系统自动处理重名）。
- TXT 记录（键=值，不包含任何令牌、配对 secret 或会话数据）：

| 键 | 示例 | 说明 |
|---|---|---|
| `host_id` | `host_9f3a6c1e2b7d4a80` | 主机公开短 ID |
| `name` | `MacBook-Pro` | 显示名，≤ 32 字符 |
| `agent` | `dsh` | 连接器类型 |
| `v` | `1` | 协议主版本 |
| `port` | `47820` | 实际监听端口 |
| `pairing` | `0` / `1` | 是否处于配对窗口；不暴露配对码 |

- 配对窗口期间广播 `pairing=1`；窗口关闭即更新为 `0`。已配对手机在 mDNS 不可用的网络中使用最近一次成功的 `IP:端口` 或二维码内的地址。
- TXT 仅用于选择候选地址；攻击者可伪造 TXT，连接仍必须通过证书指纹与设备令牌。
- App 在前台且选择自动/局域网时启动 mDNS 浏览；进入后台立即停止。

### 2.4 连接生命周期

1. 手机按 `host_id` 找到候选地址（或使用保存地址），建立 TCP → TLS（校验指纹）→ WebSocket（子协议 `agentbell.v1`）。
2. 手机在 5 秒内发送 `hello`（已配对）或 `pair.request` / `pair.pake`（配对窗口内）。未收到首条合法消息的连接在 10 秒后关闭。
3. 握手成功后按 §5 进行推送与确认。
4. 心跳：手机每 30 秒发送 `ping`，电脑立即回 `pong`；连续 3 次未收到任何帧（约 90 秒）视为断开并关闭。电脑端 120 秒未见任何手机帧同样关闭。
5. 任何协议错误按 §9 处理；`RATE_LIMITED` 期间电脑端可暂缓读取并不主动发业务数据。
6. 手机退到后台：默认立即发送 WebSocket Close（`1000`）并停止心跳与 mDNS，电脑端清理该连接，不把它计为在线。例外：Android 后台守候（P0 实验性、用户显式开启）可保留进入后台前已建立的 LAN WSS 连接与心跳，以本地通知提醒；后台不发起新的 mDNS/BLE 扫描或重连，链路断开后回前台补齐。关闭守候、退出应用或划掉任务后恢复默认行为；iOS 不提供等价开关。
7. 一个手机同一 `device_id` 只允许一条活动连接；新连接建立后，旧连接收到 Close `4001`（`REPLACED`）。

## 3. 蓝牙（BLE）传输

### 3.1 角色与 GATT 服务

- 电脑 `agentbell-linkd` 作为 GATT Server / 外设；手机 App 作为 GATT Client / Central。BLE 4.2 及以上，支持 LE Secure Connections，建议 2M PHY。
- 自定义 128 位 UUID：

| 项 | UUID | 属性 |
|---|---|---|
| 服务 | `a9e0b001-7c3d-4f6e-9b1a-2d5c8e7f4a10` | Primary Service |
| RX（手机 → 电脑） | `a9e0b002-7c3d-4f6e-9b1a-2d5c8e7f4a10` | Write With Response（加密、需 LE Secure Connections） |
| TX（电脑 → 手机） | `a9e0b003-7c3d-4f6e-9b1a-2d5c8e7f4a10` | Notify（加密、需 LE Secure Connections） |
| Device Info（只读，可选） | `a9e0b004-7c3d-4f6e-9b1a-2d5c8e7f4a10` | 固定值 `agentbell/1`，不含主机标识 |

- 特征值上不写设备令牌、会话数据或配对 secret；未通过 LE Secure Connections 加密的读写请求由协议栈拒绝并返回 Insufficient Encryption / Authentication。系统是否弹出配对确认由平台决定，文案不得承诺「完全无系统配对弹窗」。
- 写入使用 Write With Response 以获得流控与背压；电脑端不并发处理多条写入。手机、电脑每片写入后等待响应再发下一片；通知按协商 MTU 连续发送，并在缓冲满时暂停，由协议栈流控。

### 3.2 广播

- 广播数据：Service UUID（上表服务 UUID），可选 Service Data（仅配对模式，`[version:u8=1][host_id ASCII]`）。**不**广播配对码、设备令牌、主机名、会话数量或任何会话内容。
- **配对模式**：`agentbell-dsh pair` 打开窗口后开始可连接、通用可发现广播，包含 Service Data；窗口关闭立即停止包含 `host_id` 的 Service Data。
- **重连模式**：不写 `host_id`，只广播服务 UUID 并保持可连接；已配对手机的 OS 可通过保存的外设标识重连。手机主动扫描只在 App 前台（`auto` 未找到 LAN 且需要 BLE，或用户选择 BLE）或配对页发生，单次 ≤ 8 秒；后台不发起扫描。
- 配对窗口外，未配对手机不得连接后读取任何业务数据；`hello` 鉴权失败前电脑只允许 `pair.*`（仅在窗口内）与 `hello` 两条路径。

### 3.3 分片封装（ABF，AgentBell BLE Frame）

每条 GATT 写入或通知携带一个 ABF 分片；业务消息为 UTF-8 JSON 字节后先做 §3.4 安全封装，再分片。

```
+--------+--------+--------+--------+-------------------+
| ver(1) | flags  | frag_idx(2, BE)  | payload (≤ MTU-3-4)|
+--------+--------+--------+--------+-------------------+
```

- `ver = 0x01`。
- `flags`：`0x01` 起始（START）、`0x02` 结束（END）；单分片消息同时置两标志；其余为 `0x00`。
- `frag_idx`：从 0 开始，每条消息独立计数，无符号 16 位大端。
- `payload` 长度 ≤ `ATT_MTU - 3 - 4`；默认 ATT MTU 247 时每片业务 240 字节；MTU 23 时每片 16 字节（仍须工作，不拒绝）。
- 最大重组消息 = 16 KiB（安全封装后的 JSON 字节）。超过即丢弃并回 `error{PAYLOAD_TOO_LARGE}`（若已有安全上下文）。
- 首片必须是 `frag_idx=0` 且带 START；接收端只在接收一条消息时接受连续递增的分片；序号跳变、超长、无起始的中间片 → 丢弃当前消息，回 `error{BAD_FRAGMENT}`，双方回到消息边界；若丢弃的是增量/快照，手机随后触发 `resync`。握手阶段出现该错误直接断开。
- 不同方向独立重组缓冲；各自同一时刻只允许一条未完成消息。重组缓冲 10 秒未完成则丢弃（下次分片同样触发 `BAD_FRAGMENT`）。

### 3.4 BLE 应用层鉴权与加密

BLE 链路由 LE Secure Connections 加密；由于 OS 的 GATT 加密不证明对端就是已配对的那台手机，应用层再做设备令牌鉴权与消息认证。

1. 手机连接并订阅 TX，发送 `hello {device_id, token, link:"ble", client_nonce}`（§5.2）。`hello` 是唯一允许携带设备令牌的消息，仅在 LE SC 加密链路上发送，通过 Write With Response 写入 RX；电脑不记录其值。
2. 电脑验证令牌（加盐哈希、常量时间比较）与设备绑定；成功后在 `hello.ok` 中带 `server_nonce`（16 字节随机），失败按 §9 返回错误并断开。
3. 为支持应用层帧认证，电脑端在签发令牌时额外派生并保存 `ble_root`（不保存明文令牌）。手机端用同一公式从令牌导出：

   `ble_root = HKDF-SHA256(ikm=token_bytes, salt=UTF8("agb:v1:ble-root"), info=UTF8(host_id + ":" + device_id), length=32)`

   `token_bytes` 为令牌原始 32 字节（不是 Base64url 文本）。`ble_root` 的敏感级别等同设备令牌，存于手机 Keychain / Keystore；电脑端保存在本机数据库，仅用于 BLE 帧校验，不能用于 LAN `hello` 鉴权，也不能还原令牌。
4. 每次 BLE 连接由双方 nonce 派生会话密钥：

   `k_ble = HKDF-SHA256(ikm=ble_root, salt=client_nonce || server_nonce, info=UTF8("agb:v1:ble-session:" + host_id + ":" + device_id), length=32)`

5. 握手完成后的每条应用消息（两个方向）封装为二进制：

```
+------------+----------------------+----------------------+
| t (4, BE)  | JSON 消息字节         | hmac (32)            |
+------------+----------------------+----------------------+
```

`hmac = HMAC-SHA256(k_ble, t || JSON_bytes)`。`t` 为每个发送方独立维护的无符号 32 位计数器，首条鉴权消息 `t=0`，每条消息加 1，不复用、不允许跳号。接收端维护 `last_t`；第一次接受 `t=0` 起，之后只接受恰好 `last_t+1` 的值；乱序或重复即丢弃并请求 `resync`（增量）或断开（握手/控制消息）。

6. 非 `hello` 消息在安全上下文建立前一律拒绝（`NOT_AUTHENTICATED`）。`hello.ok` 本身不封装 HMAC；手机收到后用自己派生的 `k_ble` 验证随后一条消息的 HMAC，失败即断开并清除上下文。`hello.ok` 必须与 `hello` 在同一连接、且 `client_nonce` 匹配时接受。

> 实现备注：`ble_root` 是签发令牌时派生的对称校验材料，即使泄漏也只影响该设备的 BLE 帧认证，不能还原令牌或用于 LAN 认证。该字段与 `token` 一样不进入日志与通知。

### 3.5 连接参数与心跳

- 手机在连接建立后请求连接参数：活跃（收到消息后 5 秒内）使用 Interval 30–50 ms、Peripheral Latency 0、Supervision Timeout 4 s；空闲（>5 秒无消息）可协商到 Interval 200–500 ms，Latency 0–1、Supervision Timeout 6 s。具体数值由手机系统决定，电脑端接受。
- 应用层心跳：任一方向空闲 60 秒发送 `ping`，对方回 `pong`；连续 2 次心跳未回（约 180 秒）视为断开并清理连接。
- 手机与电脑断开后，手机端 `LinkManager` 在前台按 §7.3 退避重连；后台时不主动扫描/重连（除非系统按已保存外设恢复 BLE 连接且 App 仍能运行）。Android 后台守候只保留进入后台时已建立的活动链路，不发起新的 LAN/BLE 连接。
- BLE 上 `turn.ended` 优先于快照分块与进度推送；同一连接有未完成快照时，新 `turn.ended` 先发（手机可先提示），快照继续传完后原子替换会话；结束记录按 `event_id` 立即写入收件箱，不等待快照。

## 4. 配对与信任建立

### 4.1 配对材料

`agentbell-dsh pair` 每次打开一个配对窗口（5 分钟）：

| 材料 | 生成 | 呈现 | 存储 |
|---|---|---|---|
| `host_id` | 首次安装生成，`host_` + 16 位小写 hex | 终端状态、二维码、mDNS TXT | 本机持久化 |
| `pairing_id` | 每次配对 `pair_` + 16 位小写 hex | 二维码 / CLI | 配对记录；成功后删除或标记已用 |
| `claim_secret` | 256 bit 随机，Base64url 无填充 43 字符 | 仅二维码 | 只存 SHA-256 哈希，TTL 内有效 |
| 8 位手动码 | 80 bit 随机取前 40 bit，Crockford Base32（去掉 I/L/O/U），格式 `XXXX-XXXX` | 仅终端 | 只存经 PAKE 验证所需的盐与校验值 |
| 设备令牌 | 每台手机 256 bit 随机，Base64url 43 字符 | 仅配对响应 | 手机 Keychain/Keystore；电脑存加盐哈希 |
| `ble_root` | 见 §3.4，由设备令牌派生 | 不展示 | 手机与电脑（按敏感材料保护，不含明文令牌） |

- 每个配对记录最多 5 次失败尝试；计数写入 SQLite（事务），进程重启不清零；失败 5 次后该 `pairing_id` 立即作废（`PAIR_LOCKED`），需重新运行 `pair`。窗口结束或配对成功后立即失效；已成功的二维码不能再次使用。
- 终端不打印、日志不记录 `claim_secret`、手动码或设备令牌。
- 旧二维码截图在 TTL 后失效。

### 4.2 二维码内容

```text
agentbell://pair?v=1&host_id=host_9f3a6c1e2b7d4a80&name=MacBook-Pro&pairing_id=pair_ab12cd34ef56ab78&secret=CLAIM_SECRET&lan=192.168.1.23:47820&fp=CERT_FINGERPRINT_HEX&ble=1
```

- `lan` 与 `fp` 可因电脑无局域网能力或用户选择仅 BLE 而省略；`ble=0/1` 表示窗口内是否有可用的 BLE 外设广播。`name` 需 URL 编码。
- 二维码不包含设备令牌、主机长期密钥或会话数据。手动码路径不使用二维码。
- 手机解析后展示确认页：电脑名、`host_id` 短哈希、`lan` 地址、证书指纹分组显示、是否可用 BLE、权限「只读会话元数据」、以及「仅在局域网/蓝牙直连，不经过云端」；用户点确认后才发起配对。

### 4.3 配对流程 A：扫码（LAN）

1. 手机 `pair.request`（§5.1）经 TLS WebSocket 发送；`method:"qr"`，带 `pairing_id`、`claim_secret`、设备信息。
2. 电脑端校验窗口未过期、配对记录未使用、secret 哈希匹配且尝试次数 < 5；成功则原子地把该记录标记为已用，生成 `device_id`（`dev_` + 16 hex）与 `token`，保存 `hash(salt||token)` 与 `ble_root`（若同时支持 BLE），关闭配对窗口与 mDNS/BLE 配对广播。
3. 回 `pair.ok`，包含 `device_id`、`token`、`host`、`epoch`、`head_seq`、`policy`（与 `hello.ok` 相同）。手机写入 Keychain/Keystore 后即可发 `hello` 建立正常会话。
4. 之后该手机只用 `hello` 鉴权，不再使用配对 secret。

### 4.4 配对流程 B：手动码

适用于无法扫码（相机不可用、终端无法显示二维码）。8 位码只有 40 bit 熵，禁止直接明文传输作为认证凭据，必须走 PAKE。

1. 手机在前台发现 `pairing=1` 的电脑（mDNS）或 BLE 广播（含 `host_id`）并让用户选择；用户也可手动输入电脑地址（LAN）。mDNS / 发现结果可能被伪造，下面的 PAKE 与指纹确认负责防护。
2. 双方以手动码（去掉连字符与大写归一化）作为 PAKE 密码，运行 SPAKE2（建议 P-256 + SHA-256；具体套件在实现前由密码学评审锁定并在 `doctor` 输出中标注）。角色：手机 = A（发起方），电脑 = B。消息 `pair.pake`：
   - 手机 → 电脑：`{pairing_id, step:"start", msg: base64, device:{name, platform, app_version}}`
   - 电脑 → 手机：`{step:"reply", msg: base64, salt: base64, confirm: base64}`
   - 手机 → 电脑：`{step:"confirm", confirm: base64, proof: base64}`
   - 确认值与证明由 PAKE 共享密钥经 HKDF-SHA256（`info="agb:v1:pair"` + `pairing_id` + 两个 PAKE 消息）计算：`confirm = HMAC(K, "confirm"||transcript)`；`proof = HMAC(K, "proof"||pairing_id||device_id)"`。使用常量时间比较。
3. 手机在 TLS 连接建立后显示它实际看到的证书指纹（BLE 无此项），用户与电脑终端上的指纹短哈希比对后确认；指纹不一致则停止。
4. 验证通过后发 `pair.complete`（含 `pairing_id`、`device_id`、`proof`），电脑核对 `proof` 后签发令牌并回 `pair.ok`（同 §4.3）。失败计入尝试次数；第 5 次失败作废该配对记录并回 `PAIR_LOCKED`。
5. PAKE 实现对时序侧信道与错误信息的处理须与所选套件一致；错误统一返回 `PAIR_FAILED`，不区分「码错」与「会话失效」之外的细节。

### 4.5 配对流程 C：BLE（二维码或手动码）

1. 手机扫描处于配对模式的 BLE 广播：若来自二维码，按 `host_id` 匹配 Service Data；若手动码，列出候选让用户选择（显示广播中的短 ID 与用户可读形式，最终名称以 `pair.ok` 为准）。
2. 连接并订阅 TX，等待 LE Secure Connections 加密建立（系统需要确认时由用户确认）；加密未建立前不发送配对材料。
3. 二维码路径：发送 `pair.request`（方法 `qr`）；手动码路径：按 §4.4 运行 PAKE + `pair.complete`。两条路径成功后电脑返回 `pair.ok`，并立即停止配对模式广播。
4. 手机用设备令牌发送 BLE `hello`（含 `client_nonce`）；按 §3.4 派生 `k_ble` 并验证第一条安全消息。

### 4.6 令牌、设备与吊销

- 每台手机独立 `device_id` 与 `token`；同一手机重新配对会得到新令牌，旧令牌作废（提示用户先在电脑用 `agentbell-dsh unpair <device_id>` 清理旧记录，或重新配对后由手机端「解绑」清理旧记录）。
- 电脑端 `agentbell-dsh devices`：列出已配对设备（名称、平台、配对时间、最后确认游标），不输出令牌与配对材料。
- 电脑端 `agentbell-dsh unpair <device_id>`（`--all` 解除全部设备）：撤销记录，之后以 `TOKEN_REVOKED` 拒绝该令牌；若该设备在线，电脑端关闭连接（LAN Close `4003`，BLE 断开），手机端收到该错误后清除本地令牌与游标，该电脑的会话缓存保留 7 天供离线查看。
- 手机端「解除绑定」：只在本地解除；若当前在线，尽力发送 `unpair {device_id}`（电脑端仅允许解绑当前已鉴权设备自己，回 `unpair.ok` 后清除记录并关闭连接）；若不在线，由用户在电脑端执行 `agentbell-dsh unpair`。无论发送是否成功，手机都清除本地令牌、nonce 与游标。
- 电脑端数据重置（删除数据库/密钥）：生成新 `epoch` 与新 `host_id`；手机按新电脑重新配对，旧电脑缓存需手动移除。

## 5. 应用层消息

### 5.1 配对消息（仅配对窗口内）

| 类型 | 方向 | payload |
|---|---|---|
| `pair.request` | 手机→电脑 | `{pairing_id, method:"qr", secret, device:{name, platform, app_version}}` |
| `pair.pake` | 双向 | `{pairing_id, step:"start"|"reply"|"confirm", msg?, salt?, confirm?, proof?}`（§4.4） |
| `pair.complete` | 手机→电脑 | `{pairing_id, device_id, proof}` |
| `pair.ok` | 电脑→手机 | `{device_id, token, host:{host_id,name,agent:"dsh",app_version}, epoch, head_seq, policy:{notify_on_aborted, share_summary}, ble_enabled}` |

`name` 是手机设备名，≤ 40 字符、去除控制字符；`platform` ∈ `android` / `ios`。`host.name` ≤ 32 字符。`token` 只在 `pair.ok` 中出现一次。

配对窗口外收到 `pair.*` → `PAIR_WINDOW_CLOSED`。窗口内电脑只接受 `pair.*` 与 `hello`；其余类型 → `PAIRING_REQUIRED`。

### 5.2 会话建立与游标

**`hello`**（手机 → 电脑，两种链路通用）

```json
{
  "v": 1, "type": "hello", "req_id": "c-01",
  "payload": {
    "device_id": "dev_5c2e9a1047b3f681",
    "token": "BASE64URL_DEVICE_TOKEN",
    "link": "lan",
    "cursor": { "epoch": 7, "seq": 120 },
    "client_nonce": "BASE64_16_BYTES",
    "app_version": "0.1.0"
  }
}
```

- `cursor` 可省略（首次连接或手机本地无游标）。`client_nonce` 在 BLE 为必填；LAN 可省略。
- 设备令牌必须来自 `Authorization` 等价的安全通道；本协议只允许放在 `hello.payload.token`，不得放在 URL、mDNS、日志或通知中。LAN 下整条连接由 TLS 保护；BLE 下按 §3.4 且仅在该连接的首条消息中发送。

**`hello.ok`**（电脑 → 手机）

```json
{
  "v": 1, "type": "hello.ok", "req_id": "c-01",
  "payload": {
    "host": { "host_id": "host_9f3a6c1e2b7d4a80", "name": "MacBook-Pro", "agent": "dsh", "app_version": "0.2.0" },
    "device_id": "dev_5c2e9a1047b3f681",
    "epoch": 7,
    "head_seq": 120,
    "server_time": "2026-12-16T02:31:08.412Z",
    "server_nonce": "BASE64_16_BYTES",
    "policy": { "notify_on_aborted": false, "share_summary": false },
    "dedupe_ttl_days": 7
  }
}
```

- 游标有效（`cursor.epoch == epoch` 且 `0 ≤ cursor.seq ≤ head_seq` 且 `head_seq - cursor.seq` 未超过事件日志窗口）→ 电脑按 `host_seq` 顺序补发增量，最后一条的 `seq` 等于 `head_seq`。
- 游标缺失、`epoch` 不同或过旧 → 电脑在 `hello.ok` 后立即发送：

```json
{ "v": 1, "type": "resync", "payload": { "epoch": 7, "head_seq": 120, "reason": "CURSOR_TOO_OLD" } }
```

- 手机收到 `resync`（或发现 `seq` 跳号、快照失败）→ 丢弃本机该电脑的会话投影与游标（结束记录与偏好保留）→ 发 `snapshot.get`。
- 旧令牌、被吊销、缺少令牌 → `error{code:"TOKEN_REVOKED" | "NOT_AUTHENTICATED"}` 后断开；手机 UI 显示「已在电脑端解绑，需重新配对」，不自动重试配对。

**`snapshot.get`**（手机 → 电脑）

```json
{ "v": 1, "type": "snapshot.get", "req_id": "c-02", "payload": { "epoch": 7, "chunk_bytes": 46080 } }
```

`chunk_bytes` 为期望的每块 JSON 大小：LAN 取 46080，BLE 取 10240（为 base64 约 4/3 的膨胀与字段开销留余量，确保安全封装与 ABF 分片后 ≤ 16 KiB）。电脑可下调但不得上调到使 BLE 单消息超过 16 KiB。

**快照序列**（电脑 → 手机；只含当前投影与最近结束记录）：

```json
{ "v": 1, "type": "snapshot.begin", "payload": { "snapshot_id": "snap_01", "epoch": 7, "head_seq": 120, "chunk_count": 3, "generated_at": "2026-12-16T02:31:09.000Z" } }
{ "v": 1, "type": "snapshot.chunk", "payload": { "snapshot_id": "snap_01", "index": 0, "data": "BASE64_JSON_BYTES" } }
{ "v": 1, "type": "snapshot.end", "payload": { "snapshot_id": "snap_01", "digest": "SHA256_HEX_OF_CONCATENATED_CHUNK_BYTES" } }
```

- 快照 JSON（分块前；按 `sessions` 字典序与 `turns` 的 `host_seq` 升序排列，保证 digest 可复现）：

```json
{
  "sessions": [ /* SessionView，见 §5.3，最多 100 条；超过时只含最近活跃 100 条，活动会话必含 */ ],
  "turns": [ /* TurnRecord，见 §5.4，最近 200 条，按 seq 升序 */ ]
}
```

- 手机按 `snapshot_id` 收齐所有 `snapshot.chunk`，校验 `index` 连续、数量等于 `chunk_count`、拼接后 SHA-256 等于 `digest`。全部通过才在一个本地事务里替换该电脑的会话投影与游标（`cursor = {epoch, seq: head_seq}`）；结束记录按 `event_id` 合并（不删除更旧的本地收件箱记录，除非超过 7 天/200 条）。任何一项失败 → 丢弃该快照，最多重试 2 次，之后退避并显示同步错误。
- 快照进行中收到增量（`seq > head_seq`）：先缓存（最多 200 条，按 seq 排序）；快照原子应用后再按序应用缓存。收到 `seq ≤ head_seq` 的增量忽略（`head_seq` 是快照覆盖点）。
- 电脑端同一时刻只允许 1 个未完成快照；新的 `snapshot.get` 会取代旧快照并分配新 `snapshot_id`；旧 `snapshot_id` 的分块随后到达时手机忽略。

**`ack`**（手机 → 电脑）

```json
{ "v": 1, "type": "ack", "payload": { "epoch": 7, "seq": 120 } }
```

手机在本地事务提交后发送，表示该电脑的增量已应用到 `seq`；最多每 2 秒或每 50 条发送一次，重连后以最新值再发一次。电脑据此更新该设备确认游标，不删除事件日志。`ack.seq > head_seq` 或 `epoch` 不符 → 忽略并记诊断日志，不改变状态。

**`ping` / `pong`**

```json
{ "v": 1, "type": "ping", "req_id": "c-03", "payload": { "host_time": "2026-12-16T02:31:10.000Z" } }
{ "v": 1, "type": "pong", "req_id": "c-03", "payload": { "host_time": "2026-12-16T02:31:10.012Z" } }
```

`host_time` 用于手机估计电脑时钟偏移（§6.1）。`pong` 原样带回 `req_id`；手机不要求 `pong` 携带任何业务数据。

**`unpair`**（手机 → 电脑，提示性）

```json
{ "v": 1, "type": "unpair", "payload": { "device_id": "dev_5c2e9a1047b3f681" } }
```

仅允许解除当前已鉴权设备自己；电脑回 `unpair.ok` 后清除该令牌并关闭连接。吊销其他设备只能通过电脑 CLI。

### 5.3 增量推送：会话投影

**`session.upsert`**（电脑 → 手机）：会话投影全量替换该 `session_id` 的本地投影。

```json
{
  "v": 1, "type": "session.upsert",
  "payload": {
    "seq": 118,
    "epoch": 7,
    "session": {
      "session_id": "ses_3a7f",
      "title": "修复登录接口的超时问题",
      "agent": "dsh",
      "origin": "user",
      "state": "running",
      "turn": 42,
      "started_at": "2026-12-16T02:29:35.000Z",
      "last_activity_at": "2026-12-16T02:31:07.250Z",
      "activity": { "text": "运行测试中", "step": 3, "tool_calls": 8 },
      "parent_session_id": null
    }
  }
}
```

- `SessionView` 字段：`session_id`（`ses_` + 小写十六进制/短 ID，≤ 64）、`title`（≤ 120 字符，移除控制字符）、`agent`（首版固定 `"dsh"`）、`origin`（`"user"` | `"derived"`）、`state`（`"running"` | `"waiting_input"` | `"idle"` | `"error"`）、`turn`（非负整数，最近一次已知轮次号，未知为 0）、`started_at`（当前 active 轮的开始时间；无 active 轮时为最近一次结束轮次的开始时间；未知为 `null`）、`last_activity_at`、`activity`（`{text ≤ 80 字符, step ≥ 0, tool_calls ≥ 0}` 或 `null`；`text` 由电脑端从步骤/工具名归约，不得包含工具参数）、`parent_session_id`（派生会话的父会话；无则 `null`）。
- 会话静音 `muted` 是手机本地偏好，不在协议中传递。
- 更新来源：DSH 收到用户输入、步骤开始/完成、工具调用前后、轮次结束（先 `session.upsert` 后 `turn.ended`）。进度最多每会话每 1 秒 1 条；状态迁移（开始、等待输入、结束）立即发送。相同字段快照去重不发送。
- 版本：手机按 `seq` 规则应用；`seq` 不符直接触发 `resync`，不应用。

**`session.removed`**（电脑 → 手机）

```json
{ "v": 1, "type": "session.removed", "payload": { "seq": 119, "epoch": 7, "session_id": "ses_3a7f", "reason": "deleted" } }
```

- 触发：DSH 侧删除会话、电脑端投影清理（空闲 7 天或超过 100 条上限）或重置 `epoch`（后者走 `resync`）。手机删除该会话投影并停止显示；收件箱中的历史结束记录保留到自身保留期。
- 若该 `session_id` 后续再次出现（不应发生），按新会话处理。

### 5.4 增量推送：结束记录

**`turn.ended`**（电脑 → 手机）

```json
{
  "v": 1, "type": "turn.ended",
  "payload": {
    "seq": 120,
    "epoch": 7,
    "record": {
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
  }
}
```

- `event_id = sha256("agb:v1:" + host_id + ":" + session_id + ":" + turn)` 的前 32 位小写十六进制；同时作为 `notification_id`。`(host_id, session_id, turn)` 唯一。
- `result` ∈ `"completed"`（本轮正常完成） / `"failed"`（出错） / `"cancelled"`（系统或外部中断） / `"aborted"`（DSH 标记为中止，含用户主动停止或运行环境取消）。`turn/end` 带 `reason:"forked"` 时不产生记录。
- `summary`：默认 `null`。仅当电脑端 `shareSummary=true` 且生成成功时为字符串（≤ 160 字符，纯文本，去除控制字符）；否则为 `null`。手机只读展示。
- `session_title` 为结束时标题快照，≤ 120 字符；缺失时手机可回退到会话投影标题或 `会话 <session_id 后 6 位>`。
- `occurred_at`：DSH 持久化 `turn/end` 事件的发生时间（`SessionEvent.time`，UTC）；`duration_ms`：`occurred_at - 同轮 turn/start 时间`，缺失或为负时为 `null`。电脑端不得用发送时刻或墙钟观察时间替代发生时间。
- 记录不可变。重复发送同一记录时手机按 `event_id` 忽略；同一 `(host_id, session_id, turn)` 出现不同 payload 视为协议错误，手机保留先到记录并记录诊断。
- 通知策略与是否提醒完全由手机按 §6 决定；电脑端不因手机未确认而重发，也不发送「提醒」类消息。

### 5.5 事件日志与 `host_seq`

- 电脑端每次状态变更分配一个持久化递增的 `host_seq`（SQLite 事务内，与变更同一提交）；同一 `seq` 只出现在一条增量消息中（`session.upsert`、`session.removed` 或 `turn.ended`）。
- 当前投影可随时由快照重建；最近 2,000 条增量事件保留 7 天，任一先到即清理。清理后游标低于最小保留 `seq - 1` 的手机走 `resync`。
- `epoch` 是正整数，在主机数据首次创建时生成、数据重置时至少加 1，并随主机数据持久化；正常重启、升级不改变 `epoch`、`host_id` 与 `host_seq`。
- `turn.ended` 与其触发它的 `session.upsert` 必须都进入事件日志；快照的 `head_seq` 是包含两者之后的值。

### 5.6 电脑端策略变更

**`policy.updated`**（电脑 → 手机；进入增量事件日志并占用一个 `host_seq`）

```json
{
  "v": 1, "type": "policy.updated",
  "payload": {
    "seq": 121, "epoch": 7,
    "policy": { "notify_on_aborted": false, "share_summary": false }
  }
}
```

- 触发：电脑端修改 `notifyOnAborted` 或 `shareSummary`。电脑在同一本地事务里更新设置、事件日志与快照摘要（`shareSummary=false` 时清空所有已存摘要），再提交本消息；提交后不重写已发出的 `turn.ended`。
- 手机在应用该消息的本地事务里更新 `hosts.policy_json`；若 `share_summary=false`，同时把该主机所有本地 `turns.summary` 置空并刷新收件箱/详情。结束记录本身与已读状态不变。
- 已经在系统通知中心展示的历史通知不受影响；手机在设置页说明「关闭摘要只清除 App 内摘要」。`aborted` 提醒资格按新策略从下一条 `turn.ended` 起生效。
- 快照不重复携带策略，最新值始终以 `hello.ok` / `pair.ok` 与后续 `policy.updated` 为准。

### 5.7 手机端本地数据与通知资格

手机本地 SQLite（逻辑表）：

| 表 | 关键列 | 说明 |
|---|---|---|
| `hosts` | `host_id`, `name`, `epoch`, `cursor_seq`, `cert_fp`, `last_addr`, `ble_id`, `link_mode`, `policy_json`, `last_seen_at` | 每台已配对电脑；令牌不在此表 |
| `sessions` | `host_id`, `session_id`, `title`, `agent`, `origin`, `state`, `turn`, `started_at`, `last_activity_at`, `activity_json`, `parent_session_id` | 最近快照投影；`muted` 单独存本地偏好 |
| `turns` | `event_id`, `host_id`, `session_id`, `session_title`, `agent`, `turn`, `result`, `occurred_at`, `duration_ms`, `summary`, `seq`, `read_at` | 收件箱与详情；`event_id` 主键 |
| `notified` | `notification_id`, `notified_at` | 最近 200 个，防重复提醒 |
| `prefs` | 键值 | 全局开关、静音时段、会话静音、结果类型、专注过滤 `focusedOnly`（默认 `true`，仅本机）、后台守候、连接模式、屏幕方向 `screen_orientation`（`system` 默认 / `portrait` / `landscape`，仅本机）、主题（固定深色） |
| `pending_snapshot` | `host_id`, `snapshot_id`, `chunk_count`, `received` | 未完成快照；进程重启可丢弃并重拉 |

令牌存于 Android Keystore（加密后）与 iOS Keychain（`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`）。`ble_root` 与令牌同保护级别。

`screen_orientation` 只影响手机端布局与原生方向掩码，不同步到电脑端，也不参与通知资格判断；原生壳层另存一份镜像供首帧读取。屏幕旋转、切换方向偏好或窗口尺寸变化不改变连接、游标、`seq`、去重和配对状态，不产生协议消息，也不触发补齐/同步。

`focusedOnly` 也只在本机生效：开启时仅当前焦点会话（`agentbell.focus.sessionId`）的结束事件可进入通知/App 内横幅资格判断；其他会话的结束仍写入结束记录并参与安静计数，不改变协议字段、游标或去重。

**通知资格（全部满足才提醒）**：

1. App 本地 `notifications_enabled = true` 且系统通知权限已授予；会话未被静音；当前处于允许的结果类型（`completed` / `failed` / `cancelled` 可分别开关；`aborted` 只有 **同时**满足手机允许且电脑端 `policy.notify_on_aborted = true` 才提醒）。
2. 不在静音时段（按手机本地时区，支持跨午夜与「仅工作日」P1）。
3. 事件足够新：`age = (phone_now - offset) - occurred_at`；`offset` 为最近一次 `hello.ok.server_time` / `pong.host_time` 与收到时手机时间之差，并在会话内用最小 RTT 样本更新。`age > 120_000 ms` 或 `age < -120_000 ms` 时只写入收件箱不提醒（时钟不可信同样只入收件箱）。
4. App 处于后台/锁屏且本地通知可送达；App 在前台时**不发系统通知**，仅更新列表与 App 内横幅。

**通知权限**：不在首次启动或配对介绍页请求，在配对成功后、第一次进入「提醒」设置或第一次开启 Android 后台守候时请求。

**去重**：`turns.event_id` 主键 + `notified.notification_id` 最近 200 条。重复 `turn.ended` 不改变 `read_at`、不再次触发本地通知。

**保留策略**：打开 App 时清理 `turns` 中超过 7 天或每台电脑超过 200 条的记录，并清理 `notified` 超过最近 200 条的记录；清理不影响电脑端事件日志。

## 6. 通知与状态判定规则（手机端）

### 6.1 时钟校正

- 每次成功建立连接后，手机记录 `offset = phone_receive_time - host_time`（用 `hello.ok.server_time`），并在每个 `pong` 用最小 RTT 样本更新：`offset = phone_receive_time - host_time - rtt/2`。
- 新鲜度始终用校正后的主机时间计算；未完成校正前，对任何来自补齐/快照的结束记录只入收件箱，不提醒。当前活动连接的首条实时 `turn.ended` 若发生在校正后，正常判断。
- 电脑时间明显跳变（连续两次 `pong` 偏差 > 10 秒）时手机更新 offset 并在诊断页提示「电脑时钟变化」；不因此回拨已写入的 `occurred_at`。

### 6.2 结果文案与颜色（固定映射）

| result | 标题 | 正文模板 | 强调色 token |
|---|---|---|---|
| `completed` | 本轮已完成 | 「{会话名}」已完成 · 用时 {时长} | `--ab-success` |
| `failed` | 本轮出错 | 「{会话名}」执行出错 · 用时 {时长} | `--ab-error` |
| `cancelled` | 本轮已取消 | 「{会话名}」已取消 · 用时 {时长} | `--ab-attention` |
| `aborted` | 本轮已中止 | 「{会话名}」已中止 · 用时 {时长} | `--ab-attention` |

- `{时长}` 仅在 `duration_ms` 存在时拼接；`{会话名}` 超过 20 字符时截断并加「…」。
- 颜色只做辅助，必须同时有图标与文案；不依赖红绿差异表达结果。
- 通知的标题与正文由手机本地模板生成；`summary` 若有，只放在详情页摘要区，不放入通知正文（避免锁屏泄露，且保持文案稳定）。

### 6.3 通知行为

- 通知标识与分组：同轮幂等键为 `event_id`。iOS 用 `UNNotificationRequest(identifier: event_id, content.threadIdentifier: session_id)`；Android 用 `NotificationCompat.Builder`，`tag = session_id`（仅作会话分组域）、`id = event_id` 的稳定 32 位散列，并设置 `group = session_id` 分组（系统支持时附 group summary）。同一会话的多轮通知按系统能力分组显示、各轮独立保留；同一 `event_id` 重复到达不重复提醒，不覆盖其他轮的提醒。
- 点击通知 → 打开该 `session_id` 详情并滚动到对应 `turn`；App 前台收到点击后立即重新渲染并触发一次 `hello` 补齐（若当前未连接）。
- 通知动作（P1 可选）：「标记已读」「静音该会话」；P0 只支持点击打开。
- 若系统通知权限被拒绝：不排队提醒；列表内以 App 内横幅与红点提示，设置页显示引导。`notified` 仍记录已展示的 App 内提示，避免重复。
- 无远程推送：手机未运行、被强杀、系统未允许蓝牙后台时，不会有通知；下次打开时超过 120 秒的结束只入收件箱。

## 7. 连接管理、重试与后台行为

### 7.1 链路选择（`auto` / `lan` / `ble`）

- 用户可为每台电脑选择 `auto`（默认）、`lan` 或 `ble`。前台 `auto`：优先已知 LAN 地址 + mDNS，3 秒内未建立则尝试 BLE 扫描（≤ 8 秒）；BLE 连接成功即使用；本次前台会话内不因 BLE 已连接而周期性探测 LAN（省电），下次回到前台重新从 LAN 尝试。前台 `lan`：只用 LAN，不扫描 BLE；前台 `ble`：只用 BLE。
- 已连接 BLE 时，手机不进行 mDNS 浏览与 LAN 连接尝试，除非用户手动切换模式或 App 再次进入前台（`auto` 下）。
- 同一台电脑任意时刻只有一条活动链路；切换链路前先关闭旧链路；切换窗口内的重复事件按 `event_id` 与 `seq` 幂等处理。

### 7.2 断线判定与退避

- LAN：WebSocket Close、TCP/TLS 错误或 90 秒内未收到任何帧（含 `pong`）。BLE：GATT 断开、HMAC 失败、ABF 重组失败或 180 秒无心跳。
- 前台重连退避：立即、1s、2s、4s、8s、16s、30s 封顶；每轮 `auto` 先 LAN 3 秒再 BLE 8 秒。网络/蓝牙可用性变化（ConnectivityManager / NWPathMonitor / CBCentralManager 状态）可提前结束退避立即重试，但同一错误码不短于 1 秒。
- `TOKEN_REVOKED` / `PAIR_LOCKED` / `UNSUPPORTED_VERSION`：不自动重试，显示对应引导。
- `RATE_LIMITED`：按 `retry_after_ms` 等待；`PAIR_FAILED` 不重试同一配对记录。
- 进入后台：默认停止 mDNS、扫描、LAN 连接、重试计时器与心跳；仅当用户开启「后台守候」且平台支持时，保留进入后台前已建立的活动链路/系统恢复或 Android 前台服务；后台不发起新扫描、连接或重连。
- 用户下拉刷新只用一次 `hello` 补齐（若已连接）或重新走连接流程；不轮询接口。

### 7.3 后台与电量约束（协议层）

- 手机后台时不得发送 mDNS 查询、BLE 扫描请求或发起新的 LAN/BLE 连接；默认停止 LAN 心跳。Android 后台守候开启且已建立连接时，按 §2.4 第 6 条仅保留 LAN WSS 的 30 秒心跳（BLE 为 60 秒）与事件驱动帧；链路断开后不重连。
- 电脑端在无连接时不主动重试、不广播 ping；BLE 重连模式仅维持不可发现主机信息的可连接广播，不携带业务数据。
- 快照在后台连接上按 §5.2 完成；单次快照超过 5 秒未结束且 App 进入后台，暂停并在下次前台重新请求（避免后台长时间亮蓝牙/射频）。

## 8. 安全属性汇总

| 属性 | LAN | BLE |
|---|---|---|
| 链路加密 | TLS 1.3（自签证书） | LE Secure Connections |
| 电脑身份 | 证书 SHA-256 指纹固定（二维码/用户核对终端指纹） | 设备令牌 + 会话 HMAC；名称以 `pair.ok` 为准，首次配对需用户确认 |
| 手机身份 | 设备令牌（TLS 内发送） | 设备令牌（LE SC 加密链路上发送）+ 应用层 HMAC |
| 防重放 | TLS + 单调 `host_seq` + `event_id` 去重 | LE SC + `t` 计数器 + `host_seq`/`event_id` 去重 |
| 配对防暴力 | 256-bit secret 或 PAKE + 5 次/5 分钟 | 同左 + 链路层加密 |
| 授权范围 | 只读会话投影与结束记录、自己的 `unpair` | 同左 |
| 日志边界 | 不记录令牌、secret、标题、摘要、正文 | 同左 |

## 9. 错误码

| code | 触发 | 手机端行为 |
|---|---|---|
| `BAD_REQUEST` | JSON 不合法、字段类型/长度错误 | 不重试；记录诊断；开发期修复 |
| `UNSUPPORTED_VERSION` | `v != 1` | 显示「电脑端版本过旧/协议不兼容」，不自动重连 |
| `NOT_AUTHENTICATED` | 未 hello 即发业务消息、缺令牌 | 断开；未配对则引导配对，已配对则重试 1 次后显示需重新配对 |
| `TOKEN_REVOKED` | 令牌无效/被吊销 | 断开，不自动重试；显示「已在电脑端解绑」 |
| `PAIRING_REQUIRED` | 未配对连接发送业务消息 | 断开并引导配对 |
| `PAIR_WINDOW_CLOSED` | 配对窗口已关闭/过期/已用 | 提示重新在电脑上运行 `pair` |
| `PAIR_FAILED` | secret/PAKE 确认不匹配或配对记录无效 | 显示「配对信息不正确或已过期」，不自动重试同一记录 |
| `PAIR_LOCKED` | 连续失败达 5 次 | 提示重新生成配对码；该记录永久作废 |
| `CURSOR_TOO_OLD` | 游标早于事件日志窗口 | 走 `resync` + 快照 |
| `CURSOR_EPOCH_MISMATCH` | `cursor.epoch != epoch` | 走 `resync` + 快照 |
| `SNAPSHOT_INVALID` | 快照块缺失/digest 不符/索引错 | 丢弃，最多重试 2 次，之后退避 |
| `PAYLOAD_TOO_LARGE` | LAN > 64 KiB；BLE > 16 KiB | 丢弃该消息；触发 `resync` 或断开 |
| `BAD_FRAGMENT` | ABF 分片序号跳变/缺起始/超时 | 丢弃未完成消息；触发 `resync`；握手阶段直接断开 |
| `BAD_HMAC` | BLE 安全帧校验失败或 `t` 不连续 | 断开，清除会话密钥；不自动使用该连接重试 |
| `RATE_LIMITED` | 配对、鉴权失败、快照或 BLE 写入过频 | 按 `retry_after_ms` 退避，不立即重连 |
| `PAIR_TIMEOUT`（保留） | 配对握手超时 | 显示配对超时，可重新发起 |
| `INTERNAL` | 未预期错误 | 显示通用错误，记录诊断，指数退避 |

## 10. 限流与资源上限

| 项 | 上限 | 处理 |
|---|---|---|
| LAN 连接数 | 每主机 8 条；每 `device_id` 1 条活动 | 超出回 `RATE_LIMITED` 并关闭；旧连接 `REPLACED` |
| 单设备鉴权失败 | 10 次 / 5 分钟 / 设备 | 暂拒，`RATE_LIMITED`，`retry_after_ms` |
| 配对请求 | 全局 10 次 / 5 分钟；每源 IP 或 BLE 连接 5 次 | `RATE_LIMITED` / `PAIR_LOCKED` |
| 快照请求 | 每设备 1 次 / 10 秒 | `RATE_LIMITED` |
| 事件推送 | 进度 ≤ 1 条/秒/会话；结束记录不限但不重发 | 多余进度合并为最新快照 |
| LAN 帧 | ≤ 64 KiB，入站消息 ≤ 4,096 条/分钟/连接 | 超限关闭连接 |
| BLE 消息 | ≤ 16 KiB（安全封装后）；手机写入 ≤ 10 条/秒，单条未完成超时 10 秒 | `PAYLOAD_TOO_LARGE` / `RATE_LIMITED` / 丢弃 |
| 事件日志 | 7 天 / 2,000 条（先到为准） | 超出清理；旧游标走快照 |
| 快照 | 会话 ≤ 100、结束记录 ≤ 200、每块 ≤ 45 KiB（BLE 10 KiB，均为 JSON 字节），消息仍受 16 KiB 上限约束 | 超出由电脑端按最近活跃截断 |

## 11. 版本兼容与兼容性测试要点

- 主版本不兼容直接拒绝（`UNSUPPORTED_VERSION`）；次版本只加可选字段/新消息类型，接收方忽略未知字段与未知类型（未知类型若是带 `req_id` 的请求则回 `BAD_REQUEST`）。
- 帧格式、字段名、错误码属于协议契约；实现改动须更新本文档与 04 适配器文档。
- **协议一致性测试清单**（实现时成为自动化与真机用例）：

1. 正确 secret 配对成功一次，二维码复用返回 `PAIR_WINDOW_CLOSED`；错误 secret 5 次后 `PAIR_LOCKED`；TTL 过期后拒绝；进程重启不重置失败计数。
2. 错误的 TLS 证书指纹直接断开，无「继续」路径；mDNS 伪造指向他机时因指纹不符失败。
3. 手动码错误 5 次锁定；PAKE 正常流程成功；抓包中不出现明文手动码。
4. BLE 未加密链路上特征读写被拒；`hello` 前业务消息被拒；Nonce 不同导致 HMAC 校验失败并断开；重复的 `t` 被丢弃/断开；ABF 乱序、丢片、超长、单分片消息均按 §3.3 处理。
5. 游标有效则只补差量；游标缺失、`epoch` 不符、过旧均触发 `resync` + 快照；分块乱序/缺失/digest 不符时重试；快照中并发 `turn.ended` 不丢失且快照完成后按序应用。
6. 断线重连重放 3 次 `turn.ended` 只出现 1 条收件箱记录、至多 1 次通知；`seq` 跳号触发重同步。
7. 通知新鲜度：补发 121 秒前的结束只入收件箱；校正偏移后判断正确；静音时段跨午夜正确；`aborted` 仅在两端都允许时提醒；前台不发系统通知；手机禁止通知权限时只显示 App 内提示。
8. 解绑后旧令牌立即失效；iOS/Android 的 BLE 后台能力在目标平台真机上验证并记录实测通过率与限制；用户强杀 App 后明确收不到通知。
