import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, hkdfSync } from 'node:crypto';
import {
  AbfReassembler,
  BLE,
  HostClock,
  LIMITS,
  ProtocolError,
  SecureFrameChannel,
  SnapshotAssembler,
  base64ToBytes,
  base64UrlToBytes,
  buildNotificationCopy,
  buildSnapshot,
  bytesToBase64,
  bytesToBase64Url,
  computeEventId,
  decodeAbf,
  deriveBleRoot,
  deriveBleSessionKey,
  encodeAbfFrames,
  encodeEnvelope,
  errorEnvelope,
  evaluateNotification,
  formatDuration,
  formatManualCode,
  formatFingerprint,
  hkdfSha256,
  inQuietHours,
  isProtocolError,
  isValidManualCode,
  newClaimSecret,
  newDeviceId,
  newDeviceToken,
  newHostId,
  newManualCode,
  newNonce16,
  newPairingId,
  normalizeManualCode,
  openSecureFrame,
  parseEnvelope,
  sealSecureFrame,
  utf8,
  validatePayload,
  type HostPolicy,
  type SessionResult,
  type SessionView,
  type TurnRecord,
} from '../src/index.ts';

const HOST = 'host_0123456789abcdef';
const DEVICE = 'dev_0123456789abcdef';

function expectCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (err: unknown) => isProtocolError(err) && err.code === code);
}

async function expectRejectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (err: unknown) => isProtocolError(err) && err.code === code);
}

test('base64 helpers round-trip and use canonical alphabets', () => {
  const bytes = Uint8Array.from([0, 1, 2, 3, 4]);
  assert.equal(bytesToBase64(bytes), 'AAECAwQ=');
  assert.equal(bytesToBase64Url(bytes), 'AAECAwQ');
  assert.deepEqual(base64ToBytes('AAECAwQ='), bytes);
  assert.deepEqual(base64UrlToBytes('AAECAwQ'), bytes);
  for (const n of [0, 1, 2, 3, 15, 16, 17, 31, 32, 33, 100, 255]) {
    const data = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 0xff);
    assert.deepEqual(base64ToBytes(bytesToBase64(data)), data);
    assert.deepEqual(base64UrlToBytes(bytesToBase64Url(data)), data);
  }
  assert.throws(() => base64ToBytes('A'), /invalid base64/);
});

test('ids have the protocol shapes', () => {
  assert.match(newHostId(), /^host_[0-9a-f]{16}$/);
  assert.match(newDeviceId(), /^dev_[0-9a-f]{16}$/);
  assert.match(newPairingId(), /^pair_[0-9a-f]{16}$/);
  assert.match(newDeviceToken(), /^[A-Za-z0-9_-]{43}$/);
  assert.match(newClaimSecret(), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(newNonce16().length, 24);
  assert.match(formatFingerprint('a'.repeat(64)), /^[0-9a-f]{4}( [0-9a-f]{4}){15}$/);
});

test('manual code is 8 Crockford chars and normalizes ambiguous letters', () => {
  for (let i = 0; i < 20; i++) {
    const code = newManualCode();
    assert.equal(code.length, 8);
    assert.ok(isValidManualCode(code));
    assert.match(formatManualCode(code), /^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  }
  assert.equal(normalizeManualCode('oil0-abcd'), '0110ABCD');
  assert.equal(formatManualCode('oil0abcd'), '0110-ABCD');
});

test('HKDF matches RFC 5869 test case 1', async () => {
  const ikm = Uint8Array.from({ length: 22 }, () => 0x0b);
  const salt = Uint8Array.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c]);
  const info = Uint8Array.from([0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9]);
  const okm = await hkdfSha256(ikm, salt, info, 42);
  assert.equal(
    Buffer.from(okm).toString('hex'),
    '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865',
  );
});

