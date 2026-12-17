# 06 · 测试计划与路线图

> 版本：v0.5（Qoder 多 Agent 接入增补） · 2026-12-17  
> 范围：DSH + Qoder + Android + LAN 的当前实现（v0.5）；iOS、BLE、其他 Agent 适配器为后续里程碑  
> 关联：[需求](01-requirements.md) · [架构](02-architecture.md) · [UI 设计](03-ui-ux-design.md) · [DSH 适配](04-dsh-adapter.md) · [Qoder 适配](08-qoder-adapter.md) · [协议](05-protocol-api.md) · [三态专题](07-focus-and-visual-pairing.md)

## 1. 测试目标

1. **三态准确**：每个会话只落在「需要人工介入 / 进行中 / 已完成」之一；DSH 只有 `turn/end`、Qoder 只有 `Stop` / `StopFailure` / `SessionEnd` 能让进行中的轮次结束；空闲、超时、断链、快照刷新不制造完成。
2. **通知克制且可预测**：只有满足手机本地资格的新结束才发系统通知；前台不弹系统通知；通知标题只有「已完成 / 需要人工介入」，正文只有会话标题；同一事件不重复提醒，旧事件不补发。
3. **绑定够轻**：在 DSH 会话窗口「手机连接」弹窗，或 Qoder 的 `/agentbell-pair` / MCP 配对工具里出码；手机扫码/图片识别/粘贴邀请后确认；配对、刷新、解绑与错误状态均可复现；两个入口共用一次配对。
4. **端到端可重复**：`DSH 事件 / Qoder hooks → 对应插件归约与提交 → 共享 IPC → linkd 事件日志 → TLS WSS → 手机 SyncClient → 多 Agent 三态板/通知` 每一段都有测试或可重复脚本。
5. **省电护屏可验收**：纯黑基线、静态列表、无轮询、无信息流动画；Android 保持屏幕常亮仅在前台且用户开启时生效（不申请 `WAKE_LOCK`）；仅 38 px 品牌标记保留小范围三态动效，不可见时暂停、减少动效时关闭；后台行为可由用户关闭。
6. **不泄露内容**：抓包、日志与界面检查不出现对话全文、推理、工具参数/输出、错误堆栈；仅保留协议允许的元数据、可选摘要与标题。

## 2. 自动化基线

当前 `pnpm test` 共 **86** 项（`pnpm typecheck` 与 `pnpm build` 另行运行）：

| 套件 | 数量 | 覆盖重点 |
|---|---:|---|
| `packages/protocol` | 14 | 信封校验、邀请解析（含 IPv6/篡改）、ID、通知规则与两结局文案、快照分块/摘要校验、ABF/BLE/HKDF、HostClock、错误帧 |
| `services/linkd` | 17 | SQLite 主机/事件日志/快照/策略、配对窗口、配额与剪枝、证书指纹、TLS WSS 端到端（配对、hello、快照、增量、ack、token 撤销、过期/锁定） |
| `connectors/dsh` | 28 | 19 组 DSH 事件夹具（含 `approval/asked` / `approval/decided` 三态与轮次清理）、`approvalSeqsAfter` 未决审批回放选择、`request/context` 模型/提供方品牌识别、归约与工具/摘要脱敏、桥接队列重试、状态查询与解析、hydration（含最新品牌与审批事件）、配对 API 形状 |
| `apps/mobile`（模型） | 19 | 三态归约 `sessionStatus`、分组计数与已完成展示上限、通知资格全部门控、通知只两结局、通知去重、传输恢复/后台守候约束、演示数据覆盖三态与多品牌、离线品牌表与未知兜底、布局档位与平台解析 |
| `connectors/qoder` | 8 | 10 个生命周期 hook 三态机、真实结束映射与重复结束去重、标题清洗、状态文件/锁/失败重试、共享 host 启动参数、配对 QR 尺寸与 MCP `agentbell_pair` / `agentbell_status` stdio 协议 |

常用命令：

```bash
pnpm test
pnpm typecheck
pnpm build
CARGO_HOME=/tmp/agentbell-cargo-home cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml
```

