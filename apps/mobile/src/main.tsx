import React from 'react';
import ReactDOM from 'react-dom/client';
import type { ScreenOrientation } from '@agentbell/protocol';
import App from './App.tsx';
import { applyScreenOrientation } from './orientation.ts';
import './styles.css';

function bootOrientation(): ScreenOrientation {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem('agentbell.orientation') ?? '"system"');
    if (stored === 'system' || stored === 'portrait' || stored === 'landscape') return stored;
  } catch {
    // Fall back to the system orientation when stored preferences are unreadable.
  }
  return 'system';
}

void applyScreenOrientation(bootOrientation());

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
