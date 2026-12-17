import type { ReactNode } from 'react';
import { IconFocus, IconSettings } from '../icons.tsx';

export type Tab = 'sessions' | 'settings';

const ITEMS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'sessions', label: '会话', icon: <IconFocus /> },
  { id: 'settings', label: '设置', icon: <IconSettings /> },
];

export function Rail({
  tab,
  attentionCount = 0,
  onNavigate,
}: {
  tab: Tab;
  attentionCount?: number;
  onNavigate: (tab: Tab) => void;
}) {
  return (
    <nav className="rail" aria-label="主导航">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`rail-item ${tab === item.id ? 'is-active' : ''}`}
          aria-current={tab === item.id ? 'page' : undefined}
          aria-label={item.label}
          onClick={() => onNavigate(item.id)}
        >
          <span className="rail-icon">
            {item.icon}
            {item.id === 'sessions' && attentionCount > 0 && (
              <span className="nav-badge" aria-label={`${attentionCount} 个会话需要人工介入`}>
                {attentionCount > 99 ? '99+' : attentionCount}
              </span>
            )}
          </span>
          <span className="rail-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function TabBar({
  tab,
  attentionCount = 0,
  onNavigate,
}: {
  tab: Tab;
  attentionCount?: number;
  onNavigate: (tab: Tab) => void;
}) {
  return (
    <nav className="tabbar" aria-label="主导航">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`tab-item ${tab === item.id ? 'is-active' : ''}`}
          aria-current={tab === item.id ? 'page' : undefined}
          aria-label={item.label}
          onClick={() => onNavigate(item.id)}
        >
          <span className="tab-icon">
            {item.icon}
            {item.id === 'sessions' && attentionCount > 0 && (
              <span className="nav-badge" aria-label={`${attentionCount} 个会话需要人工介入`}>
                {attentionCount > 99 ? '99+' : attentionCount}
              </span>
            )}
          </span>
          <span className="tab-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