## 3. 核心业务用例

### 3.1 会话三态与首页

| 编号 | 场景 | 期望 |
|---|---|---|
| T-MODEL-01 | `SessionView.state` 为 running | 归入「进行中」，行说明为运行时长（<1 分钟显示「刚刚开始」）；品牌标记运行环绕弧 |
| T-MODEL-02 | 空闲且最近一轮 `completed` | 归入「已完成」；无进行中动作 |
| T-MODEL-03 | `waiting_input` / `error` | 归入「需要人工介入」，说明分别为等待确认 / 本轮出错 |
| T-MODEL-04 | 空闲且最近一轮为 failed / cancelled / aborted | 归入「需要人工介入」，不误显示为已完成 |
| T-MODEL-05 | 6 个已完成会话 | 首页只渲染最近 5 个；顶部计数仍为 6；底部/侧边徽标显示需要介入总数（>99 显示 99+） |
| T-MODEL-06 | 100 个会话混合状态 | 三组顺序 attention → running → completed；组内按最近活动倒序；无横向滚动 |
| T-UI-01 | 行内容检查 | 每行只有 38 px 品牌标记、会话标题、`品牌名 · 一行状态说明`；无活动流、详情入口、收件箱、摘要、工具名或耗时流水 |
| T-UI-02 | 演示模式「标记完成 / 需要人工介入」 | 仅进行中行显示两个动作；点击后列表分组与计数更新；按偏好与前后台条件触发本地通知；不出现任何控制真实 Agent 的按钮 |
| T-UI-03 | 空状态 | 无会话时显示「暂无会话」与开始会话提示；页头计数为 0 |
| T-UI-04 | 离线/演示/已连接 | 页头状态与主机名正确；离线 banner 不遮挡操作；重新连上后消失 |
| T-UI-05 | 品牌展示与三态 | 演示多品牌行显示正确 Logo 与品牌名；未知 agent 显示首字母与原文；进行中环绕弧、注意态呼吸描边 + 菱形、已完成降饱和 + 勾选；`prefers-reduced-motion` 与 `document.hidden` 下动画停止/暂停且布局不抖动 |
| T-UI-06 | 离线品牌资源 | 41 个 SVG 随包加载，无图标网络请求；`dsh` 兼容显示 DeepSeek；SVG 统一 24 基准尺寸（`width/height=24`） |

### 3.2 通知资格与去重（手机本地）

| 编号 | 场景 | 期望 |
|---|---|---|
| T-NOTIF-01 | 前台收到本轮结束 | 只更新三态列表，不发系统通知 |
| T-NOTIF-02 | 后台/锁屏且权限允许、结果开关开 | `completed` → 标题「已完成」；`failed`/`aborted` → 标题「需要人工介入」；正文仅为会话标题；无摘要/耗时/路径/错误 |
| T-NOTIF-03 | 「已完成」或「需要人工介入」开关关闭 | 对应结局不通知；另一个结局不受影响；列表仍更新 |
| T-NOTIF-04 | `cancelled` | 永不通知；列表按最终会话状态显示 |
| T-NOTIF-05 | `aborted` 双端策略 | 仅当电脑端 `notify_on_aborted=true` 且手机「需要人工介入」开启才通知；否则静默更新 |
| T-NOTIF-06 | 事件过旧/未来 | 超过 ±120 秒（含时钟校正）不通知；不补发历史通知 |
| T-NOTIF-07 | 权限拒绝 | 不询问第二次；列表照常更新；设置页展示权限状态与指引 |
| T-NOTIF-08 | 同一 `event_id` / 同轮重放、重连补发 | 最多一次本地通知；`notified` 去重列表有界 |
| T-NOTIF-09 | 摘要开启 | 通知/三态首页不出现摘要；关闭摘要后快照与日志中的摘要被清理 |
| T-NOTIF-10 | 通知文案回归 | 文案只由两结局标题 + 会话标题组成；空标题回退「未命名会话」；模型测试锁定 |

### 3.3 配对与解绑