test('BLE root and session keys follow the documented HKDF formulas', async () => {
  const token = newDeviceToken();
  const root = await deriveBleRoot(token, HOST, DEVICE);
  const nodeRoot = new Uint8Array(
    hkdfSync('sha256', Buffer.from(token, 'base64url'), Buffer.from('agb:v1:ble-root'), Buffer.from(`${HOST}:${DEVICE}`), 32),
  );
  assert.deepEqual(root, nodeRoot);

  const clientNonce = base64ToBytes(newNonce16());
  const serverNonce = base64ToBytes(newNonce16());
  const key = await deriveBleSessionKey(root, clientNonce, serverNonce, HOST, DEVICE);
  const salt = new Uint8Array(32);
  salt.set(clientNonce, 0);
  salt.set(serverNonce, 16);
  const nodeKey = new Uint8Array(
    hkdfSync('sha256', root, salt, Buffer.from(`agb:v1:ble-session:${HOST}:${DEVICE}`), 32),
  );
  assert.deepEqual(key, nodeKey);
  assert.equal(key.length, 32);
});

test('event_id is the first 32 hex chars of the documented SHA-256 input', async () => {
  const material = 'agb:v1:host_0123456789abcdef:ses_abc:3';
  const expected = createHash('sha256').update(material).digest('hex').slice(0, 32);
  assert.equal(await computeEventId(HOST, 'ses_abc', 3), expected);
  assert.match(expected, /^[0-9a-f]{32}$/);
});

test('notification copy and duration formatting are fixed', () => {
  assert.deepEqual(buildNotificationCopy({ sessionTitle: '修复登录接口', result: 'completed', durationMs: 134_000 }), {
    title: '本轮已完成',
    body: '「修复登录接口」已完成 · 用时 2 分 14 秒',
    accentToken: '--ab-success',
  });
  assert.deepEqual(buildNotificationCopy({ sessionTitle: '部署脚本', result: 'failed', durationMs: 0 }), {
    title: '本轮出错',
    body: '「部署脚本」执行出错 · 用时 不到 1 秒',
    accentToken: '--ab-error',
  });
  assert.deepEqual(buildNotificationCopy({ sessionTitle: '整理文档', result: 'cancelled', durationMs: null }), {
    title: '本轮已取消',
    body: '「整理文档」已取消',
    accentToken: '--ab-attention',
  });
  assert.equal(buildNotificationCopy({ sessionTitle: '调研', result: 'aborted', durationMs: null }).body, '「调研」已中止');
  const long = buildNotificationCopy({ sessionTitle: '一二三四五六七八九十一二三四五六七八九十甲乙丙', result: 'completed' });
  assert.equal(long.body, '「一二三四五六七八九十一二三四五六七八九十…」已完成');
  assert.equal(formatDuration(undefined), '');
  assert.equal(formatDuration(-1), '');
  assert.equal(formatDuration(999), '不到 1 秒');
  assert.equal(formatDuration(1_000), '1 秒');
  assert.equal(formatDuration(59_000), '59 秒');
  assert.equal(formatDuration(60_000), '1 分 00 秒');
  assert.equal(formatDuration(3_600_000), '1 小时 0 分');
  assert.equal(formatDuration(3_660_000), '1 小时 1 分');
});

test('HostClock uses hello.ok and only improves the offset with lower RTT pongs', () => {
  const clock = new HostClock();
  const t0 = Date.parse('2026-12-16T10:00:00.000Z');
  clock.onHelloOk(new Date(t0).toISOString(), t0 + 500);
  assert.equal(clock.offsetMs, 500);
  assert.equal(clock.isTrusted, true);
  assert.equal(clock.ageMs(new Date(t0 - 30_000).toISOString(), t0 + 500), 30_000);

  // candidate offset = receive - hostTime - rtt/2 = 500 + (rtt/2 - 100)
  const good = clock.onPong(new Date(t0 + 1_000).toISOString(), t0 + 1_000 + 600 + 200 - 100, 200);
  assert.equal(good.accepted, true);
  assert.equal(good.rttMs, 200);
  assert.equal(clock.offsetMs, 600);
  const worse = clock.onPong(new Date(t0 + 2_000).toISOString(), t0 + 2_000 + 600 + 300 - 100, 300);
  assert.equal(worse.accepted, false);
  assert.equal(clock.offsetMs, 600);
  const jump = clock.onPong(new Date(t0 + 3_000).toISOString(), t0 + 3_000 + 20_000, 100);
  assert.equal(jump.accepted, true);
  assert.equal(jump.jumpDetected, true);
});

