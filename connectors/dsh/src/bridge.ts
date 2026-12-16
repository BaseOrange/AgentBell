import type { ProjectionOp } from '@agentbell/linkd';
import type { HostPolicy } from '@agentbell/protocol';
import {
  DshSessionReducer,
  type DshReducerOptions,
  type DshSessionEvent,
  type DshSessionHeader,
  type ReducerDiagnostic,
  type ReducerOp,
} from './reducer.ts';

export interface DshBridgeOptions {
  hostId: string;
  shareSummary?: boolean;
  includeDerivedSessions?: boolean;
  policy?: HostPolicy;
  /** Submit one batch of normalized operations to linkd. Should reject on failure. */
  submit: (ops: ProjectionOp[]) => Promise<void>;
  retryBaseMs?: number;
  retryMaxMs?: number;
  onDiagnostic?: (diagnostic: ReducerDiagnostic) => void;
}

/**
 * DSH plugin core (docs/04 §6.3): in-memory reduction followed by an
 * asynchronous, bounded, retrying submit queue. Reducer work is serialized so
 * per-session event order survives the async WebCrypto id derivation; nothing
 * blocks or throws into DSH's event dispatch.
 */
export class DshBridge {
  private readonly reducer: DshSessionReducer;
  private readonly submit: (ops: ProjectionOp[]) => Promise<void>;
  private readonly onDiagnostic: ((diagnostic: ReducerDiagnostic) => void) | undefined;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;
  private readonly pending: ProjectionOp[] = [];
  private readonly maxPending = 20_000;
  private chain: Promise<void> = Promise.resolve();
  private flushing = false;
  private retryTimer: NodeJS.Timeout | null = null;
  private retryAttempt = 0;
  private closed = false;
  private returnedDiagnostics = 0;

  constructor(options: DshBridgeOptions) {
    this.reducer = new DshSessionReducer({
      hostId: options.hostId,
      shareSummary: options.shareSummary ?? false,
      includeDerivedSessions: options.includeDerivedSessions ?? false,
    } satisfies DshReducerOptions);
    this.submit = options.submit;
    this.onDiagnostic = options.onDiagnostic;
    this.retryBaseMs = options.retryBaseMs ?? 250;
    this.retryMaxMs = options.retryMaxMs ?? 10_000;
  }

  onSessionCreated(header: DshSessionHeader): Promise<void> {
    return this.serialize(async () => {
      if (this.closed) return;
      const accepted = await this.reducer.onSessionCreated(header);
      if (accepted) {
        this.enqueueOps(this.reducer.drainOps());
      }
    });
  }

  onEvent(rawSessionId: string, event: DshSessionEvent): Promise<void> {
    return this.serialize(async () => {
      if (this.closed) return;
      await this.reducer.onEvent(rawSessionId, event);
      this.enqueueOps(this.reducer.drainOps());
      this.reportDiagnostics();
    });
  }

  onSessionRemoved(rawSessionId: string, reason = 'removed'): Promise<void> {
    return this.serialize(async () => {
      if (this.closed) return;
      this.reducer.onSessionRemoved(rawSessionId, reason);
      this.enqueueOps(this.reducer.drainOps());
    });
  }

  /** Queue a reducer task; failures are isolated and never reject the chain. */
  private serialize(task: () => Promise<void>): Promise<void> {
    const run = async (): Promise<void> => {
      try {
        await task();
      } catch {
        // A malformed event or observer failure never reaches DSH's emitter.
      }
    };
    this.chain = this.chain.then(run, run);
    return this.chain;
  }

  private enqueueOps(ops: ReducerOp[]): void {
    if (ops.length === 0) return;
    this.pending.push(...ops.map((op) => ({ ...op })));
    if (this.pending.length > this.maxPending) {
      // Bound memory without dropping the newest state transitions.
      this.pending.splice(0, this.pending.length - this.maxPending);
    }
    if (!this.flushing && this.retryTimer === null) void this.flushOnce();
  }

  /** Flush currently pending batches once; resolves true when the queue is empty. */
  async flushOnce(): Promise<boolean> {
    if (this.flushing) return false;
    if (this.closed || this.pending.length === 0) return true;
    this.flushing = true;
    const batch = this.pending.splice(0, this.pending.length);
    try {
      await this.submit(batch);
      this.retryAttempt = 0;
      this.flushing = false;
      if (this.pending.length > 0 && this.retryTimer === null) void this.flushOnce();
      return this.pending.length === 0;
    } catch {
      // Put the batch back at the front so ordering is preserved; linkd dedupes replays.
      this.pending.unshift(...batch);
      if (this.pending.length > this.maxPending) {
        this.pending.splice(0, this.pending.length - this.maxPending);
      }
      this.flushing = false;
      this.scheduleRetry();
      return false;
    }
  }

  private scheduleRetry(): void {
    if (this.retryTimer !== null || this.closed) return;
    const backoff = Math.min(this.retryMaxMs, this.retryBaseMs * 2 ** Math.min(this.retryAttempt, 10));
    this.retryAttempt += 1;
    const jitter = Math.floor(backoff * 0.2 * Math.random());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flushOnce();
    }, backoff + jitter);
    this.retryTimer.unref();
  }

  private reportDiagnostics(): void {
    if (!this.onDiagnostic) return;
    const all = this.reducer.diagnostics;
    for (; this.returnedDiagnostics < all.length; this.returnedDiagnostics += 1) {
      try {
        this.onDiagnostic(all[this.returnedDiagnostics]);
      } catch {
        // Diagnostics listeners are observational only.
      }
    }
  }

  /** Wait for queued reducer tasks to finish, then drain pending submits. */
  async flush(): Promise<void> {
    await this.chain;
    while (this.pending.length > 0 && !this.closed) {
      const ok = await this.flushOnce();
      if (!ok) {
        await new Promise<void>((resolveTimer) => {
          const timer = setTimeout(resolveTimer, Math.min(25, this.retryBaseMs));
          timer.unref();
        });
      }
    }
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  get diagnostics(): ReducerDiagnostic[] {
    return [...this.reducer.diagnostics];
  }

  close(): void {
    this.closed = true;
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.pending.length = 0;
  }
}
