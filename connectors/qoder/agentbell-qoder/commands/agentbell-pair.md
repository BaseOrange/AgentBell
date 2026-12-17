---
description: 在 Qoder 中显示 AgentBell 手机配对二维码
description_zh: 绑定或重新绑定 AgentBell 手机端时显示可扫描的配对二维码
argument-hint: "[refresh]"
---

# 绑定 AgentBell 手机

调用同一插件提供的 MCP 工具 `agentbell_pair`，再把返回的 Markdown 图片行展示给用户。

- 用户输入为 `refresh`、`重新生成`、`换一个` 时传 `refresh: true`；其余情况默认不带参数，以复用仍然有效的邀请。
- Qoder 对话不直接渲染 MCP 工具结果里的图片块。工具返回的文本中有一行 `![AgentBell 手机配对二维码](<本地 PNG 路径>)`，必须在最终回复中原样、单独一行输出它（不要放进代码块、不要改写路径）；否则用户看不到二维码。
- 不要只回复“请扫描上方二维码”，也不要把二维码改写为文字、外链或自造的 ASCII 图。
- 工具返回的文本里有主机名和有效期，照实转达：一台电脑上的 DSH 与 Qoder 共用同一个手机绑定，二维码一次性使用且不要转发。
- 用户只想确认连接状态时调用 `agentbell_status`，不要重新生成二维码。
