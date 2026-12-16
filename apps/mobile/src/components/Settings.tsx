import type { ScreenOrientation } from '@agentbell/protocol';
import type { NotifyPrefs } from '../model.ts';
import { ORIENTATION_LABELS } from '../model.ts';
import { IconBack, IconBell, IconChevron, IconLock, IconMonitor, IconOrientation } from '../icons.tsx';

function Toggle({
  checked,
  label,
  description,
  onChange,
}: {
  checked: boolean;
  label: string;
  description: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <span className="setting-label">{label}</span>
        <span className="setting-desc">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}

export function OrientationPage({
  orientation,
  onChange,
  onBack,
}: {
  orientation: ScreenOrientation;
  onChange: (next: ScreenOrientation) => void;
  onBack: () => void;
}) {
  const options: Array<{ value: ScreenOrientation; title: string; desc: string }> = [
    { value: 'system', title: '跟随系统', desc: '跟随手机的系统旋转设置。推荐日常使用。' },
    { value: 'portrait', title: '竖屏', desc: '始终以竖屏显示 AgentBell。' },
    { value: 'landscape', title: '横屏', desc: '始终以横屏显示，适合把手机放在支架上查看。' },
  ];
  return (
    <div className="settings-page">
      <header className="detail-header">
        <button type="button" className="icon-button" onClick={onBack} aria-label="返回设置">
          <IconBack />
        </button>
        <span className="detail-header-label">屏幕方向</span>
      </header>
      <div className="detail-scroll">
        <div className="settings-inner">
          <h1 className="detail-title">屏幕方向</h1>
          <p className="subtle detail-sub">只改变 AgentBell 自己的显示方式，不改变系统旋转锁定。</p>
          <div className="radio-group" role="radiogroup" aria-label="屏幕方向">
            {options.map((option) => {
              const selected = orientation === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`radio-row ${selected ? 'is-selected' : ''}`}
                  onClick={() => onChange(option.value)}
                >
                  <span className="radio-dot" aria-hidden="true">
                    {selected && <span className="radio-dot-core" />}
                  </span>
                  <span className="radio-copy">
                    <span className="radio-title">{option.title}</span>
                    <span className="radio-desc">{option.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="helper-block">
            <p>选择后立即生效，并保存在这台设备上。</p>
            <p>切换时保留当前页面、筛选、已输入内容与连接状态。</p>
            <p>横屏与宽屏会自动使用左侧导航；宽屏下会话和收件箱使用左右分栏。</p>
          </div>
          <p className="subtle small-note">
            窄窗口、分屏或系统限制可能改变实际显示的布局。布局按可用窗口尺寸自适应，不依赖方向选择本身。
          </p>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage({
  page,
  prefs,
  orientation,
  hostName,
  onPrefsChange,
  onOrientationChange,
  onOpenOrientation,
  onBackFromOrientation,
  onResetDemo,
}: {
  page: 'root' | 'orientation';
  prefs: NotifyPrefs;
  orientation: ScreenOrientation;
  hostName: string;
  onPrefsChange: (next: NotifyPrefs) => void;
  onOrientationChange: (next: ScreenOrientation) => void;
  onOpenOrientation: () => void;
  onBackFromOrientation: () => void;
  onResetDemo: () => void;
}) {
  if (page === 'orientation') {
    return <OrientationPage orientation={orientation} onChange={onOrientationChange} onBack={onBackFromOrientation} />;
  }
  const set = (key: keyof NotifyPrefs) => (value: boolean) => onPrefsChange({ ...prefs, [key]: value });
  return (
    <div className="settings-page">
      <div className="detail-scroll">
        <div className="settings-inner">
          <header className="settings-head">
            <h1>设置</h1>
          </header>

          <section className="settings-group" aria-labelledby="settings-device">
            <h2 id="settings-device" className="settings-group-title">
              设备
            </h2>
            <div className="device-card">
              <span className="device-icon">
                <IconMonitor />
              </span>
              <span className="device-copy">
                <span className="setting-label">{hostName}</span>
                <span className="setting-desc">
                  <span className="online-dot" aria-hidden="true" /> 演示数据 · DSH 0.2.0
                </span>
              </span>
              <span className="lane-tag">LAN</span>
            </div>
          </section>

          <section className="settings-group" aria-labelledby="settings-notify">
            <h2 id="settings-notify" className="settings-group-title">
              提醒
            </h2>
            <div className="settings-card">
              <Toggle
                checked={prefs.completed}
                label="本轮完成"
                description="收到 completed 记录时提醒"
                onChange={set('completed')}
              />
              <Toggle
                checked={prefs.failed}
                label="本轮失败"
                description="收到 failed 记录时提醒"
                onChange={set('failed')}
              />
              <Toggle
                checked={prefs.aborted}
                label="被中断"
                description="默认关闭；打开后 aborted 也提醒"
                onChange={set('aborted')}
              />
              <Toggle
                checked={prefs.cancelled}
                label="已取消"
                description="默认关闭；手动取消通常不需要打扰"
                onChange={set('cancelled')}
              />
            </div>
            <p className="helper-line">
              <IconLock width={16} height={16} />
              通知只显示会话名、结果与用时；摘要留在收件箱。
            </p>
          </section>

          <section className="settings-group" aria-labelledby="settings-display">
            <h2 id="settings-display" className="settings-group-title">
              显示
            </h2>
            <div className="settings-card">
              <button type="button" className="setting-row setting-button" onClick={onOpenOrientation}>
                <span className="setting-row-icon">
                  <IconOrientation width={20} height={20} />
                </span>
                <span className="setting-copy">
                  <span className="setting-label">屏幕方向</span>
                  <span className="setting-desc">只影响 AgentBell，选择后立即生效</span>
                </span>
                <span className="setting-value">{ORIENTATION_LABELS[orientation]}</span>
                <IconChevron width={18} height={18} />
              </button>
            </div>
            <p className="helper-line">
              <IconBell width={16} height={16} />
              纯黑背景、细描边与少量状态色，长时间亮屏更省电。
            </p>
          </section>

          <section className="settings-group" aria-labelledby="settings-about">
            <h2 id="settings-about" className="settings-group-title">
              关于
            </h2>
            <div className="settings-card">
              <div className="setting-row setting-static">
                <span className="setting-copy">
                  <span className="setting-label">AgentBell</span>
                  <span className="setting-desc">M1 预览 · 0.1.0</span>
                </span>
              </div>
              <div className="setting-row setting-static">
                <span className="setting-copy">
                  <span className="setting-label">演示数据</span>
                  <span className="setting-desc">当前界面使用本地演示数据</span>
                </span>
                <button type="button" className="text-button" onClick={onResetDemo}>
                  重置
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
