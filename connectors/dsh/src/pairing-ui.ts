import type { IncomingMessage, ServerResponse } from 'node:http';
import qrcode from 'qrcode-generator';
import { ipcCall } from './ipc.ts';
import { socketPath } from './config.ts';
import { daemonStatus, ensureDaemon } from './host.ts';
import type { DshPluginContext, DshWebServerLike } from './plugin.ts';

export interface PairingWindow {
  pairing_id: string;
  secret: string;
  host_name: string;
  host_id: string;
  lan_host: string;
  lan_port: number;
  fingerprint: string;
  expires_at: string;
  qr_payload: string;
}

interface DeviceRow {
  device_id: string;
  name: string;
  platform: string;
  app_version: string;
  created_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
}

interface LinkdStatusShape {
  pending_pairing: { pairing_id: string; expires_at: string } | null;
  devices: { paired: number; online: string[] };
  host: { host_id: string; name: string };
}

const MAX_BODY_BYTES = 4096;
const INVITE_SAFETY_MARGIN_MS = 2500;

function sendJson(response: ServerResponse, statusCode: number, value: unknown): void {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function qrImage(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(6, 16);
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const contentType = String(request.headers['content-type'] ?? '');
  if (!contentType.toLowerCase().startsWith('application/json')) return null;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) throw new Error('body-too-large');
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

/**
 * Registers the small same-origin API behind the in-DSH "手机连接" dialog.
 * It never touches DSH session content: only linkd host identity, pairing
 * windows and the device list. The pairing secret only travels inside this
 * local Web UI response and the QR payload.
 */
export function registerPairingUi(
  ctx: DshPluginContext,
  options: { dataDir: string; autoStart: boolean; log: (message: string) => void },
): () => void {
  const web =
    ctx.webServer ??
    (typeof ctx.get === 'function' ? ctx.get<DshWebServerLike>('webServer') : undefined);
  if (!web || typeof web.register !== 'function') {
    options.log('web UI carrier unavailable; pairing dialog routes are skipped');
    return () => {};
  }

  const { dataDir, autoStart } = options;
  let cachedInvite: PairingWindow | null = null;

  const readyStatus = async (): Promise<LinkdStatusShape | null> => {
    try {
      const status = autoStart
        ? await ensureDaemon({ dataDir })
        : await daemonStatus(dataDir);
      return (status ?? null) as LinkdStatusShape | null;
    } catch (error) {
      options.log(`pairing UI: linkd unavailable (${error instanceof Error ? error.message : String(error)})`);
      return null;
    }
  };

  const createInvite = async (): Promise<PairingWindow> => {
    const window = await ipcCall(socketPath(dataDir), { op: 'pair.create' }, 8000);
    cachedInvite = window as PairingWindow;
    return cachedInvite;
  };

  const ensureInvite = async (status: LinkdStatusShape, force: boolean): Promise<PairingWindow> => {
    if (!force && cachedInvite) {
      const wideEnough = Date.parse(cachedInvite.expires_at) > Date.now() + INVITE_SAFETY_MARGIN_MS;
      const stillPending = status.pending_pairing?.pairing_id === cachedInvite.pairing_id;
      if (wideEnough && stillPending) return cachedInvite;
    }
    return createInvite();
  };

  const overview = async (forceInvite: boolean): Promise<Record<string, unknown>> => {
    const status = await readyStatus();
    if (!status) {
      cachedInvite = null;
      return { ok: false, code: 'daemon_unavailable', message: '电脑端连接服务还没有就绪' };
    }
    let invite: PairingWindow | null = null;
    let inviteError: string | null = null;
    try {
      invite = await ensureInvite(status, forceInvite);
    } catch (error) {
      cachedInvite = null;
      inviteError = error instanceof Error ? error.message : String(error);
    }
    let devices: Array<Record<string, unknown>> = [];
    try {
      const result = (await ipcCall(socketPath(dataDir), { op: 'devices' }, 5000)) as { devices?: DeviceRow[] };
      const online = new Set(status.devices.online);
      devices = (result.devices ?? [])
        .filter((device) => device.revoked_at === null)
        .map((device) => ({
          device_id: device.device_id,
          name: device.name,
          platform: device.platform,
          app_version: device.app_version,
          created_at: device.created_at,
          last_seen_at: device.last_seen_at,
          online: online.has(device.device_id),
        }));
    } catch (error) {
      options.log(`pairing UI: devices failed (${error instanceof Error ? error.message : String(error)})`);
    }
    return {
      ok: true,
      host: {
        name: invite?.host_name ?? status.host.name,
        host_id: status.host.host_id,
      },
      invite: invite
        ? {
            pairing_id: invite.pairing_id,
            expires_at: invite.expires_at,
            host_name: invite.host_name,
            lan_host: invite.lan_host,
            lan_port: invite.lan_port,
            fingerprint: invite.fingerprint,
            qr_payload: invite.qr_payload,
            qr_image: qrImage(invite.qr_payload),
          }
        : null,
      invite_error: inviteError,
      devices,
    };
  };

  const routes: Array<{ path: string; handler: (request: IncomingMessage, response: ServerResponse) => Promise<void> }> = [
    {
      path: '/agentbell/api/overview',
      handler: async (request, response) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.writeHead(405, { allow: 'GET, HEAD' });
          response.end();
          return;
        }
        try {
          sendJson(response, 200, await overview(false));
        } catch (error) {
          options.log(`pairing UI overview failed: ${error instanceof Error ? error.message : String(error)}`);
          sendJson(response, 500, { ok: false, code: 'internal', message: '读取配对信息失败，请稍后重试' });
        }
      },
    },
    {
      path: '/agentbell/api/refresh',
      handler: async (request, response) => {
        if (request.method !== 'POST') {
          response.writeHead(405, { allow: 'POST' });
          response.end();
          return;
        }
        try {
          const body = await readBody(request);
          if (body === null || typeof body !== 'object') {
            sendJson(response, 400, { ok: false, code: 'bad-request' });
            return;
          }
          cachedInvite = null;
          sendJson(response, 200, await overview(true));
        } catch (error) {
          options.log(`pairing UI refresh failed: ${error instanceof Error ? error.message : String(error)}`);
          sendJson(response, 500, { ok: false, code: 'internal', message: '刷新二维码失败，请稍后重试' });
        }
      },
    },
    {
      path: '/agentbell/api/revoke',
      handler: async (request, response) => {
        if (request.method !== 'POST') {
          response.writeHead(405, { allow: 'POST' });
          response.end();
          return;
        }
        try {
          const body = await readBody(request);
          const deviceId =
            body && typeof body === 'object' && typeof (body as { device_id?: unknown }).device_id === 'string'
              ? (body as { device_id: string }).device_id
              : '';
          if (!deviceId) {
            sendJson(response, 400, { ok: false, code: 'bad-request' });
            return;
          }
          const result = (await ipcCall(socketPath(dataDir), { op: 'unpair', device_id: deviceId }, 5000)) as {
            removed?: number;
          };
          cachedInvite = null;
          sendJson(response, 200, { ...(await overview(false)), removed: result.removed ?? 0 });
        } catch (error) {
          options.log(`pairing UI revoke failed: ${error instanceof Error ? error.message : String(error)}`);
          sendJson(response, 500, { ok: false, code: 'internal', message: '解除绑定失败，请稍后重试' });
        }
      },
    },
  ];

  const disposers = routes.map((route) =>
    web.register({
      kind: 'exact',
      path: route.path,
      handler: route.handler,
    }),
  );

  return () => {
    for (const dispose of disposers) {
      try {
        dispose();
      } catch {
        // The carrier may already be gone during shutdown.
      }
    }
  };
}
