import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const bundle = resolve(root, 'packages/dsh-bundle');
const banner = {
  js: 'import { createRequire as __abCreateRequire } from "node:module"; const require = __abCreateRequire(import.meta.url);',
};

await mkdir(resolve(bundle, 'bin'), { recursive: true });

for (const [entry, output] of [
  ['connectors/dsh/src/plugin.ts', 'index.js'],
  ['connectors/dsh/src/cli.ts', 'bin/agentbell-dsh.mjs'],
]) {
  await build({
    entryPoints: [resolve(root, entry)],
    outfile: resolve(bundle, output),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    banner,
    logLevel: 'info',
  });
}

await copyFile(
  resolve(root, 'connectors/dsh/src/client.js'),
  resolve(bundle, 'client.js'),
);
console.log(`Copied browser client -> ${resolve(bundle, 'client.js')}`);
