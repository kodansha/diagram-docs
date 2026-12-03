#!/usr/bin/env node
// diagram-docs build | dev — turn a repository's Markdown (and its diagram-player files) into a static site.
import { parseArgs } from 'node:util';
import { findConfig, loadConfig } from '../src/config.mjs';

const HELP = `diagram-docs <command> [options]

  build   設定の outDir にサイトを書き出し、出力の制約を満たすか確かめる
  dev     手元で開き、元の Markdown や図を保存するたびに作り直してブラウザを読み直す

  --config <file>  設定ファイル（既定: このフォルダか上のフォルダの diagram-docs.config.mjs）
  --out <dir>      書き出す先を変える（build のみ）
  --port <n>       dev のポート（既定: 設定の devPort、なければ 4400）
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { config: { type: 'string' }, out: { type: 'string' }, port: { type: 'string' }, dev: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
});
const [command] = positionals;
if (values.help || !command) { process.stdout.write(HELP); process.exit(command || values.help ? 0 : 1); }

try {
  const file = findConfig(process.cwd(), values.config);
  if (command === 'build') {
    const { runBuild } = await import('../src/run.mjs');
    const ok = runBuild({ site: await loadConfig(file), outDir: values.out, dev: values.dev });
    process.exit(ok ? 0 : 1);
  } else if (command === 'dev') {
    const { serve } = await import('../src/dev.mjs');
    const site = await loadConfig(file);
    serve({ configFile: file, site, port: Number(values.port ?? process.env.PORT ?? site.devPort) });
  } else {
    process.stderr.write(`知らないコマンドです: ${command}\n\n${HELP}`);
    process.exit(1);
  }
} catch (e) {
  console.error(`× ${e.message}`);
  process.exit(1);
}