| 编号 | 场景 | 期望 |
|---|---|---|
| T-PAIR-01 | DSH 弹窗打开 | 显示二维码、5 分钟倒计时、电脑名、LAN 地址、证书短指纹；未就绪时给出可读原因与重试 |
| T-PAIR-02 | 手机扫码/图片识别/粘贴链接 | 三种入口都能进入确认页；确认页展示电脑名、地址、指纹；失败显示可读错误并可重试 |
| T-PAIR-03 | 配对成功 | linkd 单次消费配对窗口；手机保存账号快照并进入首页；随后能收到快照/增量 |
| T-PAIR-04 | 刷新二维码 | 旧窗口失效；未过期时复用；新二维码可配对；设备列表不含 secret/令牌 |
| T-PAIR-05 | 过期、错误 secret 次数 | 过期请求被拒；连续错误触发锁定（`PAIR_LOCKED`）；提示可操作 |
| T-PAIR-06 | 弹窗解绑 vs 手机解除配对 | 二次确认；设备令牌失效；旧连接以 `TOKEN_REVOKED` 被关闭；弹窗列表移除设备；手机回未配对 |
| T-PAIR-07 | 配对 API | GET overview / POST refresh、revoke；JSON 请求体上限 4 KiB；响应 `no-store`、`nosniff`；不额外返回 secret 字段/令牌 |

### 3.4 传输、重连与后台

| 编号 | 场景 | 期望 |
|---|---|---|
| T-LINK-01 | 邀请解析 | 支持 IPv4、主机名与方括号 IPv6，拒绝篡改/缺字段/非法 URL |
| T-LINK-02 | TLS WSS 握手 | 仅信任邀请指纹；不匹配立即失败；客户端携带 `Sec-WebSocket-Protocol: agentbell.v1` |
| T-LINK-03 | 配对后 hello/游标 | 新设备收快照但不为历史轮次发通知；重连带有效游标只补 `seq > cursor` |
| T-LINK-04 | 跳号、快照损坏、epoch 不符 | 丢弃不完整快照，回到修正/重同步；不显示虚假完成 |
| T-LINK-05 | 断网与退避 | 断链后按文档退避；token 撤销或协议不兼容停止重试并给出明确状态 |
| T-LINK-06 | Android 后台守候关闭（默认） | 切入后台关闭连接、停止重连；回前台恢复并补齐 |
| T-LINK-07 | Android 后台守候开启 | 只保持进入后台前已建立的连接；不新开连接/重试；后台断链后不自动重连；关闭开关或退出即停止服务与常驻通知 |
| T-LINK-08 | 方向/尺寸变化 | 只重排界面，不重建 WebView、不重连、不重同步、不重放通知；输入、滚动、设置子页、品牌标记静止画面保留 |
| T-LINK-09 | Android 保持屏幕常亮 | 默认开启；仅 App 可见且开关开启时窗口含 `FLAG_KEEP_SCREEN_ON`；关闭开关、切后台、换出或退出应用后清除；不申请 `WAKE_LOCK`，用户仍可主动锁屏 |

## 4. UI 走查与视觉验收

### 4.1 尺寸与档位

| 尺寸 | 档位 | 必查页面 |
|---|---|---|
| 390×844 | compact：底部两项 Tab + 单栏 | 欢迎、扫码/确认/错误、三态首页（空/演示/真实）、设置、屏幕方向 |
| 844×390 | split：左侧 Rail + 单栏内容 | 三态首页、设置、配对/扫码，确保极低高度可滚动操作 |
| 667×375 | short/split 回退边界 | 首页操作可达（低高度可滚动）、无横向溢出 |
| 200% 字号（待真机补测） | 各档位 | Tab/徽标、行说明、设置与方向单选可读可达 |

### 4.2 OLED 与省电

