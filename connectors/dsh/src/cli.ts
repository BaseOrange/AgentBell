#!/usr/bin/env node
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-terminal';
import type { PairingWindow } from '@agentbell/linkd';
import { ipcCall } from './ipc.ts';
import {
  configPath,
  dbPath,
  ensureDataDir,
  loadConfig,
  resolveDataDir,
  runtimePath,
  socketPath,
} from './config.ts';
import { LinkdDaemon, tryDaemonStatus, type DevicesResult, type LinkdStatus } from './daemon.ts';
import { ensureDaemon, stopDaemon } from './host.ts';

const HELP = `AgentBell DSH connector (agentbell-dsh)

Usage:
  agentbell-dsh pair [--ttl 300] [--json]   显示手机配对二维码（必要时自动启动 linkd）
  agentbell-dsh status [--json]            查看 linkd 与本机状态
  agentbell-dsh devices [--json]           列出已配对设备
  agentbell-dsh unpair <device_id>|--all   撤销一台或全部设备
  agentbell-dsh policy [flags]             修改本机通知策略（--summary/--no-summary, --aborted/--no-aborted）
  agentbell-dsh serve [--port 47820]       前台运行 linkd（系统启动脚本/测试使用）
  agentbell-dsh stop                       停止当前数据目录的 linkd
  agentbell-dsh doctor [--json]            本地环境与数据目录检查
  agentbell-dsh --version | --help

Environment: AGENTBELL_HOME overrides the data directory (~/.agentbell).`;

function print(value: unknown): void {
  process.stdout.write(typeof value === 'string' ? `${value}\n` : `${JSON.stringify(value, null, 2)}\n`);
}

