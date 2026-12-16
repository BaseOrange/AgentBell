#!/usr/bin/env node
// Development shim: Node >= 23.6 strips TypeScript natively. Published builds
// use the esbuild output instead (see scripts in package.json).
await import('../src/cli.ts');
