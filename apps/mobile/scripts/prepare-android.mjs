#!/usr/bin/env node
/**
 * Keep the ignored, generated Android project in sync with the permissions
 * AgentBell needs. Runs from `beforeBuildCommand`; a no-op when `gen/android`
 * has not been initialized yet.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const manifestPath = resolve(here, '../src-tauri/gen/android/app/src/main/AndroidManifest.xml');

if (!existsSync(manifestPath)) {
  process.exit(0);
}

let manifest = readFileSync(manifestPath, 'utf8');
let changed = false;

function ensureLine(line, anchor) {
  if (manifest.includes(line)) return;
  if (anchor && manifest.includes(anchor)) {
    manifest = manifest.replace(anchor, `${anchor}\n    ${line}`);
  } else {
    manifest = manifest.replace('</manifest>', `    ${line}\n</manifest>`);
  }
  changed = true;
}

ensureLine('<uses-permission android:name="android.permission.INTERNET" />');
ensureLine(
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-permission android:name="android.permission.INTERNET" />',
);
ensureLine(
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
);
ensureLine('<uses-feature android:name="android.hardware.camera" android:required="false" />');

if (changed) {
  writeFileSync(manifestPath, manifest, 'utf8');
  console.log('AgentBell: Android manifest permissions updated.');
}
