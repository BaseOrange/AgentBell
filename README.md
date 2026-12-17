<div align="center">

<img src="apps/mobile/src-tauri/icons/icon.png" alt="AgentBell" width="112" />

# AgentBell

**Agent 在后台干活时，手机上只给你三种答案：进行中、已完成、需要人工介入。**

Tauri 2 · Android · LAN 直连 · 多 Agent 会话状态板

![版本](https://img.shields.io/badge/version-v0.5-2fe0a4)
![平台](https://img.shields.io/badge/platform-Android%2016%20%C2%B7%20Tauri%202-black)
![Agent](https://img.shields.io/badge/Agent-DSH%20%2B%20Qoder-amber)
![连接](https://img.shields.io/badge/LAN-TLS%201.3%20%C2%B7%20WSS%20%C2%B7%20%E6%97%A0%E4%BA%91%E7%AB%AF-555)

</div>

AgentBell 是一款用 Tauri 2 构建的 Agent 会话状态提醒应用：手机与电脑在**同一局域网直连**，没有账号、云端或中继。电脑端现在支持 **DeepSeek Harness（DSH）** 与 **Qoder**——在 DSH 的「手机连接」弹窗或 Qoder 的 `/agentbell-pair` 里扫码绑定一次，两个 Agent 的会话就进入同一个手机三态列表；每个会话本轮真正结束时，按本地偏好发通知。

> 当前版本 **v0.5 · 极简三态会话板（含品牌增补与 Qoder 接入）**。详细设计与变更见 [文档首页](docs/README.md)。

## 界面预览

| 三态会话首页 | 设置页 | 横屏会话首页 |
|:---:|:---:|:---:|
| ![三态会话首页](docs/assets/ui-v05-sessions.png) | ![设置页](docs/assets/ui-v05-settings.png) | ![横屏会话首页](docs/assets/ui-v05-sessions-landscape.png) |

> 截图来自 390×844 / 844×390 浏览器走查（其中包含多品牌演示数据，用于展示界面，不代表真实连接）。

## 它解决什么

| 你在电脑前 | 你在手机上看到 |
|---|---|
| Agent 正在跑一轮，可能包含多步工具调用 | 🟢 **进行中** |
| 会话等待输入、出现错误或非正常结束 | 🟡 **需要人工介入** |
| 本轮正常结束且会话空闲 | ⚪ **已完成** |

- 每行只有 **品牌标记 + 会话标题 + 一行状态说明**，没有对话正文、工具日志或耗时流水。
- 通知只有两种标题：**已完成** 与 **需要人工介入**；正文只有会话标题。
- `cancelled` 永不通知；电脑端的 `aborted` 还需电脑策略与手机偏好同时允许。

## 支持的 Agent

### 当前已支持

| Agent | 状态 | 接入方式 | 结束语义 | 入口 |
|---|:---:|---|---|---|
| **DeepSeek Harness（DSH）** | ✅ 已支持 | 本机插件 `agentbell-dsh` + `@agentbell/dsh-bundle` | 仅认持久化的 `turn/end`；审批 `approval/asked` 映射为「需要人工介入」 | DSH 会话窗口右上角 **手机连接** 弹窗；CLI 诊断 |
| **Qoder** | ✅ 已支持 | `agentbell-qoder` 插件（10 个生命周期 hook） | `Stop` → 已完成、`StopFailure` → 需要人工介入、`SessionEnd` → 取消（不推断结束） | Qoder 对话内 `/agentbell-pair` 或说「绑定手机」 |

> 两个连接器共用同一个 `agentbell-linkd`、同一份配对设备与同一个手机首页。在一台电脑上只需配对一次。
>
> 说明：手机端内置 41 个模型 / Agent 品牌 Logo，用于展示会话所属品牌，**不代表**已接入对应 Agent 的连接器；是否支持以上表为准。

### 后续支持的 Agent 优先级

| 优先级 | Agent | 当前状态 | 目标与说明 |
|:---:|---|---|---|
| **P1 · 下一批** | **Workbuddy** | 规划中 | 先确认真实本轮结束事件/接口是否可读；若仅可观察到空闲或专有接口，需在可行性结论后再排期 |
| **P1 · 下一批** | **opencode** | 规划中 | 以开源事件流/会话存储为接入点，重点验证工具调用与轮次边界、权限与子代理表示 |
| **P2 · 随后** | **Claude Code** | 规划中 | 基于本机会话日志/hooks 验证结束语义、子代理与压缩/续写边界；不读取代码与工具输出正文 |
| **P2 · 随后** | **Codex** | 规划中 | 基于本机事件流/日志验证轮次结束与子代理边界，优先做与 DSH 类似的最小投影 |

- 以上优先级按**可行性、用户需求与维护成本**排序；同一优先级内可按调研结果调整。
- 每个适配器都必须交付：真实「本轮结束」契约、结果映射、脱敏测试、至少一次真实工具闭环，以及各自应用界面内的可视化配对入口。
- 未验证真实结束语义前，**不会用空闲/超时替代结束信号**，也不会出现在“已支持”列表里。
- 后续路线详见 [06 测试计划与路线图](docs/06-test-plan-roadmap.md)。

## 核心特性

- **三态会话板**：需要人工介入 → 进行中 → 已完成；已完成最多展示最近 5 个，计数覆盖全部。
- **品牌识别与三态特效**：支持 DeepSeek、Kimi、GLM、Claude Code、Qwen 等 41 个内置品牌；进行中是缓慢环绕的品牌光环，需要人工介入是琥珀色呼吸描边 + 菱形，已完成则降饱和并加静态勾选。
- **结束判定严格**：DSH 只认 `turn/end`；空闲、超时、断链、快照刷新、`agent/status`、`turn-stopping`、分叉父轮结束都不产生「已完成」或通知。
- **克制通知**：手机本地判定是否发送；前台只更新列表；`cancelled` 永不通知，`aborted` 还需电脑端策略允许。
- **可视化绑定**：电脑端展示 5 分钟二维码，手机支持扫码 / 图片识别 / 粘贴邀请；核对电脑名、地址、证书指纹后确认配对。
- **多 Agent 共享链路**：DSH 与 Qoder 共用一个 linkd、一次手机配对、同一个三态首页。
- **LAN 直连安全**：TLS 1.3 + 自签证书 SHA-256 指纹固定 + WSS，子协议 `agentbell.v1`；邀请单次消费，设备令牌可吊销。
- **OLED 护屏与省电**：纯黑基线、无轮询、无滚动动画；动效只发生在 38 px 品牌标记上，App 不可见时暂停，系统「减少动效」时关闭。
- **方向与布局**：手机本机偏好「跟随系统 / 竖屏 / 横屏」，按窗口计算 compact / short / split 档位。
- **演示模式**：无需电脑即可从欢迎页进入，内置三态演示数据，用于预览列表、设置与本机通知（仅演示数据，不控制真实 Agent）。

## 范围与边界

- 已落地：**DSH + Qoder 电脑端连接器、Android 手机端、LAN 直连**。
- 一台电脑上的所有 Agent 共用一个 linkd、一次手机配对。
- 当前仅支持**单 host**（一台手机绑定一台电脑），多台电脑切换尚未实现。
- **iOS** 构建、**BLE / ABF**、手机本地 SQLite / Keystore、通知点击深链仍是后续项。
- Android「后台守候（实验性）」默认关闭：开启后只维持进入后台前已建立的 LAN WSS，不新开连接或重试，不承诺随时送达。
- 手机当前真实模式的会话快照、偏好与设备令牌仍保存在 WebView `localStorage`。

## 仓库结构

| 路径 | 内容 |
|---|---|
| `packages/protocol` | 共享协议 v1：信封校验、ID、配对邀请解析、通知资格与固定文案、快照分块、ABF/HMAC（BLE 规划保留） |
| `services/linkd` | 电脑端守护进程：SQLite 事件日志、配对窗口、TLS 证书指纹、WSS 快照/增量/命令、设备吊销 |
| `connectors/dsh` | DSH 适配器：事件归约器（三态/四结果 + 模型品牌）、夹具、桥接队列、插件与可视化配对 API、`agentbell-dsh` CLI |
| `connectors/qoder` | Qoder 插件与适配器：10 个生命周期 hook、状态锁、共享 linkd 按需启动、MCP 配对工具、`/agentbell-pair` 命令与技能 |
| `packages/dsh-bundle` | 供 DSH 宿主加载的本地 bundle（Host 插件 + 浏览器「手机连接」弹窗） |
| `apps/mobile` | Tauri 2 + React + TypeScript 手机端：三态首页、离线品牌 Logo（41 个 SVG）、设置、配对与网页预览；真实 LAN 同步核心、Rust 传输、Android 后台守候插件 |
| `docs` | 需求、架构、UI/UX、DSH / Qoder 适配、协议、测试路线图、三态专题与视觉稿 |

## 快速开始

要求：Node.js 24、pnpm 11；运行 Tauri 壳层另需 Rust 工具链，构建 Android 还需 JDK 与 Android SDK/NDK。

```bash
pnpm install
pnpm test          # 协议 / linkd / DSH / Qoder / 手机端共 86 项
pnpm typecheck
pnpm build
pnpm --filter @agentbell/mobile dev       # 网页预览 http://localhost:1420
pnpm --filter @agentbell/mobile tauri dev # 桌面壳
```

网页预览支持演示模式走查（欢迎页 → 先用演示数据预览）。浏览器没有 Tauri 传输命令，真实配对与推送需在 Tauri 壳层或 Android 包中运行。

### 在 DSH 中安装并配对

先构建本地 bundle，再在 DSH 的 `desktop` profile 中安装并启用：

```bash
pnpm --filter @agentbell/dsh-connector run build:bundle
dsh plugin --profile desktop add "link:$PWD/packages/dsh-bundle"
# 可用 DSH 的插件管理（或 MCP plugin_manager）启用 agentbell-dsh
```

1. 打开任意 DSH 会话窗口，点击右上角 **手机连接**；未就绪时弹窗会提示原因并可重试。
2. 手机打开 AgentBell，点 **连接电脑 → 扫码连接**，扫弹窗二维码（相机不可用时可选择二维码图片，或粘贴 `agentbell://pair?...` 链接）。
3. 核对电脑名称、LAN 地址、证书指纹，点确认。
4. 回到手机首页查看三态会话；弹窗里可刷新二维码、查看设备在线状态、解除绑定。

> linkd 与 DSH 插件按需启动，数据默认在 `~/.agentbell`（可用 `AGENTBELL_HOME` 隔离）。手机必须能访问电脑的 LAN 地址；首次会请求相机权限与（Android 13+）通知权限。

CLI 保留为诊断与备用入口：

```bash
node connectors/dsh/bin/agentbell-dsh.mjs --help
node connectors/dsh/bin/agentbell-dsh.mjs pair       # 启动 linkd 并输出 5 分钟配对邀请
node connectors/dsh/bin/agentbell-dsh.mjs status --json
node connectors/dsh/bin/agentbell-dsh.mjs devices
node connectors/dsh/bin/agentbell-dsh.mjs unpair <device_id|--all>
```

DSH `0.3.0-rc.2` 中 `ctx.sessions.list()` 可能为空，插件会自动用 `sessionQuery.listSessions()` 兜底，并读取未闭合的 `turn/start` 恢复进行中轮次、读取各会话最新的 `request/context` 恢复模型品牌；细节见 [DSH 适配设计](docs/04-dsh-adapter.md)。

### 在 Qoder 中安装并配对

Qoder 插件已带可执行 bundle。构建并安装到本机 Qoder 用户目录：

```bash
pnpm --filter @agentbell/qoder-connector build:bundle
~/.local/bin/qodercli plugins validate connectors/qoder/agentbell-qoder
~/.local/bin/qodercli plugins install ./connectors/qoder/agentbell-qoder
pnpm --filter @agentbell/qoder-connector register:desktop
```

`register:desktop` 把 CLI 安装的插件补登记到 Qoder Desktop 读取的 `~/.qoder/plugins/installed_plugins_v2.json` 并启用；只执行 `qodercli plugins install` 时，桌面端插件页面不会出现 AgentBell（CLI 与 Desktop 使用不同的注册表）。

安装后在 Qoder 中执行 `/plugins reload`（或新开一个 Qoder 会话）：

1. 输入 `/agentbell-pair`，或在对话里说「绑定手机 / 连接 AgentBell 手机」；Qoder 会调用 `agentbell_pair`，并把返回的本地 Markdown 图片行渲染成配对二维码。
2. 手机扫码并确认主机名、地址、证书指纹，完成绑定。这个绑定与 DSH 的「手机连接」共用同一个 linkd 和同一台手机，无需配两次。
3. 正常使用 Qoder：每轮开始、等待人工确认/权限、继续、结束时会自动更新手机端三态；完成后按手机本地偏好通知。

Qoder 适配基于 `qodercli 1.0.8` 的 hooks / MCP / 插件清单实测（Qoder App `0.6.9`），细节、事件映射、隐私边界与 CLI 诊断见 [Qoder 适配设计](docs/08-qoder-adapter.md)。

## 通知与后台守候

| 项目 | 当前行为 |
|---|---|
| 判定位置 | 手机本地：权限、前后台、结果偏好、电脑 `notify_on_aborted`、±120 秒新鲜度、事件/轮次去重 |
| 通知标题 | `completed` → **已完成**；`failed` / `aborted` → **需要人工介入** |
| 通知正文 | 仅会话标题（空标题回退「未命名会话」）；不含摘要、时长、路径、错误或工具信息 |
| 不通知 | 前台；`cancelled`；`aborted` 未同时满足电脑策略与手机开关；权限未授予；过旧/重复事件；历史快照 |
| Android 后台守候 | 设置 → 后台守候（实验性，默认关）。开启后通过前台服务（`specialUse`）+ 低干扰常驻通知维持进入后台前已建立的 WSS；断链后不重连、回前台补齐；关闭开关或划掉任务即停止服务 |
| OLED / 省电 | 纯黑底、无轮询；仅 38 px 品牌标记有三态小动效，App 不可见时暂停、减少动效时关闭；Android 保持屏幕常亮仅在 App 可见且开关开启时生效 |

## Android 构建

```bash
pnpm --filter @agentbell/mobile tauri android build
```

- `apps/mobile/scripts/prepare-android.mjs` 在构建前为生成的 `AndroidManifest.xml` 补齐 `INTERNET`、`POST_NOTIFICATIONS`、`CAMERA` 与相机可选特性；通知与自研后台守候插件在合并清单中加入 `FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_SPECIAL_USE`、`specialUse` 服务，最终 debug 包还合并了 `RECEIVE_BOOT_COMPLETED`、`WAKE_LOCK` 与 `ACCESS_LOCAL_NETWORK`（`gen/` 不入库）。
- debug APK 路径：`apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。
- 2026-12-17 v0.5 品牌增补构建：`app.agentbell.mobile`，versionName `0.5.0` / versionCode `5000`，minSdk 24 / target 37，`arm64-v8a`，63.88 MB（APK 内嵌 Web 资源与 41 个品牌 Logo）；SHA-256 `98762c07dae7262b0ad0f2407b8b38771cacf0c547002284b71ccc096a3ea633`（debug 签名，重打后会变化）。
- 换机器时需按本机环境重新设置 `ANDROID_HOME` / `NDK_HOME` / `JAVA_HOME`，Rust Android 目标为 `aarch64-linux-android` 等。
- 安装到真机：`adb install -r <apk>`；若设备处于 `USER_RESTRICTED`，先解锁手机后再安装。
- iOS 尚未构建；运行 `pnpm --filter @agentbell/mobile tauri ios init` 需 Xcode 与 CocoaPods，且后台通知策略尚未设计验证。

## 测试与验证

```bash
pnpm test
pnpm typecheck
pnpm build
CARGO_HOME=/tmp/agentbell-cargo-home cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml
```

2026-12-17 的 v0.5 基线（含品牌 Logo 增补、Qoder 接入与审批/常亮修复）：`pnpm test` **86 项通过**（protocol 14 / linkd 17 / DSH 28 / mobile 19 / Qoder 8），`pnpm typecheck` 与 `pnpm build` 通过。

v0.4 历史真机链路（MEIZU 21 / Android 16，DSH Desktop `0.3.0-rc.2`）：本地 bundle 加载、二维码弹窗配对、TLS 指纹固定 WSS（子协议 `agentbell.v1`）、会话同步与预览 APK 均已验证；v0.5 改动集中在界面、状态模型、设置与通知文案，发布前仍需按新包重跑真机链路并复测后台守候与耗电。

完整测试矩阵、待办与验收见 [测试计划与路线图](docs/06-test-plan-roadmap.md)。

## 文档

- [文档入口与索引](docs/README.md)
- [01 需求规格](docs/01-requirements.md) · [02 架构](docs/02-architecture.md) · [03 UI/UX 设计](docs/03-ui-ux-design.md)
- [04 DSH 适配](docs/04-dsh-adapter.md) · [05 协议与 API](docs/05-protocol-api.md) · [06 测试计划与路线图](docs/06-test-plan-roadmap.md)
- [07 v0.5 三态与可视化绑定](docs/07-focus-and-visual-pairing.md) · [08 Qoder 适配与多 Agent 共享链路](docs/08-qoder-adapter.md)

## 许可证

见 [LICENSE](LICENSE)。手机端内置的 Agent / 模型品牌图标来自 LobeHub Icons（MIT），署名、本地改动与映射表见 [品牌资源说明](apps/mobile/src/assets/brands/NOTICE.md)；品牌名称与 Logo 归各自权利人所有。
