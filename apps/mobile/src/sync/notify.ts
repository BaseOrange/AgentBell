import { isTauriRuntime } from './transport.ts';

export interface LocalNotificationCopy {
  title: string;
  body: string;
}

async function tauriNotification(): Promise<typeof import('@tauri-apps/plugin-notification')> {
  return import('@tauri-apps/plugin-notification');
}

/** Reads the current permission without asking the user. */
export async function readNotificationPermission(): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      return await (await tauriNotification()).isPermissionGranted();
    } catch {
      return false;
    }
  }
  if (typeof Notification === 'undefined') return false;
  return Notification.permission === 'granted';
}

/** Asks the operating system once when permission is still undecided. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const notification = await tauriNotification();
      if (await notification.isPermissionGranted()) return true;
      return (await notification.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export async function showLocalNotification(copy: LocalNotificationCopy): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const notification = await tauriNotification();
      notification.sendNotification({ title: copy.title, body: copy.body });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof Notification === 'undefined') return false;
  try {
    if (Notification.permission !== 'granted') return false;
    new Notification(copy.title, { body: copy.body });
    return true;
  } catch {
    return false;
  }
}
