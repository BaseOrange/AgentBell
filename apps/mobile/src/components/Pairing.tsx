import { useState } from 'react';
import { IconBell, IconLock, IconMonitor } from '../icons.tsx';

export function PairingScreen({ onPreview }: { onPreview: () => void }) {
  const [step, setStep] = useState<'welcome' | 'code'>('welcome');
  const [code, setCode] = useState('');
  const digits = code.replace(/\D/g, '').slice(0, 8);

  if (step === 'code') {
    return (
      <div className="pairing-screen">
        <div className="pairing-inner">
          <button type="button" className="text-button pairing-back" onClick={() => setStep('welcome')}>
            返回
          </button>
          <p className="pairing-kicker">配对电脑</p>
          <h1 className="pairing-title">输入 8 位配对码</h1>
          <p className="pairing-desc">
            在电脑上运行 <code>agentbell-dsh pair</code>，终端会显示配对码和二维码。配对码 5 分钟内有效。
          </p>
          <label className="code-field">
            <span className="visually-hidden">8 位配对码</span>
            <input
              value={digits}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="0000 0000"
              maxLength={8}
              aria-label="8 位配对码"
            />
          </label>
          <div className="inline-banner banner-info">
            M1 预览版尚未接入 LAN 配对传输。输入任意 8 位数字会进入演示数据，用于查看界面与提醒流程。
          </div>
          <button
            type="button"
            className="primary-button"
            disabled={digits.length !== 8}
            onClick={onPreview}
          >
            配对并预览
          </button>
        </div>
      </div>
    );
  }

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
            <span>局域网或蓝牙直连，没有中继与云端账号</span>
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
          <button type="button" className="primary-button" onClick={() => setStep('code')}>
            连接电脑
          </button>
          <button type="button" className="secondary-button" onClick={onPreview}>
            先用演示数据预览
          </button>
        </div>
        <p className="welcome-footnote">M1 预览构建 · 当前使用本地演示数据</p>
      </div>
    </div>
  );
}
