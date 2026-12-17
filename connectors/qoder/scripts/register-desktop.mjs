#!/usr/bin/env node
/**
 * Register an AgentBell plugin installed by qodercli in Qoder Desktop's v2
 * plugin registry. qodercli 1.0.8 writes installed_plugins.json, while Qoder
 * Desktop 0.6.9 reads installed_plugins_v2.json and enabledPlugins in
 * settings.json; without this bridge the plugin is missing from the desktop
 * plugin page and never loads there.
 */
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const PLUGIN_ID = 'agentbell-qoder@local';
const configDir = process.env.QODER_CONFIG_DIR || join(homedir(), '.qoder');
const pluginsDir = join(configDir, 'plugins');
const cliRegistryPath = join(pluginsDir, 'installed_plugins.json');
const desktopRegistryPath = join(pluginsDir, 'installed_plugins_v2.json');
const settingsPath = join(configDir, 'settings.json');

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

async function writeJsonAtomic(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.agentbell-${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await chmod(tmp, 0o600);
  await rename(tmp, path);
}

const cliRegistry = await readJson(cliRegistryPath);
const installed = cliRegistry?.plugins?.[PLUGIN_ID];
if (!Array.isArray(installed) || installed.length === 0) {
  console.error(`未在 ${cliRegistryPath} 找到 ${PLUGIN_ID}。请先执行 qodercli plugins install ./connectors/qoder/agentbell-qoder。`);
  process.exit(1);
}
const source = installed.find((entry) => entry?.scope === 'user') ?? installed[0];
if (typeof source?.installPath !== 'string' || !source.installPath) {
  console.error('qodercli 注册表里的插件条目缺少 installPath。');
  process.exit(1);
}

const desktopRegistry = await readJson(desktopRegistryPath, { version: 2, plugins: {} });
if (desktopRegistry?.version !== 2 || typeof desktopRegistry.plugins !== 'object' || desktopRegistry.plugins === null || Array.isArray(desktopRegistry.plugins)) {
  console.error(`${desktopRegistryPath} 不是 Qoder Desktop 的 version 2 插件注册表，未写入。`);
  process.exit(1);
}

const entry = {
  scope: 'user',
  installPath: source.installPath,
  ...(source.version ? { version: source.version } : {}),
  ...(source.installedAt ? { installedAt: source.installedAt } : {}),
};
const entries = Array.isArray(desktopRegistry.plugins[PLUGIN_ID]) ? [...desktopRegistry.plugins[PLUGIN_ID]] : [];
const existingIndex = entries.findIndex((item) => item?.scope === 'user');
if (existingIndex >= 0) entries[existingIndex] = entry;
else entries.push(entry);
desktopRegistry.plugins[PLUGIN_ID] = entries;

const settings = await readJson(settingsPath, {});
const enabledPlugins = settings?.enabledPlugins && typeof settings.enabledPlugins === 'object' && !Array.isArray(settings.enabledPlugins)
  ? settings.enabledPlugins
  : {};
enabledPlugins[PLUGIN_ID] = true;
settings.enabledPlugins = enabledPlugins;

await writeJsonAtomic(desktopRegistryPath, desktopRegistry);
await writeJsonAtomic(settingsPath, settings);

console.log(`已在 Qoder Desktop 注册并启用 ${PLUGIN_ID}`);
console.log(`installPath: ${entry.installPath}`);
console.log('在 Qoder 中执行 /plugins reload，或重启 Qoder，让新插件生效。');
