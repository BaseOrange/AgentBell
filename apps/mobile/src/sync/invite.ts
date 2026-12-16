import {
  CLAIM_SECRET_RE,
  HOST_ID_RE,
  PAIRING_ID_RE,
  WS_PATH,
  formatFingerprint,
} from '@agentbell/protocol';

export interface PairInvite {
  hostId: string;
  hostName: string;
  pairingId: string;
  secret: string;
  lanHost: string;
  lanPort: number;
  fingerprint: string;
  ble: boolean;
}

export interface LanEndpoint {
  url: string;
  fingerprint: string;
}

const FINGERPRINT_RE = /^[0-9a-f]{64}$/;

export class InviteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InviteError';
  }
}

function parseAuthority(raw: string): { host: string; port: number } {
  const value = raw.trim();
  if (value.length === 0 || value.length > 255 || /[\s/?#@]/.test(value)) {
    throw new InviteError('配对链接里的 LAN 地址不正确');
  }
  let host: string;
  let portText: string;
  if (value.startsWith('[')) {
    const match = /^\[([^\]]+)\]:(\d{1,5})$/.exec(value);
    if (!match) throw new InviteError('配对链接里的 IPv6 地址格式不正确');
    host = match[1];
    portText = match[2];
  } else {
    const index = value.lastIndexOf(':');
    if (index <= 0) throw new InviteError('配对链接里的 LAN 地址缺少端口');
    host = value.slice(0, index);
    portText = value.slice(index + 1);
    if (host.includes(':')) throw new InviteError('IPv6 地址需要用方括号包起来');
  }
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InviteError('配对链接里的 LAN 端口超出范围');
  }
  return { host, port };
}

/** Accepts a raw deep link or the JSON printed by `agentbell-dsh pair --json`. */
export function normalizePairPayload(input: string): string {
  const raw = input.trim();
  if (raw.startsWith('agentbell://')) return raw;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { qr_payload?: unknown };
      if (typeof parsed.qr_payload === 'string') return parsed.qr_payload.trim();
    } catch {
      // Fall through to the format error below.
    }
  }
  return raw;
}

export function parsePairInvite(input: string): PairInvite {
  const raw = normalizePairPayload(input);
  if (raw.length === 0) throw new InviteError('请粘贴电脑端显示的配对链接');
  if (raw.length > 1000) throw new InviteError('配对链接过长，请确认粘贴的是完整二维码内容');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InviteError('配对链接格式不正确');
  }
  if (url.protocol !== 'agentbell:' || url.hostname !== 'pair') {
    throw new InviteError('这不是 AgentBell 配对链接');
  }
  const params = url.searchParams;
  if (params.get('v') !== '1') throw new InviteError('配对链接版本不受支持，请升级 AgentBell');

  const hostId = params.get('host_id') ?? '';
  if (!HOST_ID_RE.test(hostId)) throw new InviteError('配对链接里的 host_id 无效');
  const hostName = (params.get('name') ?? '').trim();
  if (hostName.length === 0 || Array.from(hostName).length > 64) {
    throw new InviteError('配对链接里的电脑名称无效');
  }
  const pairingId = params.get('pairing_id') ?? '';
  if (!PAIRING_ID_RE.test(pairingId)) throw new InviteError('配对链接里的 pairing_id 无效');
  const secret = params.get('secret') ?? '';
  if (!CLAIM_SECRET_RE.test(secret)) throw new InviteError('配对链接里的配对密钥无效');

  const lan = params.get('lan');
  if (!lan) throw new InviteError('配对链接里缺少 LAN 地址');
  const { host, port } = parseAuthority(lan);

  const fingerprint = (params.get('fp') ?? '').toLowerCase();
  if (!FINGERPRINT_RE.test(fingerprint)) throw new InviteError('配对链接里的证书指纹无效');

  const ble = params.get('ble') === '1';
  return { hostId, hostName, pairingId, secret, lanHost: host, lanPort: port, fingerprint, ble };
}

export function inviteEndpoint(invite: Pick<PairInvite, 'lanHost' | 'lanPort' | 'fingerprint'>): LanEndpoint {
  const host = invite.lanHost.includes(':') ? `[${invite.lanHost}]` : invite.lanHost;
  return {
    url: `wss://${host}:${invite.lanPort}${WS_PATH}`,
    fingerprint: invite.fingerprint,
  };
}

export function shortFingerprint(fingerprint: string): string {
  const formatted = formatFingerprint(fingerprint);
  const parts = formatted.split(':');
  if (parts.length < 8) return formatted;
  return `${parts.slice(0, 4).join(':')} … ${parts.slice(-4).join(':')}`;
}
