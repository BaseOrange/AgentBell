---
description: 在 Qoder 中显示 AgentBell 手机配对二维码
description_zh: 绑定或重新绑定 AgentBell 手机端时显示可扫描的配对二维码
argument-hint: "[refresh]"
---

# 绑定 AgentBell 手机

调用同一插件提供的 MCP 工具 `agentbell_pair`，把返回的二维码图片直接展示给用户。

- 用户输入为 `refresh`、`重新生成`、`换一个` 时传 `refresh: true`；其余情况默认不带参数，以复用仍然有效的邀请。
- 必须原样展示工具返回的 `image/png` 内容块，不要把二维码改写为文字、链接或自造的 ASCII 图。
- 工具返回的文本里有主机名和有效期，照实转达：一台电脑上的 DSH 与 Qoder 共用同一个手机绑定，二维码一次性使用且不要转发。
- 用户只想确认连接状态时调用 `agentbell_status`，不要重新生成二维码。
