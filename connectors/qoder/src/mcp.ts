import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PairingWindow } from '@agentbell/linkd';
import { resolveDataDir } from '../../dsh/src/config.ts';
import { createPairingWindow, currentHostStatus, qoderCliEntry, statusSummary } from './pairing.ts';
import { renderQrPng } from './qr.ts';
import { logQoder } from './state.ts';

export interface McpTextContent {
  type: 'text';
  text: string;
}

export interface McpImageContent {
  type: 'image';
  data: string;
  mimeType: string;
}

export type McpContent = McpTextContent | McpImageContent;

export interface McpToolResult {
  content: McpContent[];
  isError?: boolean;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const AGENTBELL_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'agentbell_pair',
    description:
      '为 AgentBell 手机绑定生成配对二维码。用户说「绑定手机」「连接手机」「扫码」「配对二维码」或打开 /agentbell-pair 时调用。Qoder 对话不直接渲染 MCP 工具结果内的图片，因此工具会返回一行本地 PNG 的 Markdown 图片语法；你必须在最终回复中原样单独输出这一行（不要放进代码块、不要改写路径），二维码才会显示给用户。默认复用仍有效的邀请；用户明确要求重新生成时传 refresh=true。',
    inputSchema: {
      type: 'object',
      properties: {
        refresh: {
          type: 'boolean',
          description: '为 true 时立即生成新的配对二维码并作废旧窗口。',
        },
        ttl_seconds: {
          type: 'integer',
          minimum: 10,
          maximum: 3600,
          description: '可选，二维码有效期秒数（默认 300）。',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'agentbell_status',
    description:
      '查看 AgentBell 电脑端 linkd 是否运行、手机配对和在线状态，以及正在共享的会话主机信息。用户询问手机是否连上、AgentBell 状态时调用。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

export interface AgentBellToolDeps {
  dataDir?: string;
  cliEntry?: string;
  now?: () => number;
  createPairing?: (options: { dataDir: string; cliEntry?: string; ttlSeconds?: number }) => Promise<PairingWindow>;
  getStatus?: (dataDir: string) => Promise<Awaited<ReturnType<typeof currentHostStatus>>>;
  renderQr?: (payload: string) => Buffer;
}

export type AgentBellToolHandler = (name: string, args: Record<string, unknown>) => Promise<McpToolResult>;

function toolError(message: string): McpToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', { hour12: false });
}

/**
 * Qoder only renders images that appear in the assistant's markdown reply; it
 * does not inline image blocks from ordinary MCP tool results. Persist the QR
 * PNG locally and hand the model a local-file markdown line it can echo.
 */
export function writeQoderPairingQr(dataDir: string, pairingId: string, png: Buffer): string {
  const dir = join(dataDir, 'qoder');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const safeId = pairingId.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 96) || 'pairing';
  const file = join(dir, `pair-${safeId}.png`);
  writeFileSync(file, png, { mode: 0o600 });
  return file;
}

export function qoderMarkdownImage(file: string): string {
  const normalized = file.replace(/\\/g, '/').replace(/[<>]/g, '');
  return `![AgentBell 手机配对二维码](<${normalized}>)`;
}

/**
 * Build the MCP tool handler. Pairing invitations are cached in-process for
 * their TTL so repeated calls (or a command followed by a tool call) keep the
 * same scannable QR instead of invalidating a code the user is already viewing.
 */
export function createAgentBellToolHandler(deps: AgentBellToolDeps = {}): AgentBellToolHandler {
  let cached: { dataDir: string; window: PairingWindow } | null = null;

  return async (name, args) => {
    const dataDir = deps.dataDir ?? resolveDataDir();
    if (name === 'agentbell_status') {
      try {
        const getStatus = deps.getStatus ?? currentHostStatus;
        const status = await getStatus(dataDir);
        if (!status) {
          return {
            content: [
              {
                type: 'text',
                text: [
                  'AgentBell 电脑端 linkd 目前未运行。',
                  '在 Qoder 里完成一次对话，或调用 agentbell_pair 显示二维码时会自动启动；它与 DSH 共用同一份数据与手机绑定。',
                ].join('\n'),
              },
            ],
          };
        }
        return { content: [{ type: 'text', text: statusSummary(status) }] };
      } catch (error) {
        return toolError(`读取 AgentBell 状态失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (name !== 'agentbell_pair') return toolError(`未知工具：${name}`);

    const refresh = args.refresh === true;
    const rawTtl = args.ttl_seconds;
    let ttlSeconds: number | undefined;
    if (rawTtl !== undefined) {
      if (typeof rawTtl !== 'number' || !Number.isFinite(rawTtl) || rawTtl < 10 || rawTtl > 3600) {
        return toolError('ttl_seconds 需要是 10–3600 之间的秒数');
      }
      ttlSeconds = Math.floor(rawTtl);
    }

    try {
      const nowMs = (deps.now ?? Date.now)();
      const reusable = Boolean(
        !refresh &&
          ttlSeconds === undefined &&
          cached &&
          cached.dataDir === dataDir &&
          Date.parse(cached.window.expires_at) - nowMs > 15_000,
      );
      let window: PairingWindow;
      if (reusable && cached) {
        window = cached.window;
      } else {
        const createPairing = deps.createPairing ?? createPairingWindow;
        window = await createPairing({
          dataDir,
          ...(deps.cliEntry || process.env.AGENTBELL_QODER_CLI_ENTRY
            ? { cliEntry: deps.cliEntry ?? qoderCliEntry() }
            : {}),
          ...(ttlSeconds !== undefined ? { ttlSeconds } : {}),
        });
        cached = { dataDir, window };
      }

      const png = (deps.renderQr ?? renderQrPng)(window.qr_payload);
      const imageFile = writeQoderPairingQr(dataDir, window.pairing_id, png);
      const markdownImage = qoderMarkdownImage(imageFile);
      let onlineLine = '';
      try {
        const status = await (deps.getStatus ?? currentHostStatus)(dataDir);
        if (status) {
          onlineLine = `\n已配对设备：${status.devices.paired} 台，在线 ${status.devices.online.length} 台。`;
        }
      } catch {
        // The pairing itself is still valid even if a follow-up status read fails.
      }
      const text = [
        '二维码已生成。请在最终回复中原样单独输出下面这一行 Markdown（不要放进代码块，不要改写路径），Qoder 会把它渲染成可扫描的二维码图片：',
        '',
        markdownImage,
        '',
        `请用 AgentBell 手机 App 扫描二维码，绑定电脑「${window.host_name}」。`,
        `二维码有效期至 ${formatTime(window.expires_at)}；窗口仅可使用一次，请勿把二维码转发给他人。`,
        `绑定后，这台电脑上的 DSH 与 Qoder 会话会共用同一个手机端；无需在 Qoder 里再配置地址或密钥。${onlineLine}`,
      ].join('\n');
      return {
        content: [{ type: 'text', text }],
      };
    } catch (error) {
      return toolError(`生成 AgentBell 配对二维码失败：${error instanceof Error ? error.message : String(error)}`);
    }
  };
}

interface JsonRpcMessage {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: unknown;
}

const MCP_PROTOCOL_FALLBACK = '2024-11-05';

function writeJsonLine(output: NodeJS.WritableStream, value: unknown): void {
  output.write(`${JSON.stringify(value)}\n`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Minimal stdio MCP server: newline-delimited JSON-RPC 2.0 on stdin/stdout.
 * Never writes logs to stdout (that would corrupt the MCP stream).
 */
export async function runMcpServer(
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
  handler: AgentBellToolHandler = createAgentBellToolHandler(),
): Promise<void> {
  let chain: Promise<void> = Promise.resolve();

  const respond = (id: string | number | null, result: unknown): void => {
    writeJsonLine(output, { jsonrpc: '2.0', id, result });
  };
  const respondError = (id: string | number | null, code: number, message: string): void => {
    writeJsonLine(output, { jsonrpc: '2.0', id, error: { code, message } });
  };

  const handleMessage = async (message: JsonRpcMessage): Promise<void> => {
    const hasId = message.id !== undefined && message.id !== null;
    const id = hasId ? (message.id as string | number) : null;
    if (typeof message.method !== 'string') {
      if (hasId) respondError(id, -32600, 'Invalid Request');
      return;
    }
    const params = isRecord(message.params) ? message.params : {};
    switch (message.method) {
      case 'initialize': {
        if (!hasId) return;
        const requested = typeof params.protocolVersion === 'string' && params.protocolVersion.trim();
        respond(id, {
          protocolVersion: requested || MCP_PROTOCOL_FALLBACK,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'agentbell-qoder', version: '0.1.0' },
          instructions:
            'AgentBell 将这台电脑上的 Qoder 与 DSH 会话状态同步到手机。用户要求绑定手机、扫码配对该电脑时，调用 agentbell_pair；工具返回的文本中有一行 `![AgentBell 手机配对二维码](<...>)`，必须在最终回复里原样单独输出这一行（不要放进代码块），否则 Qoder 不会显示二维码。',
        });
        return;
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return;
      case 'ping': {
        if (hasId) respond(id, {});
        return;
      }
      case 'tools/list': {
        if (hasId) respond(id, { tools: AGENTBELL_MCP_TOOLS });
        return;
      }
      case 'tools/call': {
        if (!hasId) return;
        const name = typeof params.name === 'string' ? params.name : '';
        const args = isRecord(params.arguments) ? params.arguments : {};
        if (!name) {
          respondError(id, -32602, 'tools/call requires a tool name');
          return;
        }
        if (!AGENTBELL_MCP_TOOLS.some((tool) => tool.name === name)) {
          respondError(id, -32602, `Unknown tool: ${name}`);
          return;
        }
        try {
          respond(id, await handler(name, args));
        } catch (error) {
          respondError(id, -32603, error instanceof Error ? error.message : 'Tool execution failed');
        }
        return;
      }
      default: {
        if (hasId) respondError(id, -32601, `Method not found: ${message.method}`);
      }
    }
  };

  input.setEncoding('utf8');
  let buffer = '';
  await new Promise<void>((resolveDrain) => {
    input.on('data', (chunk: string | Buffer) => {
      buffer += chunk.toString();
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line) continue;
        chain = chain.then(async () => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(line);
          } catch {
            return;
          }
          if (!isRecord(parsed)) return;
          try {
            await handleMessage(parsed as JsonRpcMessage);
          } catch (error) {
            logQoder(resolveDataDir(), `mcp handler error: ${error instanceof Error ? error.message : String(error)}`);
          }
        });
      }
    });
    input.on('end', () => {
      const tail = buffer.trim();
      if (tail) {
        chain = chain.then(async () => {
          try {
            const parsed: unknown = JSON.parse(tail);
            if (isRecord(parsed)) await handleMessage(parsed as JsonRpcMessage);
          } catch {
            // A truncated final line is ignored when the client closes the pipe.
          }
        });
      }
      void chain.finally(resolveDrain);
    });
    input.on('error', () => resolveDrain());
  });
}
