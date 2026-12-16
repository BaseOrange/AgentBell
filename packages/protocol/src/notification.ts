import { LIMITS } from './constants.ts';
import type { HostPolicy, SessionResult } from './types.ts';

export interface NotificationCopy {
  title: string;
  body: string;
  accentToken: '--ab-success' | '--ab-error' | '--ab-attention';
}

const RESULT_COPY: Record<SessionResult, { title: string; sentence: string; accentToken: NotificationCopy['accentToken'] }> = {
  completed: { title: '本轮已完成', sentence: '已完成', accentToken: '--ab-success' },
  failed: { title: '本轮出错', sentence: '执行出错', accentToken: '--ab-error' },
  cancelled: { title: '本轮已取消', sentence: '已取消', accentToken: '--ab-attention' },
  aborted: { title: '本轮已中止', sentence: '已中止', accentToken: '--ab-attention' },
};

/** < 60s: "N 秒"; < 60min: "N 分 M 秒"; else "N 小时 M 分"; 0 → "不到 1 秒". */
export function formatDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) return '';
  const ms = Math.floor(durationMs);
  if (ms === 0) return '不到 1 秒';
  const seconds = Math.floor(ms / 1000);
  if (seconds === 0) return '不到 1 秒';
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分 ${String(seconds % 60).padStart(2, '0')} 秒`;
  const hours = Math.floor(minutes / 60);
  return `${hours} 小时 ${minutes % 60} 分`;
}

/** Truncate a session name to 20 code points and append an ellipsis when longer. */
export function notificationSessionName(title: string): string {
  const points = Array.from(title.trim().replace(/[\u0000-\u001f\u007f]/g, ' '));
  const name = points.length === 0 ? '未命名会话' : points.join('');
  return Array.from(name).length > 20 ? `${Array.from(name).slice(0, 20).join('')}…` : name;
}

/**
 * Fixed local notification copy (docs/05 §6.2). `summary` is never accepted here:
 * summaries stay in the detail screen and never enter notification bodies.
 */
export function buildNotificationCopy(input: {
  sessionTitle: string;
  result: SessionResult;
  durationMs?: number | null;
}): NotificationCopy {
  const copy = RESULT_COPY[input.result];
  const name = notificationSessionName(input.sessionTitle);
  const duration = formatDuration(input.durationMs);
  return {
    title: copy.title,
    body: `「${name}」${copy.sentence}${duration ? ` · 用时 ${duration}` : ''}`,
    accentToken: copy.accentToken,
  };
}

export function parseClockOffset(serverTime: string, phoneReceiveMs: number): number {
  return phoneReceiveMs - Date.parse(serverTime);
}

export interface PongClockResult {
  accepted: boolean;
  jumpDetected: boolean;
  rttMs: number;
}

/**
 * Tracks the phone-to-host clock offset. hello.ok initializes the offset;
 * pong updates it only when the RTT sample is the smallest seen.
 */
export class HostClock {
  private offset = 0;
  private bestRtt = Number.POSITIVE_INFINITY;
  private trusted = false;

  get offsetMs(): number {
    return this.offset;
  }

  get isTrusted(): boolean {
    return this.trusted;
  }

  onHelloOk(serverTime: string, phoneReceiveMs: number): number {
    this.offset = parseClockOffset(serverTime, phoneReceiveMs);
    this.bestRtt = Number.POSITIVE_INFINITY;
    this.trusted = true;
    return this.offset;
  }

  /** rttMs is phone_send → phone_receive for one ping/pong exchange. */
  onPong(hostTime: string, phoneReceiveMs: number, rttMs: number): PongClockResult {
    const candidate = phoneReceiveMs - Date.parse(hostTime) - Math.max(0, rttMs) / 2;
    const jumpDetected = this.trusted && Math.abs(candidate - this.offset) > 10_000;
    if (!Number.isFinite(candidate) || rttMs < 0) {
      return { accepted: false, jumpDetected: false, rttMs };
    }
    // A ping/pong sample must also beat the hello.ok baseline only if it is
    // actually lower than the smallest RTT seen in this connection.
    if (rttMs < this.bestRtt) {
      this.bestRtt = rttMs;
      this.offset = candidate;
      this.trusted = true;
      return { accepted: true, jumpDetected, rttMs };
    }
    return { accepted: false, jumpDetected, rttMs };
  }

  /** age = (phone_now - offset) - occurred_at */
  ageMs(occurredAt: string, phoneNowMs: number): number | null {
    const occurred = Date.parse(occurredAt);
    if (!Number.isFinite(occurred)) return null;
    return phoneNowMs - this.offset - occurred;
  }

  reset(): void {
    this.offset = 0;
    this.bestRtt = Number.POSITIVE_INFINITY;
    this.trusted = false;
  }
}

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export function parseHhMm(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function localMinutes(now: Date, timeZone?: string): number {
  if (!timeZone) return now.getHours() * 60 + now.getMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (hour % 24) * 60 + minute;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

/** Local quiet hours, including ranges crossing midnight (start > end). */
export function inQuietHours(quiet: QuietHours, now: Date, timeZone?: string): boolean {
  if (!quiet.enabled) return false;
  const start = parseHhMm(quiet.start);
  const end = parseHhMm(quiet.end);
  if (start === null || end === null || start === end) return false;
  const minutes = localMinutes(now, timeZone);
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

export interface NotificationEligibilityInput {
  result: SessionResult;
  foreground: boolean;
  notificationsEnabled: boolean;
  permissionGranted: boolean;
  muted: boolean;
  allowCompleted: boolean;
  allowFailed: boolean;
  allowCancelled: boolean;
  allowAborted: boolean;
  hostPolicy: HostPolicy;
  occurredAt: string;
  phoneNowMs: number;
  clock: HostClock;
  quietHours?: QuietHours;
  timeZone?: string;
  timezone?: string;
  alreadyNotified?: boolean;
}

export type IneligibleReason =
  | 'foreground'
  | 'disabled'
  | 'permission_denied'
  | 'muted'
  | 'result_disabled'
  | 'aborted_disabled'
  | 'quiet_hours'
  | 'clock_untrusted'
  | 'stale'
  | 'future_skew'
  | 'duplicate';

export interface NotificationEligibility {
  eligible: boolean;
  reason: 'eligible' | IneligibleReason;
  ageMs: number | null;
}

/**
 * Full local eligibility check (docs/05 §5.7). It never mutates dedupe/read state;
 * callers persist notified ids and inbox rows transactionally.
 */
export function evaluateNotification(input: NotificationEligibilityInput): NotificationEligibility {
  const ageMs = input.clock.ageMs(input.occurredAt, input.phoneNowMs);
  const no = (reason: IneligibleReason): NotificationEligibility => ({ eligible: false, reason, ageMs });
  if (input.alreadyNotified) return no('duplicate');
  if (input.foreground) return no('foreground');
  if (!input.notificationsEnabled) return no('disabled');
  if (!input.permissionGranted) return no('permission_denied');
  if (input.muted) return no('muted');
  const allowedByResult: Record<SessionResult, boolean> = {
    completed: input.allowCompleted,
    failed: input.allowFailed,
    cancelled: input.allowCancelled,
    aborted: input.allowAborted,
  };
  if (!allowedByResult[input.result]) {
    return no(input.result === 'aborted' ? 'aborted_disabled' : 'result_disabled');
  }
  if (input.result === 'aborted' && !input.hostPolicy.notify_on_aborted) return no('aborted_disabled');
  if (input.quietHours && inQuietHours(input.quietHours, new Date(input.phoneNowMs), input.timeZone ?? input.timezone)) {
    return no('quiet_hours');
  }
  if (!input.clock.isTrusted || ageMs === null) return no('clock_untrusted');
  if (ageMs > LIMITS.freshnessMs) return no('stale');
  if (ageMs < -LIMITS.freshnessMs) return no('future_skew');
  return { eligible: true, reason: 'eligible', ageMs };
}
