# AgentBell

**只关注一个 Agent 会话，本轮结束手机亮一次。** 一款用 Tauri 2 构建的 Agent 会话专注与提醒器：手机首屏只回答「还在进行吗 / 本轮结束了吗 / 需不需要我介入」；聚焦会话结束时由手机本地生成通知。绑定在 DSH 会话窗口右上角 AgentBell「手机连接」里扫码完成，无需打开控制台。

当前仓库已跑通 **M1 + M2 LAN 垂直切片**：协议、linkd、DSH 连接器 / CLI 与手机端真实 LAN 配对、WSS 同步、通知回调已经接通；DSH Desktop 真实宿主已加载本地 bundle，Android debug APK 已在 MEIZU 21 真机上完成 LAN 配对与同步实测。**v0.4** 把手机端改为专注一个会话的安静首页与扫码绑定，并在 DSH 会话窗口增加「手机连接」二维码与设备管理弹窗。Android「后台守候（实验性）」前台服务已接入设置、构建与测试，锁屏真机送达与耗电待复测。手机端同时保留演示数据入口。BLE、本地 SQLite 与 iOS 构建仍待后续里程碑。

- 设计文档：[docs/README.md](docs/README.md)（需求、架构、UI/UX、适配器、协议、测试与路线图，v0.4）
- v0.4 变更：[专注模式与可视化绑定](docs/07-focus-and-visual-pairing.md)
- 视觉稿：[四屏竖屏基线](docs/assets/ui-mockup.svg) · [横竖屏与方向设置](docs/assets/ui-mockup-orientation.svg)
- 里程碑进度与未接线项：[docs/06-test-plan-roadmap.md §12](docs/06-test-plan-roadmap.md)

## 仓库结构

| 路径 | 内容 |
|---|---|
| `packages/protocol` | 共享协议 v1：消息校验、ID、通知规则、快照分块、ABF / HMAC |
| `services/linkd` | 电脑端守护进程：SQLite 事件日志、配对窗口、TLS + WSS 服务、快照与命令 |
| `connectors/dsh` | DSH 适配器：事件归约器、16 组契约夹具、桥接队列、DSH 插件、`agentbell-dsh` CLI |
| `apps/mobile` | 手机端：Tauri 2 + React + TypeScript + Vite；LAN 配对 / WSS 同步核心、Rust TLS 指纹固定传输、三档布局与 Quiet Signal 界面（另有演示模式） |
| `docs` | 产品与工程文档、视觉稿、PNG 预览 |

## 快速开始

要求：Node.js 24（用于原生 TypeScript 测试与 CLI）、pnpm 11；运行 Tauri 桌面壳另需 Rust 工具链。

```bash
pnpm install
pnpm test          # 协议 + linkd + 连接器 + 手机模型测试
pnpm typecheck     # 各 workspace 包的 TypeScript 检查
pnpm build         # 各包构建 + 手机 Web 产物
pnpm --filter @agentbell/mobile dev   # 浏览器预览 http://localhost:1420
CARGO_HOME=/tmp/agentbell-cargo-home cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml
```

手机端预览支持键盘与鼠标操作：在配对页选择“先用演示数据预览”。首页只关注一个会话，底部导航为「关注 / 设置」；点「选择要关注的会话」才会看到其他会话。宽窗口仍使用左侧 Rail + 单栏，次级页面（选择会话、结束记录、本轮详情、设置）按 compact / short / split 规则适配。设置 → 显示 → 屏幕方向可切换跟随系统 / 竖屏 / 横屏；浏览器里该设置只影响布局，真机上的方向锁定由原生壳层接入。

### 可视化配对（v0.4 主路径）

1. 重新加载 DSH 中的 `@agentbell/dsh-bundle`（bundle 同时提供 Host 路由与浏览器模块）。
2. 在任意 DSH 会话窗口右上角点击 **手机连接**，打开二维码弹窗。
3. 手机 App 点 **连接电脑** → **扫码连接**，扫描弹窗二维码并确认。
4. 弹窗中可刷新二维码、查看已绑定手机在线状态并解除绑定。

CLI 保留为诊断与备用入口：

```bash
node connectors/dsh/bin/agentbell-dsh.mjs pair   # 启动 linkd 并打印 5 分钟有效的配对链接
pnpm --filter @agentbell/mobile tauri dev         # 在 Tauri 壳层中打开手机端界面
```

