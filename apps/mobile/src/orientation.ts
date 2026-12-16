import { invoke } from '@tauri-apps/api/core';
import type { ScreenOrientation } from '@agentbell/protocol';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Applies the app-level orientation preference in the native shell when available. */
export async function applyScreenOrientation(orientation: ScreenOrientation): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('set_screen_orientation', { orientation });
  } catch (error) {
    console.warn('AgentBell: failed to apply screen orientation', error);
  }
}
