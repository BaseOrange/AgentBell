---
name: agentbell-pair
version: 1.0.0
description: Show an AgentBell phone pairing QR code or connection status inside Qoder.
description_zh: 在 Qoder 对话里展示 AgentBell 手机配对二维码或查看电脑端连接状态。
user-invocable: true
argument-hint: "[refresh]"
---

# AgentBell 手机绑定

当用户想用手机 AgentBell 连接这台电脑、需要配对二维码、要求重新生成二维码，或询问手机是否已经连上 Qoder 时使用本技能。

## 工具

本插件提供两个 MCP 工具：

- `agentbell_pair`：生成手机配对二维码，保存为本地 PNG，并返回一行可直接放进回复的 Markdown 图片语法。可选参数 `refresh: true`（立即生成新窗口、作废旧二维码）与 `ttl_seconds`（10–3600）。
- `agentbell_status`：返回 linkd、LAN、已配对/在线设备与共享会话日志状态。

## 步骤

1. 用户明确要求绑定手机、扫码、配对或重新生成二维码时，调用 `agentbell_pair`。用户说“换一个/重新生成”时传 `refresh: true`；不清楚时默认不带参数，让工具复用仍然有效的二维码。
2. **Qoder 不会直接展示 MCP 工具结果里的图片。** 从 `agentbell_pair` 返回的文本中取出这一行：`![AgentBell 手机配对二维码](<本地 PNG 路径>)`，在最终回复里**原样、单独一行**输出它（不要放进代码块、不要改写路径、不要只写“扫上方二维码”）。Qoder 会把这一行渲染成可扫描的图片。不要重绘或猜写二维码内容。
3. 把主机名、有效期和“一次性使用、不要转发”的提醒转达给用户。
4. 只询问连接状态或是否已绑定时调用 `agentbell_status`，不重新生成二维码。
5. 不索要配对密钥、证书指纹或登录凭据，不把二维码文本当作普通文本输出给用户。

## 说明

配对由本机 AgentBell linkd 完成。绑定成功后，Qoder 与 DSH 的会话会共用同一个手机端和同一份已配对设备列表。Qoder 侧通过生命周期 hooks 自动上报会话状态，不需要用户在对话里额外操作。
