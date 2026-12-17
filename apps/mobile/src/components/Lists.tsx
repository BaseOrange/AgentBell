import type { ReactNode } from 'react';
import { IconFocus, IconSettings } from '../icons.tsx';

export type Tab = 'focus' | 'settings';

const ITEMS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'focus', label: '关注', icon: <IconFocus /> },
  { id: 'settings', label: '设置', icon: <IconSettings /> },
];

export function Rail({
  tab,
  onNavigate,
}: {
  tab: Tab;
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
          <span className="rail-icon">{item.icon}</span>
          <span className="rail-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function TabBar({
  tab,
  onNavigate,
}: {
  tab: Tab;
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
          <span className="tab-icon">{item.icon}</span>
          <span className="tab-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
