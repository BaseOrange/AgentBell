import { useEffect, useState } from 'react';
import type { PairingState, PairResult } from '../sync/useSync.ts';
import { parsePairInvite, shortFingerprint, type PairInvite } from '../sync/invite.ts';
import { IconBell, IconLock, IconMonitor } from '../icons.tsx';

type Step = 'welcome' | 'invite' | 'confirm';

function addressLabel(invite: PairInvite): string {
  const host = invite.lanHost.includes(':') ? `[${invite.lanHost}]` : invite.lanHost;
  return `${host}:${invite.lanPort}`;
}

export function PairingScreen({
  onPreview,
  pairing,
  onPair,
  onCancelPairing,
}: {
  onPreview: () => void;
  pairing: PairingState;
  onPair: (payload: string) => Promise<PairResult>;
  onCancelPairing: () => void;
}) {
  const [step, setStep] = useState<Step>('welcome');
  const [payload, setPayload] = useState('');
  const [invite, setInvite] = useState<PairInvite | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const connecting = pairing.phase === 'connecting';
  const error = localError ?? pairing.error;

  useEffect(() => {
    if (pairing.phase === 'connecting') setLocalError(null);
  }, [pairing.phase]);

  const backToWelcome = () => {
    if (connecting) onCancelPairing();
    else if (pairing.phase === 'error') onCancelPairing();
    setPayload('');
    setInvite(null);
    setLocalError(null);
    setStep('welcome');
  };

  const backToInvite = () => {
    onCancelPairing();
    setLocalError(null);
    setStep('invite');
  };

  const checkInvite = () => {
    try {
      const parsed = parsePairInvite(payload);
      setInvite(parsed);
      setLocalError(null);
      setStep('confirm');
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : '配对链接格式不正确');
    }
  };

  if (step === 'welcome') {
    return (
      <div className="pairing-screen">
        <div className="pairing-inner welcome-inner">
          <div className="brand-mark" aria-hidden="true">
            <IconBell width={28} height={28} />
          </div>
          <p className="pairing-kicker">AgentBell</p>
          <h1 className="pairing-title">Agent 在电脑上干活，手机安静地提醒。</h1>
          <p className="pairing-desc">
            在手机上查看 DSH 正在进行的会话；本轮结束时，由手机本地给出恰到好处的通知。
          </p>
          <div className="welcome-points">
            <div className="welcome-point">
              <IconMonitor width={20} height={20} />
              <span>局域网直连电脑端 linkd，没有中继与云端账号</span>
            </div>
            <div className="welcome-point">
              <IconBell width={20} height={20} />
              <span>只在本轮真正结束后通知，空闲与断线不算结束</span>
            </div>
            <div className="welcome-point">
              <IconLock width={20} height={20} />
              <span>通知不包含代码与摘要，只看会话名、结果与用时</span>
            </div>
          </div>
          <div className="welcome-actions">
            <button type="button" className="primary-button" onClick={() => setStep('invite')}>
              连接电脑
            </button>
            <button type="button" className="secondary-button" onClick={onPreview}>
              先用演示数据预览
            </button>
          </div>
          <p className="welcome-footnote">M2 LAN 预览 · 连接前先在电脑上运行 agentbell-dsh</p>
        </div>
      </div>
    );
  }

  if (step === 'invite') {
    return (
      <div className="pairing-screen">
        <div className="pairing-inner">
          <button type="button" className="text-button pairing-back" onClick={backToWelcome}>
            返回
          </button>
          <p className="pairing-kicker">配对电脑</p>
          <h1 className="pairing-title">粘贴电脑端的配对信息</h1>
          <p className="pairing-desc">
            在电脑上运行 <code>agentbell-dsh pair</code>，复制终端打印的配对链接（或 <code>--json</code>{' '}
            输出）。配对窗口 5 分钟内有效。
          </p>
          <label className="invite-field">
            <span className="visually-hidden">配对链接或 JSON</span>
            <textarea
              className="invite-textarea"
              value={payload}
              onChange={(event) => {
                setPayload(event.target.value);
                if (localError) setLocalError(null);
              }}
              rows={4}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder="agentbell://pair?... 或电脑端 --json 输出"
              aria-label="配对链接或 JSON"
            />
          </label>
          {localError && (
            <div className="inline-banner banner-error" role="alert">
              {localError}
            </div>
          )}
          <button
            type="button"
            className="primary-button"
            disabled={payload.trim().length === 0}
            onClick={checkInvite}
          >
            检查配对信息
          </button>
          <p className="welcome-footnote">
            配对信息只在本机解析；连接时还会校验电脑证书指纹。
          </p>
        </div>
      </div>
    );
  }

  if (!invite) {
    return null;
  }

  return (
    <div className="pairing-screen">
      <div className="pairing-inner">
        <button type="button" className="text-button pairing-back" onClick={backToInvite}>
          返回
        </button>
        <p className="pairing-kicker">配对电脑</p>
        <h1 className="pairing-title">确认配对这台电脑</h1>
        <p className="pairing-desc">
          核对电脑名称与地址后确认连接。手机与电脑需要处于同一局域网，且电脑端 linkd 正在运行。
        </p>
        <div className="pair-confirm-card">
          <div className="pair-confirm-row">
            <span>电脑</span>
            <strong>{invite.hostName}</strong>
          </div>
          <div className="pair-confirm-row">
            <span>LAN 地址</span>
            <span className="pair-mono">{addressLabel(invite)}</span>
          </div>
          <div className="pair-confirm-row">
            <span>证书指纹</span>
            <span className="pair-mono pair-fingerprint">{shortFingerprint(invite.fingerprint)}</span>
          </div>
        </div>
        {error && (
          <div className="inline-banner banner-error" role="alert">
            {error}
          </div>
        )}
        <button
          type="button"
          className="primary-button"
          disabled={connecting}
          onClick={() => void onPair(payload)}
        >
          {connecting ? '正在配对…' : error ? '重试配对' : '确认连接'}
        </button>
        <p className="welcome-footnote">
          连接使用 TLS 1.3 并固定证书指纹；配对成功后，本轮结束提醒由手机本地生成。
        </p>
      </div>
    </div>
  );
}
