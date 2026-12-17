# AgentBell

**Agent 在后台干活时，手机上只给你三种答案：进行中、已完成、需要人工介入。**  
AgentBell 是一款用 Tauri 2 构建的 Agent 会话状态提醒应用：手机与电脑在同一局域网直连，没有账号、云端或中继。首版支持 DeepSeek Harness（DSH），在 DSH 会话窗口的「手机连接」弹窗里扫码绑定；电脑端把会话事件归约为三态，手机首页只列三组会话，每个会话本轮真正结束时按本地偏好发通知。

当前版本 **v0.5 · 极简三态会话板**。相比 v0.4，移除了焦点会话、详情、收件箱、结束记录与活动流：首页改为「需要人工介入 / 进行中 / 已完成」三组，每行只有会话标题和一行状态说明；通知收敛为「已完成」与「需要人工介入」两种标题 + 会话标题；设置只保留提醒结果、通知权限、Android 后台守候、屏幕方向与连接信息。文档见 [docs/README.md](docs/README.md)。

> **范围与边界**：已落地 DSH + Android + LAN；iOS 构建、BLE、手机本地 SQLite/Keystore、通知点击深链仍是后续项。Android「后台守候（实验性）」默认关闭，开启后只维持进入后台前已建立的 LAN WSS，不新开连接或重试，不承诺随时送达。手机当前真实模式的会话快照、偏好与设备令牌仍保存在 WebView localStorage。

## 功能速览

- **三态会话板**：需要人工介入（等待输入 / 出错 / 非正常结束）→ 进行中（可含多轮）→ 已完成（空闲且最近一轮正常结束，最多展示最近 5 个，计数覆盖全部）。每行只有标题与一行状态说明，没有对话正文、工具日志或耗时流水。
- **结束判定**：只认 DSH 持久化的 `turn/end`。空闲、超时、断链、快照刷新、`agent/status`、`turn-stopping`、分叉父轮结束都不产生「已完成」或通知。
- **克制通知**：手机本地判定是否发送；前台只更新列表；结果偏好分「已完成」「需要人工介入」。`cancelled` 永不通知；`aborted` 还需电脑端策略允许。通知标题只有两种结局，正文只有会话标题。
- **可视化绑定**：DSH 会话窗口右上角「手机连接」→ 二维码弹窗（5 分钟、刷新、设备在线/解绑）→ 手机扫码 / 图片识别 / 粘贴邀请 → 核对电脑名、地址、证书指纹 → 确认配对。CLI 仅作诊断与备用入口。
- **LAN 直连安全**：TLS 1.3 + 自签证书 SHA-256 指纹固定 + WSS，子协议 `agentbell.v1`；邀请单次消费，设备令牌可吊销。
- **OLED 护屏与省电**：纯黑基线、静态界面、无常亮 API、无轮询、无滚动/帧动画；仅「进行中」状态点可低频呼吸（约 3.6 秒），系统减少动效时关闭。
- **方向与布局**：手机本机偏好「跟随系统 / 竖屏 / 横屏」，只影响 AgentBell，不修改系统旋转锁定；按窗口计算 compact / short / split 档位。
- **演示模式**：无需电脑即可从欢迎页进入，内有三态演示数据与「标记完成 / 需要人工介入」动作，用于预览列表、设置与本机通知（仅演示数据，不会控制真实 Agent）。

## 仓库结构

| 路径 | 内容 |
|---|---|
| `packages/protocol` | 共享协议 v1：信封校验、ID、配对邀请解析、通知资格与固定文案、快照分块、ABF/HMAC（BLE 规划保留） |
| `services/linkd` | 电脑端守护进程：SQLite 事件日志、配对窗口、TLS 证书指纹、WSS 快照/增量/命令、设备吊销 |
| `connectors/dsh` | DSH 适配器：事件归约器（三态/四结果）、16 组夹具、桥接队列、插件与可视化配对 API、`agentbell-dsh` CLI |
| `packages/dsh-bundle` | 供 DSH 宿主加载的本地 bundle（Host 插件 + 浏览器「手机连接」弹窗） |
| `apps/mobile` | Tauri 2 + React + TypeScript 手机端：三态首页、设置、配对与网页预览；真实 LAN 同步核心、Rust 传输、Android 后台守候插件 |
| `docs` | 需求、架构、UI/UX、DSH 适配、协议、测试路线图、三态专题与视觉稿 |