- 背景与大面积底使用 `#000000` / `--ab-surface-1`；不使用大面积高亮、渐变、图片插画或全屏闪烁。
- 只有 38 px 品牌标记可有小面积动效：进行中 50 px 环绕弧 4.8 s/圈（transform）、需要人工介入 1 px 描边 3.2 s 呼吸（opacity）、已完成静态；`prefers-reduced-motion` 或系统减少动效时关闭，`document.hidden` 时暂停；无整行或大面积动画。
- 无自动常亮与 `WAKE_LOCK`；Android 前台保持屏幕常亮仅为用户可控的窗口标志；无轮询接口、无滚动跑马灯；应用内每分钟只重算运行时长文本，不发起网络请求。
- 原始截图统计指标：纯黑占比、平均相对亮度、高亮像素及强调色占比按 [03 §8](03-ui-ux-design.md) 执行；v0.5 已完成 390×844、844×390 与 667×375 的第一轮人工走查，尚未做全页像素统计。

### 4.3 可访问性与输入边界

- 三态由文字（状态说明）+ 品牌标记上的形状/动效（环绕弧 / 菱形 + 描边 / 勾选）表达，不只靠颜色；每个品牌标记旁有可读品牌名，未知品牌显示首字母；分组标题可读为标题；Tab 有选中态与可读计数标签。
- 安全区适配；横屏扫码不与系统栏冲突；相机不可用时图片识别与粘贴链接必须可用。
- 关键操作区域 ≥ 48 dp；检查对比度与 200% 字号（见待办）。

## 5. DSH 契约与安全测试

| 编号 | 场景 | 期望 |
|---|---|---|
| T-DSH-01 | 17 组事件夹具（单轮/多轮/错误/blocked/中断/中止/分叉/子代理/静默/重放/多活动轮/启动 hydration/缺字段/摘要清理/过滤/顺序/模型品牌并归约与记录） | 归约与协议结果符合 [04 §3.2](04-dsh-adapter.md)；`model` 优先 `provider`、未知保持、品牌更新不触碰轮次状态、`TurnRecord.agent` 跟随；无虚假结束；无未脱敏内容 |
| T-DSH-02 | 真实 DSH 宿主 | 插件加载 bundle、注册路由与「手机连接」按钮；linkd 事件数随真实会话增长；手机三态随 `turn/end` 更新 |
| T-DSH-03 | 升级预检 | 替换新 DSH 版本后先跑夹具与弹窗冒烟，再启用同步；接口变化时明确报错而不是静默结束 |
| T-SEC-01 | 日志检查 | 不含 token、配对 secret、二维码载荷、会话正文、摘要正文与消息正文 |
| T-SEC-02 | 抓包/字段检查 | 协议消息不出现推理、工具参数/输出、代码、完整工作目录、原始 `model` / `provider`；`request/context` 仅在电脑端归约成 `agent` key；标题和可选摘要符合上限 |
| T-SEC-03 | 配对接口 | 非 GET/HEAD 的 overview 被拒；refresh/revoke 非 POST 被拒；超 4 KiB 与非 JSON 被拒；响应头正确；不额外返回 secret/令牌 |
| T-SEC-04 | 传输 | 错误证书指纹拒绝；明文/无子协议请求被拒；吊销令牌立即失效 |

### Qoder 契约与共享链路测试

| 编号 | 场景 | 期望 |
|---|---|---|
| T-QODER-01 | 10 个 Qoder 生命周期 hook（`UserPromptSubmit`、`PermissionRequest`、`PreToolUse`、`PostToolUse`、`PostToolUseFailure`、`PermissionDenied`、`Notification`、`Stop`、`StopFailure`、`SessionEnd`） | 只有 `Stop` → completed、`StopFailure` → failed、`SessionEnd` → cancelled；权限/等待事件进入 `waiting_input`，权限/工具返回后恢复 `running`；终态重复结束不产生第二条记录；空闲不推断结束 |
| T-QODER-02 | 标题清洗、状态持久化与 hook 幂等 | 首条 prompt 去代码/链接/HTML 后截断 80 字符；空标题回退「Qoder 会话」；会话上限 80、锁串行、先提交后落盘、失败重试一次；stdout 静默、退出码 0 |
| T-QODER-03 | 多 Agent 共享链路（隔离 `AGENTBELL_HOME` 的 E2E） | 同一 linkd 快照同时出现 Qoder 与 DSH 会话，`agent` 分别为 `qoder` 与 DSH 品牌（实测 `deepseek`）；Qoder 结束记录 `summary=null`；`agentbell-qoder pair/status` 与 MCP `agentbell_status` 返回同一 host；单一配对设备可接收两类会话 |
| T-QODER-04 | 配对入口与二维码 | `agentbell_pair` 通过 linkd 创建/复用 5 分钟配对窗口，把 PNG 写到 `<dataDir>/qoder/pair-<id>.png` 并返回本地 Markdown 图片行；助手在最终回复里原样单独输出该行，Qoder 0.6.9 将其渲染为可扫描二维码（普通 MCP image 块不会直接显示）；`refresh` 换新；`agentbell_status` 不生成二维码；DSH 与 Qoder 入口指向同一 linkd |
| T-QODER-05 | Qoder 插件安装 | `qodercli plugins validate` 通过（10 hooks / 1 MCP server / 1 command / 1 skill）；`qodercli plugins install` 启用且 Desktop 注册表已登记；Qoder Desktop `/plugins reload` 后 `/agentbell-pair` 返回并渲染本地 PNG 二维码 |