手机扫码后自动进入确认页，核对电脑名称、LAN 地址与证书指纹后确认连接。配对与同步走 TLS 1.3 固定证书指纹 + WSS，邀请中的 LAN 地址需能被手机访问；相机不可用时可拍照/选择二维码图片，粘贴 `agentbell://pair?...` 链接折叠为备选。浏览器独立预览没有 Tauri 传输命令，只用于布局与演示模式走查。BLE 尚未接入。

### DSH 连接器 CLI

```bash
# 查看可用命令；AGENTBELL_HOME 可隔离数据目录（默认 ~/.agentbell）
node connectors/dsh/bin/agentbell-dsh.mjs --help
node connectors/dsh/bin/agentbell-dsh.mjs pair       # 启动 linkd（如需要）并显示二维码
node connectors/dsh/bin/agentbell-dsh.mjs status --json
node connectors/dsh/bin/agentbell-dsh.mjs devices
node connectors/dsh/bin/agentbell-dsh.mjs unpair <device_id|--all>
node connectors/dsh/bin/agentbell-dsh.mjs serve --port 47820
```

CLI 在 Node.js 24 下直接运行 TypeScript 源码。`connectors/dsh/src/plugin.ts` 同时导出 DSH 插件的默认对象与结构化 `plugin` 入口，供宿主加载；DSH 插件与 linkd 守护进程的 IPC 细节见 `docs/04-dsh-adapter.md` 与 `docs/05-protocol-api.md`。

真实 DSH 宿主使用本地 bundle，而不是直接加载 TypeScript 源码：

```bash
pnpm --filter @agentbell/dsh-connector run build:bundle
dsh plugin --profile desktop add "link:$PWD/packages/dsh-bundle"
# 在 profile 插件管理中启用 agentbell-dsh（或通过 plugin_manager 工具）
```

插件连接日志写到 `~/.agentbell/plugin.log`；linkd 的 SQLite 日志、主机身份与证书默认保存在 `~/.agentbell/`（可用 `AGENTBELL_HOME` 覆盖）。Desktop `0.3.0-rc.2` 中 `ctx.sessions.list()` 可能为空，插件会自动用 `sessionQuery.listSessions()` 兜底枚举，并读取最新未闭合的 `turn/start` 来恢复进行中轮次；详见 `docs/04-dsh-adapter.md §2、§7.1`。

### Tauri 壳层

```bash
pnpm --filter @agentbell/mobile tauri dev       # 桌面壳（需 Rust + 系统 WebView 依赖）
pnpm --filter @agentbell/mobile tauri icon src-tauri/icons/source.png
pnpm --filter @agentbell/mobile tauri android init   # 需要 Android SDK
pnpm --filter @agentbell/mobile tauri android dev
pnpm --filter @agentbell/mobile tauri ios init       # 需要 Xcode 与 CocoaPods
pnpm --filter @agentbell/mobile tauri ios dev
```

- `src-tauri` 包含 `set_screen_orientation` 命令、通知插件权限与 `tauri.conf.json`；本地 Tauri 插件 `tauri-plugin-standby` 提供 Android 后台守候前台服务（`specialUse`、低干扰常驻通知、`start` / `stop` / `isRunning` 命令与划掉任务时清理）。
- 扫码需要相机权限：`apps/mobile/scripts/prepare-android.mjs` 在 Android 构建前为生成的 `AndroidManifest.xml` 补齐 `CAMERA` / `POST_NOTIFICATIONS`（`gen/` 不入库），iOS 用途说明在 `src-tauri/Info.ios.plist`。
- Android 构建使用临时 SDK / NDK（`ANDROID_HOME`、`NDK_HOME`、`JAVA_HOME`）；debug APK 位于 `apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`（`gen/` 目录不入库）。本轮已在 Android 16 / API 36 的 MEIZU 21 上完成 LAN 配对与同步真机验证；iOS 包尚未构建。
- 若 `cargo` 需要可写的依赖缓存目录，可执行 `CARGO_HOME=/tmp/agentbell-cargo-home cargo check`（在 `apps/mobile/src-tauri` 下）。

## 里程碑进度

### M2 · 手机端 LAN 垂直切片（已落地，待真机）

**已完成**

