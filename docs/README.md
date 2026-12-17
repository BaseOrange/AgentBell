# AgentBell 文档

> 状态：v0.4 设计基线 · 2026-12-17
> 首版范围：DSH（DeepSeek Harness）+ Android / iOS  
> 一句话：Agent 每一轮结束，手机亮一次。

AgentBell 是一款用 Tauri 2 构建的移动端「Agent 关注器」。手机通过局域网或低功耗蓝牙直连自己的电脑，**一次只关注一个正在进行的 Agent 会话**，回答三个问题：还在进行吗？本轮结束了吗？需不需要我介入？绑定在 DSH 会话窗口内通过「手机连接」二维码完成，无需打开控制台或粘贴链接。它没有账号、没有云端、没有中继，也不做远程推送。UI 以纯黑 OLED 画布为基线，靠事件驱动更新；竖屏单栏、横屏按窗口尺寸自适应，用户可指定跟随系统、竖屏或横屏。

> **v0.4 变更（2026-12-17）**：手机端从多会话信息流改为「专注一个会话」首页（其他会话只在安静计数与结束记录中可见）；默认只对焦点会话的结束发通知；绑定主路径改为 DSH 内「手机连接」二维码弹窗 + 手机扫码，CLI 退为诊断/备用入口。详见 [07](07-focus-and-visual-pairing.md)。

> 后台送达的边界：LAN 进入后台默认断开；Android 在 P0 提供默认关闭的「后台守候（实验性）」前台服务，用户开启后只保持进入后台前已建立的本地连接（本轮为 LAN WSS，后续 BLE），不新开扫描或重连；iOS 由系统调度蓝牙后台。产品不承诺随时送达。

> **实现进度（2026-12-16）**：M1 纵向切片已落地协议、linkd、DSH 连接器 / CLI 与手机端界面；M2 LAN 垂直切片已接通手机端邀请解析、配对、TLS 指纹固定 WSS、快照 / 增量同步、真实会话与通知回调，并在 Android 真机与 DSH Desktop 真实宿主中完成 LAN 配对与同步验证。BLE、本地 SQLite、系统后台送达与 iOS 构建待后续里程碑。可运行命令、已完成项与限制见根 [README](../README.md) 与 [06 §12](06-test-plan-roadmap.md)。

## 文档索引

| 文档 | 内容 | 读者 |
|---|---|---|
| [01-requirements.md](01-requirements.md) | 产品目标、场景、范围、功能需求、业务规则、非功能指标与 P0 验收 | 产品、设计、研发、测试 |
| [02-architecture.md](02-architecture.md) | 直连架构、手机端与电脑端组件、关键流程、技术选型、安全与部署 | 研发、测试 |
| [03-ui-ux-design.md](03-ui-ux-design.md) | Quiet Signal 视觉系统、页面与交互、通知文案、OLED 防烧屏与省电约束、可访问性 | 设计、前端、测试 |
| [04-dsh-adapter.md](04-dsh-adapter.md) | DSH 事件契约、结束判定、投影与摘要、插件/linkd 分工、M1 待验证项 | DSH 适配器研发、测试 |
| [05-protocol-api.md](05-protocol-api.md) | 配对（SPAKE2 / BLE）、LAN WSS、BLE GATT、事件日志与快照、同步与确认、通知规则、错误码 | 移动端、连接器研发 |
| [06-test-plan-roadmap.md](06-test-plan-roadmap.md) | 测试矩阵、发布门槛、里程碑、后续 Agent 适配路线与风险 | 全体 |
| [07-focus-and-visual-pairing.md](07-focus-and-visual-pairing.md) | v0.4 专注会话、结束结论、扫码绑定与 DSH 内「手机连接」可视化入口 | 产品、设计、研发、测试 |

UI 视觉稿：[assets/ui-mockup.svg](assets/ui-mockup.svg)（v0.3，四屏竖屏基线；[PNG 预览](assets/ui-mockup.png)）；横竖屏适配与方向设置见 [assets/ui-mockup-orientation.svg](assets/ui-mockup-orientation.svg)（[PNG 预览](assets/ui-mockup-orientation.png)）。

v0.4 专注模式实机走查截图：[专注首页](assets/ui-focus-home.png) · [扫码欢迎页](assets/ui-focus-pairing.png) · [选择关注会话](assets/ui-focus-picker.png)。

## 设计基线速览