## 6. 发布门槛

- **P0**：任一自动化测试失败；出现虚假结束/虚假通知；通知包含摘要或会话标题以外的任务内容；token/secret 进入日志；配对绕过指纹；重复通知；首页可见旧信息流/详情/收件箱入口；OLED 基线破坏；构建失败。任一项阻断发布。
- **P1**：主要功能错误但可绕过；后台耗电/送达严重不达标；已移除能力的旧文案仍在用户文档或界面出现。默认阻断，需记录原因与处理计划。
- **P2**：轻微文案、样式或非关键路径体验问题，可排期处理。

## 7. 当前验证记录（v0.5，2026-12-17）

### 已完成

- 代码：三态模型、首页重写、设置精简、通知两结局文案与协议测试更新；移除旧 `Detail.tsx` / `Focus.tsx`；同步 `useSync` 通知偏好（`completed` / `attention`）；Qoder 连接器 8 项测试与共享链路 E2E。
- 自动化：`pnpm test` **86 项通过**（protocol 14 / linkd 17 / DSH 28 / Qoder 8 / mobile 19）；`pnpm typecheck` workspace 通过；`pnpm build` 通过（Vite 有动态/静态混合导入警告，不影响产物）。
- 浏览器走查：390×844 与 844×390 的 v0.5 三态会话板（多品牌演示、三态动效，顶部计数「进行中 2 · 需要人工介入 2 · 已完成 1」）与设置页；品牌 SVG 全部加载成功，无控制台错误；两种尺寸均无横向溢出，844×390 列表可纵向滚动，演示模式页头不显示主机名；模拟 `prefers-reduced-motion: no-preference` 时 `.brand-orbit` 4.8 s / `.brand-halo` 3.2 s 运行，`reduce` 时动画为 none；截图保存于 [assets/ui-v05-sessions.png](assets/ui-v05-sessions.png)、[assets/ui-v05-settings.png](assets/ui-v05-settings.png)、[assets/ui-v05-sessions-landscape.png](assets/ui-v05-sessions-landscape.png)。
- Android 构建与安装：v0.5 品牌增补 debug APK 已重打并校验（2026-12-17）：`app.agentbell.mobile` `0.5.0` / versionCode `5000`，minSdk 24 / target 37，`arm64-v8a`，63.88 MB（66,980,999 字节），SHA-256 `98762c07dae7262b0ad0f2407b8b38771cacf0c547002284b71ccc096a3ea633`；`aapt` 校验包信息、合并清单权限与前台服务，原生库内嵌 Web 资源与 41 个品牌 Logo。已通过 ADB 安装到 MEIZU 21（`461QYFFQ224EJ`）并启动，设备端版本 `0.5.0` / versionCode `5000`；真机配对与后台通知复测仍待执行。
- Qoder 接入（2026-12-17）：`@agentbell/qoder-connector` 8 项自动化通过；隔离 `AGENTBELL_HOME` E2E 中 Qoder hooks 与 DSH 事件写入同一 linkd，快照同时含 `agent: "qoder"`（idle，已完成轮）与 `agent: "deepseek"`（running），配对 host ID 一致；`qodercli plugins validate` 通过（10 hooks / 1 MCP server / 1 command / 1 skill），插件已安装到 `~/.qoder/plugins/cache/local/agentbell-qoder/local`。
- 历史已验证链路（v0.4，v0.5 未改动传输/配对核心）：Android debug APK 在 MEIZU 21（Android 16 / API 36）上经 LAN 完成真实配对与同步；DSH Desktop `0.3.0-rc.2` 加载本地 bundle，`sessionQuery` hydration 正常；WSS 子协议 `agentbell.v1` 生效。
- DSH 审批与屏幕常亮修复（2026-12-17）：`approval/asked` → `waiting_input`（需要人工介入）、`approval/decided` / `turn/end` 清除，连接时回放未决审批；DSH connector 28 项、mobile 19 项、全量 86 项通过，`pnpm typecheck` / `pnpm build` 通过。DSH bundle 已重建并在桌面 profile 重载，`plugin.log` 记录 `approvals_hydrated=8` 的连接日志。Android 新增 `set_keep_awake` 原生命令与设置「保持屏幕常亮」（默认开、仅前台生效）；debug APK 重打（67,032,207 字节，SHA-256 `88dd185a716df03eda6712003151d644e6cee63a7a89d90b2a7883e85548d524`）并已通过 ADB 安装到 MEIZU 21；前台窗口 `dumpsys window` 确认含 `fl=KEEP_SCREEN_ON`，设置页已显示「保持屏幕常亮」开关与说明；通过 WebView DevTools 切换开关，确认关闭后窗口标志清除、重新开启后恢复。真机审批框→手机「需要人工介入」的端到端观察仍待人工确认。