- 手机端同步核心：`agentbell://pair` 邀请解析与校验、可替换传输抽象、配对 / hello / 快照 / 增量 / 命令 / 重连状态机、通知记录回调与通知已发送标记；后台守候只保持已建立链路，不新开连接或重试；16 项同步测试通过。
- Rust Tauri 传输：`wss_connect` / `wss_send` / `wss_close` 命令，TLS 1.3 + 自签证书 SHA-256 指纹校验，事件 `lan-event`；`cargo test` 2 项测试通过（连接成功、证书指纹不匹配拒绝）。
- 手机端真实数据接线：配对页（欢迎 / 粘贴邀请 / 核对确认 / 错误与重试）、真实账号的会话与收件箱、设置页（连接状态、通知权限、断开与解除配对）、增量通知回调；演示模式与本地通知保持可用。
- 视觉回归：390×844 / 844×390 下的欢迎、邀请、确认、错误、演示会话、收件箱、设置与屏幕方向页走查；低高度横屏配对页使用两列布局，旋转不丢表单状态。
- Android 后台守候（实验性）：设置页开关与说明；`tauri-plugin-standby` 前台服务、低干扰常驻通知与 `onTaskRemoved` 清理；开启后可在后台/锁屏保持进入后台时已建立的 LAN WSS 连接并由本机通知，后台断链后不重连、回前台补齐；合并清单与 debug APK 构建校验通过。

**真机与宿主验证（2026-12-16）**

- Android debug APK 已构建并在 MEIZU 21（Android 16 / API 36）上安装；与电脑 linkd 经 LAN 完成配对、在线同步、会话列表与进行中轮次显示。
- 真实 DSH Desktop `0.3.0-rc.2` 通过本地 bundle 启用 `agentbell-dsh` 插件；插件以 `sessionQuery` 兜底枚举会话（100 条）并 hydration 2 个活动轮次，linkd `event_count` 随事件持续增长。
- Rust WSS 握手已携带 `Sec-WebSocket-Protocol: agentbell.v1`，匹配 linkd 的 WebSocket 子协议校验。

**尚未完成**

- BLE GATT / ABF 传输与后台 BLE；Android 后台守候的 BLE 版本。
- 手机本地 SQLite 持久化；当前真实模式的会话、未读、设备账号与偏好仍存于 localStorage。
- 通知点击深链；Android 后台守候的锁屏送达与耗电真机复测（前台通知路径已接通；退后台默认断开 LAN，iOS LAN 退后台不提醒）。
- iOS 构建与真机配对、耗电测量、发布签名。

### M1 已完成 / 未完成

**已完成**

- 共享协议：消息校验、事件/会话 ID、通知资格判定、固定通知文案、快照分块、ABF / HMAC 与安全随机工具，带测试。
- linkd：SQLite WAL 事件日志、幂等提交与游标、设备配对 / 吊销、快照与分块、TLS 1.3 自签证书（SHA-256 指纹）、WSS hello / 增量 / 快照 / 命令与测试；分块参数已回写协议文档（45 KiB 原始 / 10 KiB 分块）。
- DSH 适配器：`session/*`、`turn/*` 等一系列事件的归约器与 16 组契约夹具；`TurnEndReason` 到四结果的映射；串行桥接与 IPC 守护进程；`agentbell-dsh` CLI。
- 手机端：Quiet Signal 纯黑主题、三档自适应布局、会话 / 收件箱 / 设置 / 配对界面、通知偏好、演示轮次结束与提醒、屏幕方向设置、Web 与 Tauri 通知桥。
- 文档：v0.3 设计基线与视觉稿（含横竖屏与方向设置）、根 README（本文）；M1 实现进度见 `docs/06-test-plan-roadmap.md §12`。

**尚未完成（M2 起）**

- 手机端 BLE 传输：GATT / ABF、后台 BLE 与断线重连（LAN 垂直切片已在上方落地）。
- 手机本地持久化（SQLite）、静音时段完整接线与通知点击深链。
- iOS 16+ 本地通知与 `bluetooth-central` 后台模式；Android 后台守候的 BLE 版本与机型耗电实测。
- iOS 真机构建与 06 第 6 节的完整 T-DEVICE / T-ORIENT / T-POWER 用例矩阵；DSH 契约 D-01～D-10 的完整实机结论。

## 安全与隐私边界

- 没有账号、云端、中继或 APNs / FCM；手机与电脑通过 LAN 或 BLE 直连，详细协议与错误码见 [docs/05-protocol-api.md](docs/05-protocol-api.md)。
- 关闭摘要分享时，事件与通知只含会话元数据；即使开启，摘要也只进入 App 收件箱与详情，不进入通知正文。
- 本地测试数据、证书与 SQLite 文件位于被 `.gitignore` 排除的目录或临时目录中；真实部署前请在 06 的真机矩阵上复核后台送达率与耗电。

## 许可

见 [LICENSE](LICENSE)。
