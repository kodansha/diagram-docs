// `diagram-docs dev`: build, serve the site locally and rebuild + reload the browser when a source changes.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(PKG, 'bin', 'diagram-docs.mjs');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
};

/** @param {{ configFile: string, site: import('./config.mjs').SiteConfig, port: number }} opts */
export function serve({ configFile, site, port }) {
  // Its own folder outside the repository, so `build` (which writes site.outDir) can run alongside, and the
  // repository needs no ignore rule for it.
  const out = join(tmpdir(), `diagram-docs-dev-${createHash('sha1').update(configFile).digest('hex').slice(0, 8)}`);
  const clients = new Set();

  // A fresh process per build, so changes to the config apply too.
  function rebuild(reason) {
    const r = spawnSync(process.execPath, [BIN, 'build', '--dev', '--out', out, '--config', configFile], { encoding: 'utf8', cwd: site.root });
    process.stdout.write(r.stderr);
    if (r.status !== 0) return; // keep serving the last good build; the error above is what needs fixing
    console.log(`${new Date().toLocaleTimeString()} ${r.stdout.trim()}${reason ? `（${reason}）` : ''}`);
    for (const res of clients) res.write('data: reload\n\n');
  }
  rebuild();

  // Sources: the Markdown and diagrams, this package's frame, the player. Changes arrive in bursts (editors save
  // twice), so wait a moment.
  let timer;
  const later = what => { clearTimeout(timer); timer = setTimeout(() => rebuild(what), 120); };
  const dirs = [resolve(site.root, site.sourceDir), join(PKG, 'src'), join(PKG, 'assets')];
  if (site.flowsDir) dirs.push(resolve(site.root, site.flowsDir));
  try { dirs.push(dirname(createRequire(import.meta.url).resolve('@kodansha/diagram-player'))); } catch { /* not built yet: build reports it */ }
  for (const dir of new Set(dirs)) {
    if (existsSync(dir)) watch(dir, { recursive: true }, (_, file) => later(join(basename(dir), file ?? '')));
  }
  // The config: watch its folder rather than the file, since editors replace the file on save.
  watch(dirname(configFile), (_, file) => { if (file === basename(configFile)) later(basename(configFile)); });

  createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    // Match static hosting: directory URLs need a slash for their relative references.
    if (path && !path.endsWith('/') && existsSync(join(out, path)) && statSync(join(out, path)).isDirectory()) {
      res.writeHead(302, { Location: `${url.pathname}/${url.search}` });
      res.end();
      return;
    }
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const file = join(out, path);
    if (!file.startsWith(out) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('見つかりません');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(res);
  }).listen(port, '127.0.0.1', () => {
    console.log(`http://localhost:${port}/ で開けます（Ctrl+C で止める）`);
  });
}