## 快速开始

要求：Node.js 24、pnpm 11；运行 Tauri 壳层另需 Rust 工具链，构建 Android 还需 JDK 与 Android SDK/NDK。

```bash
pnpm install
pnpm test          # 协议 / linkd / DSH 适配器 / 手机模型共 73 项
pnpm typecheck
pnpm build
pnpm --filter @agentbell/mobile dev       # 网页预览 http://localhost:1420
pnpm --filter @agentbell/mobile tauri dev # 桌面壳
```

网页预览支持演示模式走查（欢迎页 → 先用演示数据预览）。浏览器没有 Tauri 传输命令，真实配对与推送需在 Tauri 壳层或 Android 包中运行。

### 在 DSH 中安装并配对

先构建本地 bundle，再在 DSH 的 `desktop` profile 中安装并启用（具体命令见下）：

```bash
pnpm --filter @agentbell/dsh-connector run build:bundle
dsh plugin --profile desktop add "link:$PWD/packages/dsh-bundle"
# 可用 DSH 的插件管理（或 MCP plugin_manager）启用 agentbell-dsh
```

1. 打开任意 DSH 会话窗口，点击右上角 **手机连接**；未就绪时弹窗会提示原因并可重试。
2. 手机打开 AgentBell，点 **连接电脑 → 扫码连接**，扫弹窗二维码（相机不可用时可选择二维码图片，或粘贴 `agentbell://pair?...` 链接）。
3. 核对电脑名称、LAN 地址、证书指纹，点确认。
4. 回到手机首页查看三态会话；弹窗里可刷新二维码、查看设备在线状态、解除绑定。

> linkd 与 DSH 插件按需启动，数据默认在 `~/.agentbell`（可用 `AGENTBELL_HOME` 隔离）。手机必须能访问电脑的 LAN 地址；首次会请求相机权限与（Android 13+）通知权限。可视化配对依赖 DSH 本机 Web 服务与浏览器同源策略，接口尚未实现显式 Origin/Sec-Fetch-Site 校验。

CLI 保留为诊断与备用入口：

```bash
node connectors/dsh/bin/agentbell-dsh.mjs --help
node connectors/dsh/bin/agentbell-dsh.mjs pair       # 启动 linkd 并输出 5 分钟配对邀请
node connectors/dsh/bin/agentbell-dsh.mjs status --json
node connectors/dsh/bin/agentbell-dsh.mjs devices
node connectors/dsh/bin/agentbell-dsh.mjs unpair <device_id|--all>
```

DSH `0.3.0-rc.2` 中 `ctx.sessions.list()` 可能为空，插件会自动用 `sessionQuery.listSessions()` 兜底，并读取未闭合的 `turn/start` 恢复进行中轮次；细节见 [docs/04-dsh-adapter.md](docs/04-dsh-adapter.md)。

### Android 构建