function eligibilityInput(overrides: Partial<Parameters<typeof evaluateNotification>[0]> = {}) {
  const clock = new HostClock();
  const t0 = Date.parse('2026-12-16T10:00:00.000Z');
  clock.onHelloOk(new Date(t0).toISOString(), t0);
  const policy: HostPolicy = { notify_on_aborted: false, share_summary: false };
  return {
    result: 'completed' as SessionResult,
    foreground: false,
    notificationsEnabled: true,
    permissionGranted: true,
    muted: false,
    allowCompleted: true,
    allowFailed: true,
    allowCancelled: true,
    allowAborted: true,
    hostPolicy: policy,
    occurredAt: new Date(t0 - 30_000).toISOString(),
    phoneNowMs: t0,
    clock,
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    timeZone: 'UTC',
    ...overrides,
  };
}

test('notification eligibility follows all local gates', () => {
  const base = eligibilityInput();
  assert.deepEqual(evaluateNotification(base), { eligible: true, reason: 'eligible', ageMs: 30_000 });
  assert.equal(evaluateNotification({ ...base, foreground: true }).reason, 'foreground');
  assert.equal(evaluateNotification({ ...base, notificationsEnabled: false }).reason, 'disabled');
  assert.equal(evaluateNotification({ ...base, permissionGranted: false }).reason, 'permission_denied');
  assert.equal(evaluateNotification({ ...base, muted: true }).reason, 'muted');
  assert.equal(evaluateNotification({ ...base, allowCompleted: false }).reason, 'result_disabled');
  assert.equal(evaluateNotification({ ...base, result: 'aborted' }).reason, 'aborted_disabled');
  assert.equal(
    evaluateNotification({
      ...base,
      result: 'aborted',
      hostPolicy: { ...base.hostPolicy, notify_on_aborted: true },
    }).eligible,
    true,
  );
  assert.equal(evaluateNotification({ ...base, alreadyNotified: true }).reason, 'duplicate');
  assert.equal(
    evaluateNotification({ ...base, occurredAt: new Date(base.phoneNowMs - 121_000).toISOString() }).reason,
    'stale',
  );
  assert.equal(
    evaluateNotification({ ...base, occurredAt: new Date(base.phoneNowMs + 121_000).toISOString() }).reason,
    'future_skew',
  );
  const quiet = eligibilityInput({
    occurredAt: new Date(Date.parse('2026-12-16T23:30:00.000Z') - 10_000).toISOString(),
    phoneNowMs: Date.parse('2026-12-16T23:30:00.000Z'),
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
  });
  assert.equal(evaluateNotification(quiet).reason, 'quiet_hours');
  assert.equal(inQuietHours({ enabled: true, start: '22:00', end: '07:00' }, new Date('2026-12-16T23:30:00Z'), 'UTC'), true);
  assert.equal(inQuietHours({ enabled: true, start: '22:00', end: '07:00' }, new Date('2026-12-16T07:00:00Z'), 'UTC'), false);
  assert.equal(inQuietHours({ enabled: true, start: '22:00', end: '22:00' }, new Date('2026-12-16T23:00:00Z'), 'UTC'), false);
});

test('envelopes validate version, payloads and transport size', () => {
  const hello = {
    device_id: DEVICE,
    token: newDeviceToken(),
    link: 'lan',
    app_version: '0.1.0',
  };
  const encoded = encodeEnvelope('hello', hello, 'req_1');
  const parsed = parseEnvelope(encoded, { maxBytes: LIMITS.lanMessageBytes });
  assert.equal(parsed.type, 'hello');
  assert.equal(parsed.req_id, 'req_1');
  assert.deepEqual(parsed.payload, hello);

  expectCode(() => parseEnvelope('{"v":2,"type":"ping","payload":{}}'), 'UNSUPPORTED_VERSION');
  expectCode(() => parseEnvelope('{"v":1,"type":"hello","payload":{"device_id":"bad"}}'), 'BAD_REQUEST');
  expectCode(() => parseEnvelope('{"v":1,"type":"error","payload":{"code":"NOPE","message":"x"}}'), 'BAD_REQUEST');
  expectCode(() => parseEnvelope(encoded, { maxBytes: 10 }), 'PAYLOAD_TOO_LARGE');
  expectCode(() => parseEnvelope('not-json'), 'BAD_REQUEST');
  const err = parseEnvelope(errorEnvelope('RATE_LIMITED', 'slow down', 'req_2', 5000));
  assert.equal(err.type, 'error');
  assert.deepEqual(err.payload, { code: 'RATE_LIMITED', message: 'slow down', retry_after_ms: 5000 });
  expectCode(() => validatePayload('hello', { ...hello, device_id: 'dev_zzzz' }), 'BAD_REQUEST');
});

