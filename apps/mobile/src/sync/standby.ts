import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './transport.ts';

/** Android is the only platform that ships a background-standby service for now. */
export function supportsBackgroundStandby(): boolean {
  if (!isTauriRuntime() || typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export async function startBackgroundStandby(): Promise<void> {
  if (!supportsBackgroundStandby()) return;
  await invoke('plugin:standby|start');
}

export async function stopBackgroundStandby(): Promise<void> {
  if (!supportsBackgroundStandby()) return;
  await invoke('plugin:standby|stop');
}

export async function isBackgroundStandbyRunning(): Promise<boolean> {
  if (!supportsBackgroundStandby()) return false;
  return invoke<boolean>('plugin:standby|status');
}

/** The keep-awake window flag is an Android-only bridge for now. */
export function supportsScreenAwake(): boolean {
  return supportsBackgroundStandby();
}

export async function setScreenAwake(enabled: boolean): Promise<void> {
  if (!supportsScreenAwake()) return;
  await invoke('plugin:standby|set_keep_awake', { enabled });
}