- `apps/mobile/scripts/prepare-android.mjs` 在构建前为生成的 `AndroidManifest.xml` 补齐 `INTERNET`、`POST_NOTIFICATIONS`、`CAMERA` 与相机可选特性；通知与自研后台守候插件在合并清单中加入 `FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_SPECIAL_USE`、`specialUse` 服务，最终 debug 包还合并了 `RECEIVE_BOOT_COMPLETED`、`WAKE_LOCK` 与 `ACCESS_LOCAL_NETWORK`（`gen/` 不入库）。
- debug APK 路径：`apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。
- 2026-12-17 v0.5 构建：`app.agentbell.mobile`，versionName `0.5.0` / versionCode `5000`，minSdk 24 / target 37，`arm64-v8a`，约 35 MB；SHA-256 `4d28ac573b4800d9fb3d191eeedba03ad4e0968cf76d58c8b9e5a9284c9cc35d`（debug 签名，重打后会变化）。
- 本轮构建环境使用临时 Android SDK（packages/platforms 35–37、NDK 27.2.12479018）、临时 Gradle 缓存与 `/tmp/agentbell-cargo-home`；换机器时需按本机环境重新设置 `ANDROID_HOME` / `NDK_HOME` / `JAVA_HOME`。Rust Android 目标为 `aarch64-linux-android` 等。
- 安装到真机：`adb install -r <apk>`；若设备处于 `USER_RESTRICTED`，先解锁手机后再安装。
- iOS 尚未构建；运行 `pnpm --filter @agentbell/mobile tauri ios init` 需 Xcode 与 CocoaPods，且后台通知策略尚未设计验证。

## 通知与后台守候

| 项目 | 当前行为 |
|---|---|
| 判定位置 | 手机本地（`packages/protocol/src/notification.ts` 与 `useSync.ts`）：权限、前后台、结果偏好、电脑 `notify_on_aborted`、±120 秒新鲜度、事件/轮次去重 |
| 通知标题 | `completed` → **已完成**；`failed` / `aborted` → **需要人工介入** |
| 通知正文 | 仅会话标题（空标题回退「未命名会话」）；不含摘要、时长、路径、错误或工具信息 |
| 不通知 | 前台；`cancelled`；`aborted` 未同时满足电脑策略与手机开关；权限未授予；过旧/重复事件；历史快照 |
| 点击通知 | 目前仅由系统打开 App，不深链到具体会话（后续项） |
| Android 后台守候 | 设置 → 后台守候（实验性，默认关）。开启后通过前台服务（`specialUse`）+ 低干扰常驻通知维持进入后台前已建立的 WSS；断链后不重连、回前台补齐；关闭开关或划掉任务即停止服务 |
| OLED / 省电 | 首页纯黑底、无图片插画/渐变/滚动条常驻；仅「进行中」点可 3.6 秒呼吸且尊重减少动效；无常亮、无轮询 |

## 测试与验证

```bash
pnpm test
pnpm typecheck
pnpm build
CARGO_HOME=/tmp/agentbell-cargo-home cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml
```

2026-12-17 的 v0.5 基线：`pnpm test` **73 项通过**（protocol 14 / linkd 17 / connector 24 / mobile 18），`pnpm typecheck` 与 `pnpm build` 通过；390×844、844×390 走查截图位于 [docs/assets/ui-v05-sessions.png](docs/assets/ui-v05-sessions.png)、[ui-v05-settings.png](docs/assets/ui-v05-settings.png)、[ui-v05-sessions-landscape.png](docs/assets/ui-v05-sessions-landscape.png)。

v0.4 历史真机链路（MEIZU 21 / Android 16，DSH Desktop `0.3.0-rc.2`）：本地 bundle 加载、二维码弹窗配对、TLS 指纹固定 WSS（子协议 `agentbell.v1`）、会话同步与预览 APK 均已验证；v0.5 改动集中在界面、状态模型、设置与通知文案，发布前仍需按新包重跑真机链路并复测后台守候与耗电。完整矩阵、待办与验收见 [docs/06-test-plan-roadmap.md](docs/06-test-plan-roadmap.md)。

## 文档

- [文档入口与索引](docs/README.md)
- [01 需求规格](docs/01-requirements.md) · [02 架构](docs/02-architecture.md) · [03 UI/UX 设计](docs/03-ui-ux-design.md)
- [04 DSH 适配](docs/04-dsh-adapter.md) · [05 协议与 API](docs/05-protocol-api.md) · [06 测试计划与路线图](docs/06-test-plan-roadmap.md)
- [07 v0.5 三态与可视化绑定](docs/07-focus-and-visual-pairing.md)

## 后续路线

- 稳定性：通知点击深链、显式 Origin 校验、后台/锁屏送达与耗电实测、Android 通知渠道细化。
- 存储：手机端从 localStorage 迁移到 SQLite + 系统安全存储（Keystore/Keychain）。
- 平台：iOS 构建与真机验证；BLE/ABF 仍需先满足后台与「真实结束」约束。
- 多 Agent：Qoder、Workbuddy、opencode、Claude Code、Codex 逐一提供真实结束语义适配与各自应用界面内的可视化绑定入口。

## 许可证

见 [LICENSE](LICENSE)。
