// README の画像と動画を撮るための土台。見本の資料サイト（examples/sekitori）を一時フォルダに書き出して手元で出し、Chrome を立てる。
import { createReadStream, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repo = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(join(repo, 'packages/diagram-docs/package.json'));

export async function openExampleSite({ args = [] } = {}) {
  const { chromium } = require('playwright-core');
  const { build } = await import(join(repo, 'packages/diagram-docs/src/build.mjs'));
  const { loadConfig } = await import(join(repo, 'packages/diagram-docs/src/config.mjs'));
  const work = mkdtempSync(join(tmpdir(), 'readme-media-'));
  const siteDir = join(work, 'site');
  const types = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(siteDir, path.slice(1));
    if (!file.startsWith(siteDir)) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).on('error', () => res.writeHead(404).end()).pipe(res);
  });
  const cleanup = () => { server.close(); rmSync(work, { recursive: true, force: true }); };
  let browser;
  // 書き出しや Chrome の起動に失敗しても、サーバーと一時フォルダを残さない（サーバーが残るとスクリプトが終わらない）。
  try {
    build({ site: await loadConfig(join(repo, 'diagram-docs.config.mjs')), outDir: siteDir });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ args, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) });
  } catch (e) {
    cleanup();
    throw e;
  }
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    browser,
    work,
    async close() {
      await browser.close();
      cleanup();
    },
  };
}

// スクロールしたとき、固定のヘッダーが図の上にかぶったり本文が透けたりしないようにする。
export const staticHeader = '.top { position: static !important }';
