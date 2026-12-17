import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const outfile = resolve(root, 'connectors/qoder/agentbell-qoder/bin/agentbell-qoder.mjs');

mkdirSync(dirname(outfile), { recursive: true });

await build({
  entryPoints: [resolve(root, 'connectors/qoder/src/cli.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  banner: {
    js: 'import { createRequire as __abCreateRequire } from "node:module"; const require = __abCreateRequire(import.meta.url);',
  },
  logLevel: 'info',
});

chmodSync(outfile, 0o755);
console.log(`Built Qoder plugin CLI -> ${outfile}`);
