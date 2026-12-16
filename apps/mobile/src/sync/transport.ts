import type { LanEndpoint } from './invite.ts';

export interface TransportClose {
  reason: string;
  code?: number | null;
}

export interface Transport {
  start(): void;
  send(text: string): void;
  close(): void;
  onOpen(handler: () => void): void;
  onMessage(handler: (text: string) => void): void;
  onClose(handler: (close: TransportClose) => void): void;
}

interface LanEventPayload {
  connectionId: string;
  kind: 'open' | 'message' | 'closed';
  text?: string;
  reason?: string;
  code?: number | null;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function newConnectionId(): string {
  try {
    return `lan_${crypto.randomUUID()}`;
  } catch {
    return `lan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * WebSocket over a certificate-pinned TLS connection implemented in Rust.
 * The certificate fingerprint was checked during pairing and is pinned again
 * on every connection; WebView TLS is not part of this trust path.
 */
export class TauriLanTransport implements Transport {
  private readonly endpoint: LanEndpoint;
  private readonly connectionId = newConnectionId();
  private openHandler: (() => void) | null = null;
  private messageHandler: ((text: string) => void) | null = null;
  private closeHandler: ((close: TransportClose) => void) | null = null;
  private unlisten: (() => void) | null = null;
  private started = false;
  private closed = false;

  constructor(endpoint: LanEndpoint) {
    this.endpoint = endpoint;
  }

  onOpen(handler: () => void): void {
    this.openHandler = handler;
  }

  onMessage(handler: (text: string) => void): void {
    this.messageHandler = handler;
  }

  onClose(handler: (close: TransportClose) => void): void {
    this.closeHandler = handler;
  }

  start(): void {
    if (this.started || this.closed) return;
    this.started = true;
    void this.boot().catch((error: unknown) => {
      if (this.closed) return;
      this.closed = true;
      this.closeHandler?.({ reason: error instanceof Error ? error.message : String(error) });
    });
  }

  private async boot(): Promise<void> {
    const [{ listen }, { invoke }] = await Promise.all([
      import('@tauri-apps/api/event'),
      import('@tauri-apps/api/core'),
    ]);
    if (this.closed) return;
    const unlisten = await listen<LanEventPayload>('lan-event', (event) => {
      const payload = event.payload;
      if (!payload || payload.connectionId !== this.connectionId) return;
      if (payload.kind === 'open') {
        this.openHandler?.();
      } else if (payload.kind === 'message') {
        if (typeof payload.text === 'string') this.messageHandler?.(payload.text);
      } else if (payload.kind === 'closed') {
        if (this.closed) return;
        this.closed = true;
        this.unlisten?.();
        this.unlisten = null;
        this.closeHandler?.({ reason: payload.reason ?? 'closed', code: payload.code ?? null });
      }
    });
    this.unlisten = unlisten;
    if (this.closed) {
      unlisten();
      return;
    }
    await invoke('lan_connect', {
      connectionId: this.connectionId,
      url: this.endpoint.url,
      fingerprint: this.endpoint.fingerprint,
    });
  }

  send(text: string): void {
    if (this.closed) return;
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('lan_send', { connectionId: this.connectionId, message: text }))
      .catch((error: unknown) => {
        if (this.closed) return;
        this.closed = true;
        this.unlisten?.();
        this.unlisten = null;
        this.closeHandler?.({ reason: error instanceof Error ? error.message : String(error) });
      });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unlisten?.();
    this.unlisten = null;
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('lan_close', { connectionId: this.connectionId }))
      .catch(() => undefined);
  }
}
