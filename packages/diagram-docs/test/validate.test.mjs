import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const BIN = fileURLToPath(new URL('../bin/diagram-docs.mjs', import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [BIN, 'validate', ...args], { cwd, encoding: 'utf8' });

function project(t, config) {
  const dir = mkdtempSync(join(tmpdir(), 'docs-validate-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'docs', 'flows'), { recursive: true });
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'diagram-docs.config.mjs'), `export default ${JSON.stringify(config)};\n`);
  const system = {
    specVersion: 1, name: 'S', layers: [{ id: 'l', label: 'L' }],
    nodes: [{ id: 'a', label: 'A', layer: 'l', row: 0 }, { id: 'b', label: 'B', layer: 'l', row: 1 }],
  };
  writeFileSync(join(dir, 'docs', 'flows', 'system.json'), JSON.stringify(system));
  return dir;
}

const flow = steps => JSON.stringify({ specVersion: 1, id: 'f', title: 'F', system: './system.json', steps });

test('validate checks the config\'s flowsDir with the player build uses, from any folder below the config', t => {
  const dir = project(t, { title: 'T', sourceDir: 'docs', outDir: 'out', flowsDir: 'docs/flows' });
  writeFileSync(join(dir, 'docs', 'flows', 'f.json'), flow([{ from: 'a', to: 'b', label: 'call', type: 'request' }]));
  const ok = run(join(dir, 'sub'), '--json');
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.deepEqual(JSON.parse(ok.stdout), { checked: 2, errors: 0, warnings: 0, issues: [] });

  writeFileSync(join(dir, 'docs', 'flows', 'f.json'), flow([{ from: 'a', to: 'nowhere', label: 'call', type: 'request' }]));
  const bad = run(dir, '--json');
  assert.equal(bad.status, 1);
  const result = JSON.parse(bad.stdout);
  assert.equal(result.errors > 0, true);
  // Reported relative to where the command ran, as diagram-player does.
  assert.ok(result.issues.every(i => i.file === join('docs', 'flows', 'f.json')), bad.stdout);
});

test('validate takes paths instead of the config, and says what to do when the config has no flowsDir', t => {
  const dir = project(t, { title: 'T', sourceDir: 'docs', outDir: 'out' });
  writeFileSync(join(dir, 'docs', 'flows', 'f.json'), flow([{ from: 'a', to: 'b', label: 'call', type: 'request' }]));
  const none = run(dir);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /flowsDir/);

  const given = run(dir, 'docs/flows');
  assert.equal(given.status, 0, given.stderr || given.stdout);
  assert.match(given.stdout, /2 ファイルを検証: エラー 0 件/);

  // Paths alone are enough: the config is not looked for, so validate works before one is written.
  rmSync(join(dir, 'diagram-docs.config.mjs'));
  const noConfig = run(dir, 'docs/flows');
  assert.equal(noConfig.status, 0, noConfig.stderr || noConfig.stdout);
  assert.match(noConfig.stdout, /2 ファイルを検証: エラー 0 件/);
});
