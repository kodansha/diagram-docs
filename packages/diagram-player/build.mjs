import { build } from 'esbuild';

const common = { bundle: true, format: 'esm', sourcemap: true, target: 'es2022', logLevel: 'info' };

await Promise.all([
  // Browser bundle: defines <flow-player> and exports mount() for non-Web-Component hosts.
  build({ ...common, entryPoints: ['src/index.ts'], outfile: 'dist/diagram-player.js', platform: 'browser', minify: true }),
  // DOM-free helpers (migrate / validate / icon names) for Node tooling and tests.
  build({ ...common, entryPoints: ['src/node.ts'], outfile: 'dist/node.js', platform: 'neutral' }),
  // CLI. Ajv stays an external runtime dependency so the browser bundle never includes it.
  build({
    ...common, entryPoints: ['src/cli.ts'], outfile: 'dist/cli.js', platform: 'node',
    external: ['ajv'], banner: { js: '#!/usr/bin/env node' },
  }),
]);