function makeSession(index: number): SessionView {
  return {
    session_id: `ses_s${index}`,
    title: `会话 ${index}`,
    agent: 'deepseek-harness',
    origin: 'user',
    state: 'idle',
    turn: index,
    started_at: null,
    last_activity_at: '2026-12-16T10:00:00.000Z',
    activity: null,
    parent_session_id: null,
  };
}

async function makeTurn(index: number): Promise<TurnRecord> {
  return {
    event_id: await computeEventId(HOST, `ses_s${index}`, index),
    host_id: HOST,
    session_id: `ses_s${index}`,
    session_title: `会话 ${index}`,
    agent: 'deepseek-harness',
    turn: index,
    result: 'completed',
    occurred_at: '2026-12-16T10:00:00.000Z',
    duration_ms: 1000,
    summary: null,
  };
}

test('snapshot build, chunking, reassembly and digest verification', async () => {
  const sessions = [makeSession(3), makeSession(1), makeSession(2)];
  const turns = [await makeTurn(1), await makeTurn(2)];
  const built = await buildSnapshot({
    snapshotId: 'snap_0123456789abcdef',
    epoch: 1,
    headSeq: 12,
    generatedAt: '2026-12-16T10:00:00.000Z',
    sessions,
    turns,
    chunkBytes: 512,
    maxMessageBytes: LIMITS.lanMessageBytes,
  });
  assert.deepEqual(built.begin, {
    snapshot_id: 'snap_0123456789abcdef',
    epoch: 1,
    head_seq: 12,
    chunk_count: built.chunks.length,
    generated_at: '2026-12-16T10:00:00.000Z',
  });
  assert.deepEqual(built.snapshot.sessions.map((s) => s.session_id), ['ses_s1', 'ses_s2', 'ses_s3']);
  assert.equal(built.digest, createHash('sha256').update(built.json, 'utf8').digest('hex'));
  assert.equal(built.begin.chunk_count, built.chunkPayloads.length);
  assert.ok(built.begin.chunk_count > 1);

  let clock = 0;
  const assembler = new SnapshotAssembler(() => clock);
  assembler.begin(built.begin);
  for (const chunk of built.chunkPayloads) {
    assert.ok(utf8(encodeEnvelope('snapshot.chunk', chunk)).length <= LIMITS.lanMessageBytes);
    clock += 10;
    assembler.chunk(chunk);
  }
  const restored = await assembler.end(built.end);
  assert.deepEqual(restored, built.snapshot);
  assert.equal(assembler.activeCount, 0);

  // Tampered chunk triggers digest mismatch.
  const tampered = new SnapshotAssembler();
  tampered.begin(built.begin);
  for (const chunk of built.chunkPayloads) tampered.chunk(chunk);
  const last = { ...built.chunkPayloads.at(-1)! };
  const bytes = base64ToBytes(last.data);
  bytes[0] = bytes[0]! ^ 0x01;
  last.data = bytesToBase64(bytes);
  const tamperedAssembler = new SnapshotAssembler();
  tamperedAssembler.begin(built.begin);
  for (const chunk of built.chunkPayloads.slice(0, -1)) tamperedAssembler.chunk(chunk);
  tamperedAssembler.chunk(last);
  await expectRejectCode(tamperedAssembler.end(built.end), 'SNAPSHOT_INVALID');

  // Out-of-order chunks are rejected.
  const ordered = new SnapshotAssembler();
  ordered.begin(built.begin);
  expectCode(() => ordered.chunk(built.chunkPayloads[1]!), 'SNAPSHOT_INVALID');
});

