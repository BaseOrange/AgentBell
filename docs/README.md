# AgentBell 文档

> 版本：v0.5（极简三态、可视化绑定与 Qoder 多 Agent 接入）· 2026-12-17  
> 当前交付范围：DSH + Qoder 电脑端连接器、Android 手机端、LAN 直连  
> 一句话：每个 Agent 会话，手机只看三种状态——进行中、已完成、需要人工介入。

AgentBell 是一款用 Tauri 2 构建的 Agent 会话状态提醒应用。手机与电脑在同一局域网直连，没有账号、云端或中继。电脑端由 DSH 插件与 Qoder 插件把各自会话归约为三态投影，写入同一个本机 linkd；linkd 保存事件日志并经 TLS + WSS 提供给已配对手机。手机首页只列三组会话（每行有品牌 Logo、会话标题与一行状态说明），会话本轮真正结束时按用户偏好发本地通知。绑定可在 DSH 会话窗口的「手机连接」弹窗或 Qoder 的 `/agentbell-pair` 中扫码完成，两个入口共用一次配对。

> **v0.5 变更**：删除焦点会话、详情页、收件箱、结束记录与活动流；首页改为「需要人工介入 / 进行中 / 已完成」三组；通知只保留「已完成」「需要人工介入」两种标题加会话标题；设置精简为两个结果开关、通知权限、Android 后台守候与屏幕方向。详见 [07](07-focus-and-visual-pairing.md)。

> **实现边界**：当前传输与后台守候仅完成 LAN + Android；BLE、mDNS、iOS 构建、手机端 SQLite/系统安全存储仍是后续项。Android「后台守候（实验性）」默认关闭，开启后只维持进入后台前已建立的连接，不新开扫描或重试；不承诺随时送达。

> **多 Agent 边界**：一台电脑上一个 linkd、一份配对设备列表，DSH 与 Qoder 的多个会话可同时在手机首页出现；当前支持单 host（一台手机绑定一台电脑），多电脑切换尚未实现。Qoder 接入基于 Qoder App `0.6.9` 与 qodercli `1.0.8` 的真实 hooks / MCP 验证。

## 文档索引

| 文档 | 内容 | 读者 |
|---|---|---|
| [01-requirements.md](01-requirements.md) | 产品目标、三态需求、通知、可视化配对、设置、非功能指标、验收与风险 | 产品、设计、研发、测试 |
| [02-architecture.md](02-architecture.md) | 当前 LAN 直连架构、手机与电脑组件、数据所有权、安全与演进路线 | 研发、测试 |
| [03-ui-ux-design.md](03-ui-ux-design.md) | Quiet Signal 视觉系统、三态首页、设置、通知文案、OLED 护屏与省电、可访问性 | 设计、前端、测试 |
| [04-dsh-adapter.md](04-dsh-adapter.md) | DSH 事件契约、结束映射、归约与 hydration、linkd 分工、可视化配对 API | 适配器研发、测试 |
| [05-protocol-api.md](05-protocol-api.md) | 消息信封、配对与 hello、快照/增量/ack、通知规则、错误码、规划中的 BLE 附录 | 移动端、连接器研发 |
| [06-test-plan-roadmap.md](06-test-plan-roadmap.md) | 自动化基线、测试矩阵、UI/OLED 验收、发布门槛与后续路线 | 全体 |
| [07-focus-and-visual-pairing.md](07-focus-and-visual-pairing.md) | v0.5 三态模型、极简首页、通知与可视化「手机连接」入口 | 产品、设计、研发、测试 |
| [08-qoder-adapter.md](08-qoder-adapter.md) | Qoder 生命周期 hook 契约、三态归约、共享 linkd 多 Agent 模型、MCP 配对工具、安装与验证 | 适配器研发、测试 |

## 当前设计速览