### 待完成（发布前）

- [ ] 在真机安装 v0.5 APK 并复跑：扫码配对 → 三态首页 → 后台通知 → 解除绑定。
- [ ] 在 Qoder Desktop 中执行 `/plugins reload`，于真实 Qoder 会话内运行 `/agentbell-pair` 完成手机配对，并复测 DSH 与 Qoder 在同一手机首页的三态切换与通知。
- [ ] 真机相机扫码与图片识别、横竖屏方向偏好、200% 字号走查。
- [ ] 原始截图 OLED 像素统计；锁屏/后台守候耗电与送达复测。
- [ ] 通知点击深链（当前仅系统打开 App）；显式 Origin/Sec-Fetch-Site 校验；手机端存储从 localStorage 迁移到 SQLite/Keystore/Keychain。
- [ ] iOS 构建与真机验证（尚未开始）。

## 8. 路线图

### M2 · 手机端 LAN 垂直切片（已完成基础版）

- 完成：邀请解析、传输抽象、TLS 指纹固定 WSS、配对/hello/快照/增量/命令/重连、通知回调；Android 壳层与真机 LAN 配对；DSH 宿主 bundle、可视化「手机连接」弹窗；Android 后台守候实验性插件。
- 增补（2026-12-17）：会话行离线品牌 Logo（LobeHub Icons 41 个 SVG）+ 三态小幅动效；DSH 适配器从 `request/context` 识别模型/提供方品牌、重连 hydration；演示数据覆盖多品牌；模型/适配器/UI 回归通过。
- Qoder 接入增补（2026-12-17）：Qoder 生命周期 hook 归约、共享 linkd 按需启动、`agentbell_pair` / `agentbell_status` MCP 工具、`/agentbell-pair` 命令与技能；单机 E2E 验证 DSH + Qoder 会话进入同一快照与同一配对主机；真机多 Agent 同屏待用户绑定验证。
- 遗留：见 §7 待完成。

### P1 · 稳定性与体验

- 通知点击深链、后台/锁屏实测与耗电优化、Android 通知渠道细分（仅在实测有收益时）。
- 手机本地 SQLite + 系统安全存储，多电脑显式切换与设备清理。
- DSH 标题更新与删除事件的更细粒度覆盖；配对 API 的显式来源校验；完整 OLED 像素预算与无障碍回归。

### P2 · 平台与多 Agent 扩展