test('snapshot chunks fit their BLE and LAN limits', async () => {
  for (const [link, chunkBytes, maxBytes] of [
    ['lan', LIMITS.snapshotLanChunkBytes, LIMITS.lanMessageBytes],
    ['ble', LIMITS.snapshotBleChunkBytes, LIMITS.bleMessageBytes],
  ] as const) {
    const built = await buildSnapshot({
      snapshotId: `snap_${link}0000000000000`.slice(0, 21),
      epoch: 2,
      headSeq: 4,
      generatedAt: '2026-12-16T10:00:00.000Z',
      sessions: [makeSession(1)],
      turns: [await makeTurn(1)],
      chunkBytes,
      maxMessageBytes: maxBytes,
    });
    for (const chunk of built.chunkPayloads) {
      assert.ok(utf8(encodeEnvelope('snapshot.chunk', chunk)).length <= maxBytes);
    }
  }
});

test('ABF fragments encode and reassemble with MTU 247', () => {
  const data = Uint8Array.from({ length: 600 }, (_, i) => i & 0xff);
  const frames = encodeAbfFrames(data, 247);
  assert.equal(frames.length, 3);
  assert.equal(decodeAbf(frames[0]!).payload.length, 240);
  assert.equal(frames[0]![1], BLE.flagStart);
  assert.equal(frames[1]![1], 0);
  assert.equal(frames[2]![1], BLE.flagEnd);
  assert.equal(decodeAbf(frames[2]!).payload.length, 120);

  let now = 0;
  const reassembler = new AbfReassembler(247, () => now);
  assert.equal(reassembler.push(frames[0]!), null);
  now = 1000;
  assert.equal(reassembler.push(frames[1]!), null);
  now = 2000;
  assert.deepEqual(reassembler.push(frames[2]!), data);

  // Single-fragment frame.
  const small = encodeAbfFrames(Uint8Array.from([1, 2, 3]), 247);
  assert.equal(small.length, 1);
  assert.equal(small[0]![1], BLE.flagStart | BLE.flagEnd);
  assert.deepEqual(new AbfReassembler(247).push(small[0]!), Uint8Array.from([1, 2, 3]));

  // Out-of-order, missing start and timeout behave as documented.
  expectCode(() => new AbfReassembler(247).push(frames[1]!), 'BAD_FRAGMENT');
  const ooo = new AbfReassembler(247);
  ooo.push(frames[0]!);
  expectCode(() => ooo.push(frames[2]!), 'BAD_FRAGMENT');
  let timeoutNow = 0;
  const timeout = new AbfReassembler(247, () => timeoutNow);
  timeout.push(frames[0]!);
  timeoutNow = 20_000;
  expectCode(() => timeout.push(frames[1]!), 'BAD_FRAGMENT');
  expectCode(() => encodeAbfFrames(new Uint8Array(LIMITS.bleMessageBytes + 1), 247), 'PAYLOAD_TOO_LARGE');
  const minMtu = encodeAbfFrames(new Uint8Array(20), 23);
  assert.equal(decodeAbf(minMtu[0]!).payload.length, 16);
});

test('BLE secure frame authenticates, counts and rejects tampering', async () => {
  const key = Uint8Array.from({ length: 32 }, (_, i) => i);
  const json = '{"v":1,"type":"hello","payload":{"x":"值"}}';
  const frame = await sealSecureFrame(0, json, key);
  const body = utf8(json);
  const expectedMac = createHmac('sha256', Buffer.from(key)).update(frame.subarray(0, 4 + body.length)).digest('hex');
  assert.equal(Buffer.from(frame.subarray(frame.length - 32)).toString('hex'), expectedMac);
  const opened = await openSecureFrame(frame, key);
  assert.deepEqual(opened, { t: 0, json });

  const channel = new SecureFrameChannel(key);
  const first = await channel.seal('{"a":1}');
  const second = await channel.seal('{"a":2}');
  assert.equal(channel.sent, 2);
  assert.equal(await channel.open(first), '{"a":1}');
  assert.equal(await channel.open(second), '{"a":2}');
  assert.equal(channel.received, 2);

  const tampered = frame.slice();
  tampered[10] = tampered[10]! ^ 0x01;
  await expectRejectCode(openSecureFrame(tampered, key), 'BAD_HMAC');
  const replayChannel = new SecureFrameChannel(key);
  await expectRejectCode(replayChannel.open(second), 'BAD_HMAC');
});