| 主题 | 结论 | 详见 |
|---|---|---|
| 手机界面 | 两项导航：会话 / 设置；会话页三组：需要人工介入 → 进行中 → 已完成；行内为 38 px 品牌标记 + 标题 + 一行状态说明；未知品牌显示首字母 | [03](03-ui-ux-design.md)、[07](07-focus-and-visual-pairing.md) |
| 品牌识别 | DSH 插件从 `request/context` 的 `model` 识别 41 个内置模型/Agent 品牌（回退提供方，再回退 `dsh`）；手机离线读取内置 LobeHub SVG，无网络取图 | [04 §2–4](04-dsh-adapter.md)、[品牌资源说明](../apps/mobile/src/assets/brands/NOTICE.md) |
| 三态来源 | `running` → 进行中；`waiting_input` / `error` / 最近轮非正常结束 → 需要人工介入；空闲且最近轮 completed → 已完成 | [07 §2.1](07-focus-and-visual-pairing.md) |
| 结束信号 | DSH 持久化的 `turn/end`；空闲、超时、断链、快照刷新、`agent/status` 或 `turn-stopping` 都不算结束 | [04 §2–3](04-dsh-adapter.md) |
| 结果与通知 | 协议保留四结果；通知只两结局：`已完成`（completed）与 `需要人工介入`（failed/aborted）；`cancelled` 不通知；`aborted` 须电脑策略与手机开关同时允许 | [05](05-protocol-api.md)、[07 §2.3](07-focus-and-visual-pairing.md) |
| 通知判定 | 手机本地判断权限、前后台、结果开关、策略、±120 秒新鲜度与 `event_id` 去重；正文只有会话标题 | [01 FR-02](01-requirements.md)、[05](05-protocol-api.md) |
| 配对主路径 | DSH 会话窗口右上角「手机连接」，或 Qoder 中输入 `/agentbell-pair` / 说「绑定手机」→ 展示二维码（5 分钟）→ 手机扫码/图片识别/粘贴邀请 → 确认电脑名、地址、指纹 → 完成配对 | [07 §3–4](07-focus-and-visual-pairing.md)、[04 §5](04-dsh-adapter.md)、[08](08-qoder-adapter.md) |
| 多 Agent | 同一电脑上的 DSH 与 Qoder 共用一个 linkd、配对与手机会话板；Qoder 的 `Stop` / `StopFailure` / `SessionEnd` 映射为 completed / failed / cancelled，不推断结束；会话按 `agent` 字段区分品牌 | [08](08-qoder-adapter.md)、[02 §1.1](02-architecture.md) |
| 连接 | 同 LAN：自签证书 + TLS 1.3 + SHA-256 指纹固定 + WSS，子协议 `agentbell.v1`；无账号、无云端、无中继 | [02](02-architecture.md) |
| 省电护屏 | 纯黑 OLED 基线、无轮询、无信息流；小面积品牌标记三态特效：进行中环绕弧（4.8 秒/圈）、需要人工介入描边呼吸（3.2 秒/次）、已完成静态；不可见自动暂停，减少动效时关闭；Android 前台可保持屏幕常亮（默认开、仅 App 可见时生效、可关闭）；后台守候默认关 | [03 §8](03-ui-ux-design.md)、[01 NFR](01-requirements.md) |
| 后续 Agent | Qoder 已接入；Workbuddy、opencode、Claude Code、Codex 等继续逐个验证真实结束语义并提供各自界面入口 | [06 §8](06-test-plan-roadmap.md)、[08](08-qoder-adapter.md) |

## 截图与视觉资料

- v0.5 走查截图（390×844 与 844×390，含品牌 Logo 与三态特效）：[三态会话首页](assets/ui-v05-sessions.png) · [设置页](assets/ui-v05-settings.png) · [横屏会话首页](assets/ui-v05-sessions-landscape.png)
- 图标许可与映射：`apps/mobile/src/assets/brands/NOTICE.md`（LobeHub Icons MIT；品牌名称与 Logo 归各自权利人所有）
- v0.4 历史视觉稿（仅供对照，不代表当前功能）：[v0.3 视觉稿](assets/ui-mockup.svg) · [方向与布局视觉稿](assets/ui-mockup-orientation.svg) · [v0.4 专注首页](assets/ui-focus-home.png) · [v0.4 扫码欢迎](assets/ui-focus-pairing.png) · [v0.4 选择会话](assets/ui-focus-picker.png)

## 术语

| 术语 | 含义 |
|---|---|
| 会话（Session） | 一段持续的工作上下文，可包含多轮。 |
| 轮次（Turn） | 用户一次输入引发的完整处理过程，可能包含多个步骤与工具调用。 |
| 三态 | 手机首页的三个分组：需要人工介入 `attention`、进行中 `running`、已完成 `completed`。 |
| linkd | `agentbell-linkd`：本机用户级 Node 进程，负责 SQLite 事件日志、配对、TLS/WSS、快照与增量。 |
| 桌面栈 / bundle | `packages/dsh-bundle` 与 `connectors/dsh`：DSH 插件、事件归约、桥接、配对弹窗路由与客户端模块。 |
| Qoder 连接器 / 插件 | `connectors/qoder`：Qoder hook 归约与状态、共享 host 启动、配对 MCP 工具、`/agentbell-pair` 命令与技能；可执行 bundle 位于 `connectors/qoder/agentbell-qoder`。 |
| 后台守候 | Android 前台服务（实验性，默认关闭）：用户开启后维持进入后台前已建立的 LAN WSS，并显示低干扰常驻通知；与「保持屏幕常亮」相互独立。 |
| 方向偏好 | 本机设置 `system` / `portrait` / `landscape`，只影响 AgentBell，不改变系统旋转锁定。 |
| 布局档位 | 按窗口尺寸计算的 compact / short / split，与方向偏好相互独立。 |
| 品牌识别 | DSH 事件 `request/context` 的模型 / 提供方到手机品牌 key 的离线映射；DSH 兼容默认 `dsh`（显示为 DeepSeek 品牌）。 |

## 文档约定

- 需求编号：`FR-*` 功能、`NFR-*` 非功能；测试编号：`T-*`；DSH 夹具：`fixture 01..17`；Qoder 自动化 8 项。
- DSH 相关结论以 `0.3.0-rc.2` 的只读检查与源码核对为依据；升级 DSH 前先重跑适配器测试与真实宿主冒烟。
- Qoder 相关结论以 `0.6.9` App / `1.0.8` qodercli 的插件清单与 hook 实测为依据；升级 Qoder 前先重跑 `connectors/qoder` 测试与 `qodercli plugins validate`。
- 实现与文档不一致时先修文档或代码，再交付；文档之间冲突以 `01` 需求、`05` 协议、`07` 三态专题为准并回写其余文档。