| 决策 | 结论 | 详见 |
|---|---|---|
| 移动端框架 | Tauri 2 + React + TypeScript + Vite；BLE、通知、Keystore/Keychain 等原生能力由 Rust / Tauri 插件桥接 | [02](02-architecture.md) |
| 连接拓扑 | 电脑与手机直连：LAN（TLS 1.3 + WSS，证书指纹固定）或 BLE（GATT + LE Secure Connections + 应用层 HMAC）；无中继、无账号、无云同步 | [02](02-architecture.md)、[05](05-protocol-api.md) |
| 电脑端组成 | DSH 插件只监听事件并归约；同包分发的 `agentbell-linkd` 负责事件日志、LAN/BLE 监听、配对与快照 | [02](02-architecture.md)、[04](04-dsh-adapter.md) |
| 结束信号 | DSH 持久化的 `turn/end`；不把 Agent 空闲、超时、断链或 `turn-stopping` 当作结束 | [04](04-dsh-adapter.md) |
| 结束结果 | `completed` / `failed` / `cancelled` / `aborted`；默认提醒前三种及出错结果，`aborted` 需电脑端 `notify_on_aborted=true` 且手机允许 | [05 §6.1](05-protocol-api.md) |
| 通知由谁决定 | 电脑端只给事实与自身策略；手机结合通知权限、静音时段、前台状态与事件新鲜度做最终判断，生成固定文案的本地通知 | [05 §6](05-protocol-api.md) |
| 首版外观 | 仅深色、纯黑 OLED；无大面积高亮、无渐变/磨砂/位图插画；运行中会话只有一个 6 dp 状态点可低频呼吸，可随系统「减少动效」关闭 | [03](03-ui-ux-design.md) |
| 方向与自适应布局 | 设置 → 显示 → 屏幕方向三选一（跟随系统默认 / 竖屏 / 横屏），只影响本 App，首帧前由原生壳层应用；compact 底部 Tab + 单栏，short 为 Rail + 单栏，split 为 Rail + 会话/收件箱主从；旋转/切换保留路由、筛选、滚动与输入，不重连不同步 | [01](01-requirements.md)、[03 §3.2](03-ui-ux-design.md)、[06 §6.7](06-test-plan-roadmap.md) |
| 省电与防烧屏 | 不提供屏幕常亮、低亮度值守、桌面小组件；前台事件驱动、下拉刷新一次性补齐；进入后台停止 mDNS、扫描与 LAN 重连；Android 后台守候只保留已建立连接与协议心跳 | [03 §8](03-ui-ux-design.md)、[06](06-test-plan-roadmap.md) |
| 后台提醒 | 无 APNs/FCM。iOS 用 `bluetooth-central` 后台模式，由系统调度并尽力唤醒（LAN 进后台断开）；Android 可显式开启默认关闭的「后台守候（实验性）」前台服务，仅保持进入后台前已建立的本地连接（本轮为 LAN WSS，后续 BLE），不新开扫描或重连；退出应用后不提醒 | [01](01-requirements.md)、[05](05-protocol-api.md) |
| 隐私默认值 | 手机只收会话元数据与结束记录；助手摘要默认不离开电脑，开启后也只放在 App 内，不进入通知正文；通知只含结果、会话名、耗时 | [01](01-requirements.md)、[04](04-dsh-adapter.md)、[05](05-protocol-api.md) |
| 平台基线 | 手机：Android 8.0（API 26）+、iOS 16+；电脑：macOS / Ubuntu / Windows（Windows 的 BLE 外设能力待 M1 验证） | [02](02-architecture.md) |
| 版本路线 | P0：DSH + Android/iOS 闭环；P1：通知快捷动作与体验优化；P2：Qoder、Workbuddy、opencode、Claude Code、Codex 逐个验证后接入 | [06 §8](06-test-plan-roadmap.md) |
| 专注模式 | 手机首屏只有一个焦点会话：状态、结论、最多两个动作；首次优先建议进行中的会话，空闲/已完成会话不自动抢占焦点；焦点会话消失自动改选 | [07 §2](07-focus-and-visual-pairing.md) |
| 专注通知 | 默认「只关注焦点会话」（`focusedOnly=true`）：仅焦点会话本轮结束时提醒；其他会话结果只进入安静计数与结束记录 | [07 §2.3](07-focus-and-visual-pairing.md)、[05 §6](05-protocol-api.md) |
| 可视化绑定 | DSH 会话窗口右上角「手机连接」→ 弹出二维码与倒计时、连接信息、已绑定手机列表（刷新/解除绑定）；手机主路径为扫码，粘贴链接为折叠备选 | [07 §3–4](07-focus-and-visual-pairing.md)、[04](04-dsh-adapter.md) |