async function startForCommand(dataDir: string): Promise<LinkdStatus> {
  try {
    return await ensureDaemon({ dataDir });
  } catch (error) {
    throw new Error(`linkd 启动失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function cmdPair(dataDir: string, options: Map<string, string | true>): Promise<number> {
  const status = await startForCommand(dataDir);
  if (!status.lan) {
    throw new Error('LAN 未启用；在 config.json 中开启 lanEnabled 并重启 linkd 后重试');
  }
  let ttl: number | undefined;
  if (options.has('--ttl')) {
    const parsed = Number(options.get('--ttl'));
    if (!Number.isFinite(parsed) || parsed < 10) throw new Error('--ttl 需要 10 以上的秒数');
    ttl = Math.min(3600, Math.floor(parsed));
  }
  const pairing = await ipcCall<PairingWindow | null>(socketPath(dataDir), {
    op: 'pair.create',
    ...(ttl !== undefined ? { ttl_seconds: ttl } : {}),
  });
  if (!pairing) throw new Error('当前无法打开配对窗口（LAN 监听未就绪）');
  if (options.has('--json')) {
    print(pairing);
    return 0;
  }
  print('用 AgentBell 手机端扫描二维码（仅本窗口内有效）：');
  qrcode.generate(pairing.qr_payload, { small: true }, (qr: string) => {
    process.stdout.write(`${qr}\n`);
  });
  print(`主机: ${pairing.host_name} (${pairing.host_id})`);
  print(`地址: wss://${pairing.lan_host}:${pairing.lan_port}/agentbell/v1`);
  print(`证书指纹: ${pairing.fingerprint}`);
  print(`有效期至: ${new Date(pairing.expires_at).toLocaleString()}`);
  print('窗口一次性使用；请在手机上核对主机名后确认。');
  return 0;
}

async function cmdStatus(dataDir: string, options: Map<string, string | true>): Promise<number> {
  const status = await tryDaemonStatus(socketPath(dataDir));
  if (!status) {
    if (options.has('--json')) {
      print(null);
      return 1;
    }
    print('linkd 未运行。使用 `agentbell-dsh pair` 自动启动。');
    return 0;
  }
  if (options.has('--json')) {
    print(status);
    return 0;
  }
  print(`主机: ${status.host.host_id} (${status.host.name})`);
  print(`状态: 运行中，pid ${status.pid}`);
  print(`数据目录: ${status.data_dir}`);
  print(`事件日志: 游标 ${status.head_seq}，epoch ${status.epoch}`);
  print(`LAN: ${status.lan.enabled ? `${status.lan.wss_url} (${status.lan.host}:${status.lan.port})` : '未启用'}`);
  print(`配对窗口: ${status.pending_pairing ? `进行中，至 ${status.pending_pairing.expires_at}` : '未打开'}`);
  print(
    `设备: ${status.devices.paired} 已配对 / ${status.devices.online.length} 在线`,
  );
  print(
    `策略: summary=${status.policy.share_summary ? 'on' : 'off'} aborted=${status.policy.notify_on_aborted ? 'on' : 'off'}`,
  );
  return 0;
}

async function cmdDevices(dataDir: string, options: Map<string, string | true>): Promise<number> {
  await startForCommand(dataDir);
  const result = await ipcCall<DevicesResult>(socketPath(dataDir), { op: 'devices' });
  if (options.has('--json')) {
    print(result);
    return 0;
  }
  if (result.devices.length === 0) {
    print('还没有已配对设备。运行 `agentbell-dsh pair` 显示配对二维码。');
    return 0;
  }
  for (const device of result.devices) {
    print(
      `${device.device_id}  ${device.name}  [${device.platform}${device.revoked_at ? ', 已撤销' : ''}]` +
        `  最近确认 ${device.last_seen_at ?? '从未'}`,
    );
  }
  return 0;
}

async function cmdUnpair(
  dataDir: string,
  options: Map<string, string | true>,
  positionals: string[],
): Promise<number> {
  await startForCommand(dataDir);
  const all = options.has('--all');
  const deviceId = positionals[0];
  if (!all && !deviceId) throw new Error('用法: agentbell-dsh unpair <device_id> | --all');
  const result = await ipcCall<{ removed: string[] }>(socketPath(dataDir), {
    op: 'unpair',
    ...(all ? { all: true } : { device_id: deviceId }),
  });
  if (options.has('--json')) print(result);
  else if (result.removed.length === 0) print('没有匹配的已配对设备。');
  else print(`已撤销 ${result.removed.length} 台设备: ${result.removed.join(', ')}`);
  return 0;
}

async function cmdPolicy(dataDir: string, options: Map<string, string | true>): Promise<number> {
  await startForCommand(dataDir);
  const patch: Record<string, boolean> = {};
  const map: Array<[string, string]> = [
    ['--summary', 'shareSummary'],
    ['--no-summary', 'shareSummary'],
    ['--aborted', 'notifyOnAborted'],
    ['--no-aborted', 'notifyOnAborted'],
  ];
  for (const [flag, key] of map) {
    if (options.has(flag)) patch[key] = !flag.startsWith('--no-');
  }
  if (Object.keys(patch).length === 0) {
    const status = await ipcCall<LinkdStatus>(socketPath(dataDir), { op: 'status' });
    print({ policy: status.policy, note: '传入 --summary / --aborted 等标志可修改' });
    return 0;
  }
  const result = await ipcCall<{ policy: LinkdStatus['policy']; changed: string[] }>(
    socketPath(dataDir),
    { op: 'policy.update', ...patch },
  );
  print(result);
  return 0;
}

async function cmdServe(dataDir: string, options: Map<string, string | true>): Promise<number> {
  let port: number | undefined;
  if (options.has('--port')) {
    const parsed = Number(options.get('--port'));
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) throw new Error('--port 需要 1-65535 的整数');
    port = parsed;
  }
  const daemon = await LinkdDaemon.start({ dataDir, ...(port !== undefined ? { portOverride: port } : {}) });
  const status = daemon.status();
  print(`AgentBell linkd 已启动: host=${status.host.host_id} data=${dataDir}`);
  if (status.lan.enabled) print(`LAN: ${status.lan.wss_url}  fingerprint=${status.lan.fingerprint}`);
  else print('LAN 未启用（配置 lanEnabled=false，或本机没有可用私网地址）');
  const shutdown = async (): Promise<void> => {
    await daemon.stop();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
  return 0;
}

async function cmdDoctor(dataDir: string, options: Map<string, string | true>): Promise<number> {
  ensureDataDir(dataDir);
  const { config } = loadConfig(dataDir);
  const status = await tryDaemonStatus(socketPath(dataDir));
  let writable = false;
  const probe = join(dataDir, '.doctor-probe');
  try {
    writeFileSync(probe, 'ok', { mode: 0o600 });
    readFileSync(probe);
    unlinkSync(probe);
    writable = true;
  } catch {
    writable = false;
  }
  const report = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    data_dir: dataDir,
    config_path: configPath(dataDir),
    config_ok: true,
    data_dir_writable: writable,
    db_exists: existsSync(dbPath(dataDir)),
    runtime_exists: existsSync(runtimePath(dataDir)),
    daemon_running: Boolean(status),
    lan_enabled: config.lanEnabled,
    listen_port: status?.lan.port ?? config.listenPort,
    ble_enabled: config.bleEnabled,
    certificate_tool: 'node:crypto (no external openssl required)',
    sharing_policy: status?.policy ?? {
      share_summary: config.shareSummary,
      notify_on_aborted: config.notifyOnAborted,
    },
    include_derived_sessions: config.includeDerivedSessions,
    cli_entry: fileURLToPath(import.meta.url),
  };
  if (options.has('--json')) {
    print(report);
    return writable ? 0 : 1;
  }
  for (const [key, value] of Object.entries(report)) print(`${key}: ${String(value)}`);
  print(status ? 'daemon: 运行中' : 'daemon: 未运行（pair/devices 会自动启动）');
  return writable ? 0 : 1;
}

async function cmdVersion(): Promise<number> {
  try {
    const pkgPath = fileURLToPath(new URL('../package.json', import.meta.url));
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
    print(`agentbell-dsh ${pkg.version ?? '0.0.0'}`);
  } catch {
    print('agentbell-dsh (version unknown)');
  }
  return 0;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const command = argv[0] ?? 'help';
  const options = new Map<string, string | true>();
  const positionals: string[] = [];
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      options.set(arg, next);
      index += 1;
    } else {
      options.set(arg, true);
    }
  }
  const dataDir = resolveDataDir();
  switch (command) {
    case 'help':
    case '--help':
    case '-h':
      print(HELP);
      return 0;
    case 'version':
    case '--version':
    case '-v':
      return cmdVersion();
    case 'pair':
      return cmdPair(dataDir, options);
    case 'status':
      return cmdStatus(dataDir, options);
    case 'devices':
      return cmdDevices(dataDir, options);
    case 'unpair':
      return cmdUnpair(dataDir, options, positionals);
    case 'policy':
      return cmdPolicy(dataDir, options);
    case 'serve':
      return cmdServe(dataDir, options);
    case 'stop': {
      const stopped = await stopDaemon(dataDir);
      print(stopped ? 'linkd 已停止。' : '当前没有运行中的 linkd。');
      return 0;
    }
    case 'doctor':
      return cmdDoctor(dataDir, options);
    default:
      print(`未知命令: ${command}\n\n${HELP}`);
      return 2;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  (fileURLToPath(import.meta.url) === process.argv[1] ||
    process.argv[1].endsWith('agentbell-dsh.mjs') ||
    process.argv[1].endsWith('agentbell-dsh'));

if (invokedDirectly) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
