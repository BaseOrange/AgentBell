# AgentBell 会话通知

这个插件把当前 DSH 会话的元信息与轮次事件投影成手机可以理解的状态，并交给本机的 `linkd` 进程保存和提供局域网 WSS 服务。

## 使用

1. 在手机 AgentBell 里选择 **连接电脑**。
2. 在电脑上打开终端，生成本机配对信息：

   ```bash
   node /Users/baseorange/demo/web/AgentBell/connectors/dsh/bin/agentbell-dsh.mjs pair --json
   ```

   在项目目录里也可以运行 `pnpm --filter @agentbell/dsh-connector exec agentbell-dsh pair --json`。把输出 JSON 粘贴到手机，或直接扫描终端打印的二维码。
3. 配对后，手机通过同一 Wi-Fi 下的 `wss://` 连接 `linkd`，显示会话并在本轮结束时本地生成通知。

## 行为

- 只把持久化的 `turn/end` 当作一次轮次结束；空闲、断线、超时都不生成结束记录。
- 默认不发送会话摘要。只有本机策略显式开启 `shareSummary` 时才分享经过裁剪的最终纯文本摘要。
- 通知文案与权限都在手机本地生成；电脑端的 `linkd` 不保存设备私钥。
- 子代理与派生会话默认不进入投影。
- 会话与事件保存在本机 AgentBell 数据目录，手机重连后按游标补发。

## 当前范围

- 支持 DSH `0.3.0-rc.2`。
- 首版只实现局域网 WSS 直连（LAN）；BLE 传输、其他 Agent 适配器与后台常驻优化在后续里程碑。
- 没有云端账号、中继或远程推送。