- **iOS**：Xcode 工程、签名、后台策略；未实现前不在文案中承诺 iOS 后台送达。
- **BLE / ABF**：如重启，必须先验证后台约束与「真实结束、不猜结束」；当前版本不宣称支持。
- **多 Agent 适配器**：Qoder 已接入（见 [08](08-qoder-adapter.md)）；Workbuddy、opencode、Claude Code、Codex 继续按同一约束落地。每个适配器必须交付真实「本轮结束」契约、结果映射、脱敏测试与至少一次真实工具闭环；同时在各自应用界面内提供可视化配对入口。适配前不得用空闲/超时替代结束信号。

## 9. 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| DSH RC 接口变化 | 插件无法归约或误判结束 | 固定夹具 + 真实宿主冒烟；升级前先跑契约测试 |
| 系统杀后台/厂商省电 | 锁屏收不到实时通知 | 后台守候默认关并标注实验性；回前台补齐；文案不承诺随时送达 |
| Android 后台服务耗电 | 用户关闭功能 | 仅保持既有连接，不新开/不重试；开关随时关闭；后续实测调优 |
| 相机 WebView 兼容性 | 无法扫码 | 图片识别与粘贴邀请折叠备选；权限拒绝可读提示 |
| localStorage 存令牌 | 设备被物理访问时风险提高 | 下一里程碑迁移 Keystore/Keychain + SQLite，文档明确现状 |
| 锁屏显示会话标题 | 标题含敏感信息 | 通知正文最小化；用户可在系统设置隐藏锁屏内容 |
| 配对弹窗同源校验不足 | 本机恶意页面尝试调用 | 当前依赖 DSH 本机服务与浏览器同源策略，尽快补显式校验 |
| 多 Agent 语义差异 | 误报结束或漏报 | 每个适配器单独验证；未验证不接入 |
| 模型 / 网关品牌误识别 | 列表显示错误 Logo 或过度信赖单一网关品牌 | 模型优先、提供方回退、未知保留现状/回退 `dsh`；只在 `request/context` 后续更新；规则与 41 个内置图标有独立测试；UI 同时显示品牌文字兜底 |
| Qoder hooks 语义变化或 hook 未触发 | 会话状态停滞或误报结束 | 固定 10 个 hook 契约与自动化夹具；`qodercli plugins validate`（10 hooks / 1 MCP）；Qoder 升级前复跑 validate 与 `connectors/qoder` 测试；hook 命令始终 0 退出并留日志 |
| Qoder 安装目录冲突 / 权限 | 插件未启用或旧 bundle 残留 | `qodercli plugins validate` 后安装，检查 `~/.qoder/plugins/blocked.json` 与 `installed_plugins.json`；安装后 `/plugins reload`；bundle 随仓库可重建 |

## 10. 本版变更

- **v0.5（2026-12-17）**：首页从旧焦点/详情/收件箱收敛为三态会话板；通知收敛为两结局 + 标题；测试计划改为三态、两结果通知、可视化配对和 Android 后台守候；路线图更新为当前真实状态（73 项自动化测试 + 待完成项）。
- **v0.5 品牌增补（2026-12-17）**：加入 41 个离线品牌 SVG、DSH 模型/提供方品牌归约与 hydration、三态品牌动效与 `motion-paused`/减少动效约束；自动化测试更新为 76 项（new fixture 17、mobile 19）。
- **v0.5 Qoder 增补（2026-12-17）**：新增 Qoder 插件/hook 归约/共享 linkd/MCP 配对工具与命令技能；自动化测试更新为 84 项（新增 Qoder 8 项）；补充共享链路 E2E、安装/重载验证与真机多 Agent 同屏待办。同日修复 Qoder 对话不显示二维码：`agentbell_pair` 改为写入本地 PNG 并返回 Markdown 图片行（Qoder 0.6.9 的聊天渲染器只读本地图片，不渲染普通 MCP image 块），测试、命令与技能同步更新。
- **v0.5 修复增补（2026-12-17）**：DSH 审批事件接入三态与未决审批回放；Android 前台「保持屏幕常亮」开关与 `set_keep_awake` 命令；自动化测试更新为 86 项（DSH 28 / mobile 19）。
