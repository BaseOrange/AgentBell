import { useCallback, useEffect, useState } from 'react';
import type { PairingState, PairResult } from '../sync/useSync.ts';
import { parsePairInvite, shortFingerprint, type PairInvite } from '../sync/invite.ts';
import { IconBell, IconLock, IconMonitor } from '../icons.tsx';
import { QrScanner } from './QrScanner.tsx';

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
  const [scanning, setScanning] = useState(false);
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
    setScanning(false);
    setStep('welcome');
  };

  const backToInvite = () => {
    onCancelPairing();
    setLocalError(null);
    setStep('invite');
  };

  const acceptPayload = useCallback((value: string) => {
    const trimmed = value.trim();
    setScanning(false);
    setPayload(trimmed);
    try {
      const parsed = parsePairInvite(trimmed);
      setInvite(parsed);
      setLocalError(null);
      setStep('confirm');
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : '配对链接格式不正确');
      setStep('invite');
    }
  }, []);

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
            手机只关注一个正在进行的 Agent 会话：它还在跑吗？本轮结束了吗？需不需要你介入？
          </p>
          <div className="welcome-points">
            <div className="welcome-point">
              <IconMonitor width={20} height={20} />
              <span>只关注一个会话，不再翻多会话信息流</span>
            </div>
            <div className="welcome-point">
              <IconBell width={20} height={20} />
              <span>本轮结束后只回答：完成了，还是需要你介入</span>
            </div>
            <div className="welcome-point">
              <IconLock width={20} height={20} />
              <span>局域网直连电脑，没有中继和云端账号</span>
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
          <p className="welcome-footnote">
            在电脑端 DSH 的会话窗口右上角打开 AgentBell「手机连接」，即可扫码绑定。
          </p>
        </div>
      </div>
    );
  }

  if (step === 'invite') {
    return (
      <>
        <div className="pairing-screen">
          <div className="pairing-inner">
            <button type="button" className="text-button pairing-back" onClick={backToWelcome}>
              返回
            </button>
            <p className="pairing-kicker">连接电脑</p>
            <h1 className="pairing-title">扫描电脑上的二维码</h1>
            <p className="pairing-desc">
              在电脑端 DSH 的会话窗口右上角打开 AgentBell「手机连接」，点「扫码连接」扫描屏幕上的二维码。配对窗口 5
              分钟内有效。
            </p>
            {localError && (
              <div className="inline-banner banner-error" role="alert">
                {localError}
              </div>
            )}
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setLocalError(null);
                setScanning(true);
              }}
            >
              扫码连接
            </button>
            <details className="pair-fallback">
              <summary>扫码不成功？粘贴配对链接</summary>
              <label className="invite-field">
                <span className="visually-hidden">配对链接或 JSON</span>
                <textarea
                  className="invite-textarea"
                  value={payload}
                  onChange={(event) => {
                    setPayload(event.target.value);
                    if (localError) setLocalError(null);
                  }}
                  rows={3}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder="agentbell://pair?..."
                  aria-label="配对链接或 JSON"
                />
              </label>
              <button
                type="button"
                className="secondary-button"
                disabled={payload.trim().length === 0}
                onClick={() => acceptPayload(payload)}
              >
                检查配对信息
              </button>
            </details>
            <p className="welcome-footnote">
              配对信息只在本机解析；连接时还会校验电脑证书指纹。
            </p>
          </div>
        </div>
        {scanning && <QrScanner onDetected={acceptPayload} onClose={() => setScanning(false)} />}
      </>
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
          核对电脑名称与地址后确认连接。手机与电脑需要处于同一局域网；连接后只关注一个会话，本轮结束时再提醒你。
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
