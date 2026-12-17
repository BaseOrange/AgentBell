#!/usr/bin/env node
import { existsSync } from 'node:fs';
import qrcode from 'qrcode-terminal';
import type { PairingWindow } from '@agentbell/linkd';
import { LinkdDaemon } from '../../dsh/src/daemon.ts';
import { ipcCall } from '../../dsh/src/ipc.ts';
import { resolveDataDir, socketPath } from '../../dsh/src/config.ts';
import { runHookFromStdin } from './hook.ts';
import { runMcpServer } from './mcp.ts';
import {
  createPairingWindow,
  currentHostStatus,
  qoderCliEntry,
  statusSummary,
} from './pairing.ts';

const VERSION = '0.1.0';

const HELP = `AgentBell Qoder connector (agentbell-qoder)

Usage:
  agentbell-qoder hook <EventName>          处理 Qoder hook（从 stdin 读取 JSON；不写 stdout）
  agentbell-qoder mcp                      启动 MCP stdio 服务器（配对二维码 / 状态工具）
  agentbell-qoder pair [--ttl 300] [--json] 显示手机配对二维码（必要时自动启动 linkd）
  agentbell-qoder status [--json]          查看 linkd 与配对状态
  agentbell-qoder serve [--port 47820]     前台运行共享 linkd
  agentbell-qoder --version | --help

Environment:
  AGENTBELL_HOME                 AgentBell 数据目录（默认 ~/.agentbell）
  AGENTBELL_QODER_CLI_ENTRY     自定义共享 linkd 的启动入口（测试用）`;

interface ParsedOptions {
  flags: Map<string, string | true>;
}

function parseCommandLine(argv: string[]): { positionals: string[]; options: ParsedOptions } {
  const positionals: string[] = [];
  const flags = new Map<string, string | true>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq >= 0) {
        flags.set(arg.slice(0, eq), arg.slice(eq + 1));
      } else {
        const value = argv[index + 1];
        if (value !== undefined && !value.startsWith('--')) {
          flags.set(arg, value);
          index += 1;
        } else {
          flags.set(arg, true);
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, options: { flags } };
}

function print(value: unknown): void {
  process.stdout.write(typeof value === 'string' ? `${value}\n` : `${JSON.stringify(value, null, 2)}\n`);
}

function parseTtl(options: ParsedOptions): number | undefined {
  const raw = options.flags.get('--ttl');
  if (raw === undefined) return undefined;
  if (raw === true) throw new Error('--ttl 需要一个秒数');
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 10) throw new Error('--ttl 需要 10–3600 的秒数');
  return Math.min(3600, Math.floor(parsed));
}

async function cmdPair(dataDir: string, options: ParsedOptions): Promise<number> {
  const ttlSeconds = parseTtl(options);
  const pairing = await createPairingWindow({
    dataDir,
    ...(ttlSeconds !== undefined ? { ttlSeconds } : {}),
  });
  if (options.flags.has('--json')) {
    print(pairing);
    return 0;
  }
  print('用 AgentBell 手机端扫描二维码（仅本窗口内有效）：');
  await new Promise<void>((resolveQr) => {
    qrcode.generate(pairing.qr_payload, { small: true }, (qr: string) => {
      process.stdout.write(`${qr}\n`);
      resolveQr();
    });
  });
  print(`主机: ${pairing.host_name} (${pairing.host_id})`);
  print(`地址: wss://${pairing.lan_host}:${pairing.lan_port}/agentbell/v1`);
  print(`有效期至: ${new Date(pairing.expires_at).toLocaleString('zh-CN', { hour12: false })}`);
  print('窗口一次性使用；请在手机上核对主机名后确认。DSH 与 Qoder 会共用这个手机绑定。');
  return 0;
}

async function cmdStatus(dataDir: string, options: ParsedOptions): Promise<number> {
  const status = await currentHostStatus(dataDir);
  if (options.flags.has('--json')) {
    print(status);
    return status ? 0 : 1;
  }
  if (!status) {
    print('AgentBell linkd 未运行。在 Qoder 中打开 /agentbell-pair，或运行 `agentbell-qoder pair` 会自动启动。');
    return 0;
  }
  print(statusSummary(status));
  return 0;
}

async function cmdServe(dataDir: string, options: ParsedOptions): Promise<number> {
  let port: number | undefined;
  const rawPort = options.flags.get('--port');
  if (rawPort !== undefined) {
    if (rawPort === true) throw new Error('--port 需要端口号');
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) throw new Error('--port 需要 1–65535 的整数');
    port = parsed;
  }
  const daemon = await LinkdDaemon.start({ dataDir, ...(port !== undefined ? { portOverride: port } : {}) });
  const status = daemon.status();
  print(`AgentBell linkd 已启动: host=${status.host.host_id} data=${dataDir}`);
  if (status.lan.enabled) print(`LAN: ${status.lan.wss_url}`);
  else print('LAN 未启用（检查 ~/.agentbell/config.json）');
  const shutdown = async (): Promise<void> => {
    await daemon.stop();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
  await new Promise<never>(() => {
    // Keep the detached serve process alive until SIGINT/SIGTERM.
  });
  return 0;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const command = argv[0];
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    print(HELP);
    return 0;
  }
  if (command === '--version' || command === '-v') {
    print(`agentbell-qoder ${VERSION}`);
    return 0;
  }
  const { positionals, options } = parseCommandLine(argv.slice(1));
  const dataDir = resolveDataDir();

  switch (command) {
    case 'hook': {
      // Hooks must never leak text on stdout: Qoder parses stdout as JSON control output.
      await runHookFromStdin(positionals[0] ?? process.env.QODER_HOOK_EVENT);
      return 0;
    }
    case 'mcp': {
      await runMcpServer();
      return 0;
    }
    case 'pair':
      return cmdPair(dataDir, options);
    case 'status':
      return cmdStatus(dataDir, options);
    case 'serve':
      return cmdServe(dataDir, options);
    case 'doctor': {
      const entry = qoderCliEntry();
      print({
        version: VERSION,
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        data_dir: dataDir,
        cli_entry: entry,
        cli_entry_exists: existsSync(entry),
        linkd_running: Boolean(await currentHostStatus(dataDir)),
      });
      return 0;
    }
    default:
      throw new Error(`未知命令: ${command}\n\n${HELP}`);
  }
}

main()
  .then((code) => {
    if (code !== 0) process.exitCode = code;
  })
  .catch((error: unknown) => {
    process.stderr.write(`agentbell-qoder: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
