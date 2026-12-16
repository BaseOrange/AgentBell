# AgentBell

**Agent 每一轮结束，手机亮一次。** 一款用 Tauri 2 构建的 Agent 会话通知器：在手机上查看正在进行的 DSH 会话，在本轮真正结束时收到由手机本地生成的通知。

当前仓库是 **M1 纵向切片**：协议、linkd、DSH 连接器与 CLI 已跑通；手机端已有可渲染的 Quiet Signal 界面与 Tauri 2 壳层脚手架，仍在使用演示数据，真实的 LAN / BLE 传输与原生后台能力待在 M2 接通。

- 设计文档：[docs/README.md](docs/README.md)（需求、架构、UI/UX、适配器、协议、测试与路线图，v0.3）
- 视觉稿：[四屏竖屏基线](docs/assets/ui-mockup.svg) · [横竖屏与方向设置](docs/assets/ui-mockup-orientation.svg)
- 里程碑进度与未接线项：[docs/06-test-plan-roadmap.md §12](docs/06-test-plan-roadmap.md)

## 仓库结构

| 路径 | 内容 |
|---|---|
| `packages/protocol` | 共享协议 v1：消息校验、ID、通知规则、快照分块、ABF / HMAC |
| `services/linkd` | 电脑端守护进程：SQLite 事件日志、配对窗口、TLS + WSS 服务、快照与命令 |
| `connectors/dsh` | DSH 适配器：事件归约器、16 组契约夹具、桥接队列、DSH 插件、`agentbell-dsh` CLI |
| `apps/mobile` | 手机端：Tauri 2 + React + TypeScript + Vite；三档布局、会话/收件箱/详情/设置/配对界面 |
| `docs` | 产品与工程文档、视觉稿、PNG 预览 |

## 快速开始

要求：Node.js 24（用于原生 TypeScript 测试与 CLI）、pnpm 11；运行 Tauri 桌面壳另需 Rust 工具链。

```bash
pnpm install
pnpm test          # 协议 + linkd + 连接器 + 手机模型测试
pnpm typecheck     # 各 workspace 包的 TypeScript 检查
pnpm build         # 各包构建 + 手机 Web 产物
pnpm --filter @agentbell/mobile dev   # 浏览器预览 http://localhost:1420
```

手机端预览支持键盘与鼠标操作：在配对页选择“先用演示数据预览”，或在浏览器控制台执行 `localStorage.setItem('agentbell.paired', 'true')` 后刷新。窗口宽度 ≥720 且高度 ≥320 时显示侧边 Rail + 主从分栏；宽 <720 且高 <560 时显示 Rail + 单栏（横屏短窗）；其余为底部三 Tab 的竖屏布局。设置 → 显示 → 屏幕方向可切换跟随系统 / 竖屏 / 横屏；浏览器里该设置只影响状态样式，真机上的方向锁定由原生壳层接入。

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

### Tauri 壳层

```bash
pnpm --filter @agentbell/mobile tauri dev       # 桌面壳（需 Rust + 系统 WebView 依赖）
pnpm --filter @agentbell/mobile tauri icon src-tauri/icons/source.png
pnpm --filter @agentbell/mobile tauri android init   # 需要 Android SDK
pnpm --filter @agentbell/mobile tauri android dev
pnpm --filter @agentbell/mobile tauri ios init       # 需要 Xcode 与 CocoaPods
pnpm --filter @agentbell/mobile tauri ios dev
```

- `src-tauri` 包含 `set_screen_orientation` 命令、通知插件权限与 `tauri.conf.json`。
- 2026-12-16 的验证环境只有 Rust 命令行工具，没有完整 Xcode / Android SDK：本仓库已验证 Web 端构建、Chrome 渲染与 Rust `cargo check`，**尚未构建 Android APK 或 iOS 包，也未做真机测试**。
- 若 `cargo` 需要可写的依赖缓存目录，可执行 `CARGO_HOME=/tmp/agentbell-cargo-home cargo check`（在 `apps/mobile/src-tauri` 下）。

## M1 已完成 / 未完成

**已完成**

- 共享协议：消息校验、事件/会话 ID、通知资格判定、固定通知文案、快照分块、ABF / HMAC 与安全随机工具，带测试。
- linkd：SQLite WAL 事件日志、幂等提交与游标、设备配对 / 吊销、快照与分块、TLS 1.3 自签证书（SHA-256 指纹）、WSS hello / 增量 / 快照 / 命令与测试；分块参数已回写协议文档（45 KiB 原始 / 10 KiB 分块）。
- DSH 适配器：`session/*`、`turn/*` 等一系列事件的归约器与 16 组契约夹具；`TurnEndReason` 到四结果的映射；串行桥接与 IPC 守护进程；`agentbell-dsh` CLI。
- 手机端：Quiet Signal 纯黑主题、三档自适应布局、会话 / 收件箱 / 设置 / 配对界面、通知偏好、演示轮次结束与提醒、屏幕方向设置、Web 与 Tauri 通知桥。
- 文档：v0.3 设计基线与视觉稿（含横竖屏与方向设置）、根 README（本文）；M1 实现进度见 `docs/06-test-plan-roadmap.md §12`。

**尚未完成（M2 起）**

- 手机端真实 LAN / BLE 传输：配对握手、WSS 客户端、BLE GATT / ABF、断线重连、快照游标与确认。
- 手机本地持久化（SQLite）、通知去重、静音时段、后台到达与点击深链；浏览器 / Tauri 演示通知目前只由演示按钮触发。
- Android 8+ 前台服务（后台守候，默认关闭）、通知渠道；iOS 16+ 本地通知、`bluetooth-central` 后台模式。
- 原生方向锁定与首帧应用（`set_screen_orientation` 目前只校验参数，Web 端写入偏好并更新 `data-orientation`）。
- Android / iOS 真机构建与 06 第 6 节的 T-DEVICE / T-ORIENT / T-POWER 等用例；DSH 契约 D-01～D-10 的实机结论。

## 安全与隐私边界

- 没有账号、云端、中继或 APNs / FCM；手机与电脑通过 LAN 或 BLE 直连，详细协议与错误码见 [docs/05-protocol-api.md](docs/05-protocol-api.md)。
- 关闭摘要分享时，事件与通知只含会话元数据；即使开启，摘要也只进入 App 收件箱与详情，不进入通知正文。
- 本地测试数据、证书与 SQLite 文件位于被 `.gitignore` 排除的目录或临时目录中；真实部署前请在 06 的真机矩阵上复核后台送达率与耗电。

## 许可

见 [LICENSE](LICENSE)。