## 建议阅读路径

- **想确认产品做什么**：01 → 03 的页面部分 → 06 的里程碑与发布门槛。
- **准备开工**：02 → 04 → 05，然后对照 06 的 M1 垂直切片拆分任务。
- **评审 UI**：03 → [竖屏视觉稿](assets/ui-mockup.svg) → [横竖屏与方向视觉稿](assets/ui-mockup-orientation.svg) → 03 的验收清单。
- **新增 Agent 适配**：先读 02 的适配器边界与 06 §8.5，再按 04 的结构写新的适配器文档；不要预设事件名。

## 核心术语

| 术语 | 含义 |
|---|---|
| Agent | 能自主调用模型与工具的助手，例如 DSH、Claude Code、Codex。 |
| 会话（Session） | 一段持续的工作上下文，可在同一会话里连续发起多轮。 |
| 轮次（Turn） | 用户的一次输入所引发的完整处理过程，可能包含多个模型步骤和工具调用。 |
| 结束信号 | 一轮真正收束的事件；DSH 中为持久化的 `turn/end`。 |
| 适配器（Connector） | 电脑上把某个 Agent 的真实状态与结束信号转成统一投影的组件；每个 Agent 一个。首版为 DSH 插件。 |
| 链路助手（linkd） | `agentbell-linkd`，本机用户级进程：本机事件日志、mDNS、LAN WSS、BLE GATT 外设、配对与快照。 |
| 事件日志 | linkd 保存在电脑本机的统一事件记录，分配 `host_seq`，供手机按游标补齐。 |
| 本轮摘要 | 可选、默认关闭的 160 字符以内助手纯文本；由电脑端脱敏截断，仅在 App 内显示。 |
| 收件箱 | 手机本地保存的结束记录列表；离线补齐超过 120 秒的记录只入收件箱、不提醒。 |
| 后台守候 | Android P0 可选前台服务（实验性，默认关闭），用户显式开启后仅维持进入后台前已建立的 LAN WSS（后续 BLE）链路并显示低干扰常驻通知；不是常亮界面；iOS 由系统调度蓝牙后台。 |
| 同轮幂等 | 同一 `event_id` 的 `turn.ended` 无论重连、补齐多少次，都只提醒一次、只占一条记录。 |
| 方向偏好 | 本机设置 `screen_orientation`：`system`（默认，跟随系统）/ `portrait`（竖屏）/ `landscape`（横屏）；不改变系统旋转锁定，不参与协议与通知资格。 |
| 布局档位 | 按实际内容窗口尺寸选择的 compact / short / split；与方向偏好取值分离，同一方向偏好下窗口变窄或变宽也会切换档位。 |

## 文档约定

- 需求编号：`FR-*` 功能、`NFR-*` 非功能、`V-*` 待验证项、`D-*` 已定决策；测试编号 `T-*`，DSH 契约验证项 `D-*` 与夹具 `F-*`。
- 「必须 / 应当 / 可以」分别表示 P0 必须满足、P0 默认满足但可有明确例外、P1 可选。
- DSH 相关结论以 2026-12-16 对运行中 DSH `0.3.0-rc.2` 的只读检查为依据；DSH 仍处于 RC 阶段，涉及接口的假设在 M1 用契约测试锁定。
- 实现偏离本文档时，先更新文档并说明原因，再改代码；文档之间出现冲突时，以 01 的需求编号与 05 的协议定义为准，并回写其余文档。

## 本版变更（v0.3）

- 新增屏幕方向偏好（跟随系统/竖屏/横屏）与原生首帧应用，不改系统旋转锁定，切换不触发重连、同步或重新配对。
- 按窗口尺寸定义 compact / short / split 三档布局：竖屏底部三 Tab 单栏，横屏/宽窗使用 Rail，会话与收件箱为主从双栏；设置与配对保持单栏，200% 字号空间不足时双栏退化为 Rail + 单栏。
- 旋转或切换方向时保留路由及来源、选择、筛选、各栏滚动、已输入内容、弹窗与横幅，不重载 WebView；软键盘弹出不改变档位。
- 补充四边安全区、横屏主机选择对话框、扫码与确认页、横竖屏 OLED 预算和 T-ORIENT-01～06 测试用例；协议仍为 `v=1`，DSH 适配器契约无变化。
