import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { migrate, validateBundle } from '../dist/node.js';

const cli = (...args) => {
  const r = spawnSync(process.execPath, ['dist/cli.js', 'validate', '--json', ...args], { encoding: 'utf8' });
  return { code: r.status, out: JSON.parse(r.stdout) };
};
const messages = out => out.issues.map(i => `${i.level}:${i.path}:${i.message}`);

test('the bundled example is valid', () => {
  const { code, out } = cli('../../examples/sekitori/docs/dev/flows');
  assert.equal(code, 0);
  assert.equal(out.checked, 17);
  assert.deepEqual(out.issues, []);
});

test('valid fixture passes', () => {
  assert.equal(cli('test/fixtures/valid').code, 0);
});

const failing = {
  'unknown-node': /steps\[0\]\.to:ノード "paymnt" は system\.json にありません/,
  'bad-type': /steps\[0\]\.type:次のどれかにしてください: request \| response \| async \| internal/,
  'internal-mismatch': /steps\[0\]\.type:"internal" は from と to が同じノードのときだけ/,
  'missing-version': /specVersion:specVersion がありません/,
  'future-version': /specVersion:specVersion 99 はこのバージョンの diagram-player では読めません/,
  'missing-system': /system:"\.\.\/nope\/system\.json" が見つかりません/,
  'typo-key': /steps\[0\]\.nots:"nots" は使えないキーです/,
  'bad-system': /nodes\[3\]\.layer:列 "queue" は layers にありません/,
  'duplicate-id': /id:フロー id "ok" が .*a\.json と重複しています/,
};
for (const [name, pattern] of Object.entries(failing)) {
  test(`fails: ${name}`, () => {
    const { code, out } = cli(`test/fixtures/${name}`);
    assert.equal(code, 1);
    assert.ok(messages(out).some(m => pattern.test(m)), `expected ${pattern}, got:\n${messages(out).join('\n')}`);
  });
}

test('unknown icon is a warning, not an error', () => {
  const { out } = cli('test/fixtures/bad-system');
  assert.ok(out.issues.some(i => i.level === 'warning' && i.path === 'nodes[2].icon'));
});

test('validateBundle (used by the browser element) catches the same reference errors', () => {
  const system = JSON.parse(readFileSync('test/fixtures/unknown-node/system.json', 'utf8'));
  const flow = JSON.parse(readFileSync('test/fixtures/unknown-node/flows/flow.json', 'utf8'));
  const issues = validateBundle({ system: migrate(system), flows: [migrate(flow)] });
  assert.equal(issues.filter(i => i.level === 'error').length, 1);
  assert.equal(issues[0].path, 'steps[0].to');
});

test('migrate rejects a missing specVersion', () => {
  assert.throws(() => migrate({ id: 'x' }, 'x.json'), /specVersion がありません/);
});

test('the browser bundle can be imported on a server (SSR) without throwing', async () => {
  const mod = await import('../dist/diagram-player.js');
  assert.equal(typeof mod.mount, 'function');
  assert.equal(typeof mod.fromBundle, 'function');
});

test('groups: unknown group, unknown parent and parent cycles are errors', () => {
  const base = {
    specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }],
    nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0, group: 'nope' }],
    groups: [
      { id: 'g1', label: 'G1', parent: 'g2' },
      { id: 'g2', label: 'G2', parent: 'g1' },
      { id: 'g3', label: 'G3', parent: 'missing' },
    ],
  };
  const flow = { specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'x', type: 'internal', label: 'l' }] };
  const msgs = validateBundle({ system: base, flows: [flow] }).filter(i => i.level === 'error').map(i => i.path);
  assert.ok(msgs.includes('nodes[0].group'), msgs.join());
  assert.ok(msgs.includes('groups[0].parent') && msgs.includes('groups[1].parent'), msgs.join());
  assert.ok(msgs.includes('groups[2].parent'), msgs.join());
});

test('via: any non-empty text is accepted, an empty one is an error', () => {
  const system = { specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }], nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0 }, { id: 'y', label: 'y', layer: 'a', row: 1 }] };
  const flow = via => ({ specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'y', type: 'request', label: 'l', via }] });
  const errors = v => validateBundle({ system, flows: [flow(v)] }).filter(i => i.level === 'error').map(i => i.path);
  assert.deepEqual(errors('aws-api'), []);
  assert.deepEqual(errors('gRPC'), []);
  assert.deepEqual(errors(''), ['steps[0].via']);
});

test('glossary: term references must exist, and term ids must be unique', () => {
  const system = { specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }], nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0, terms: ['known', 'nope'] }] };
  const flow = { specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'x', type: 'internal', label: 'l', terms: ['missing'] }] };
  const glossary = [{ id: 'known', title: 'K', summary: 's' }, { id: 'known', title: 'K2', summary: 's' }];
  const paths = validateBundle({ system, flows: [flow], glossary }).filter(i => i.level === 'error').map(i => i.path);
  assert.deepEqual(paths.sort(), ['nodes[0].terms[1]', 'steps[0].terms[0]', 'terms[1].id'].sort());
  // Without a glossary every reference is reported.
  const none = validateBundle({ system, flows: [flow] }).filter(i => i.level === 'error').map(i => i.path);
  assert.equal(none.length, 3);
});

test('the CLI reads the glossary a system points to', () => {
  const { out } = cli('test/fixtures/glossary');
  const got = out.issues.filter(i => i.level === 'error').map(i => `${i.file.split('/').pop()} ${i.path}`).sort();
  assert.deepEqual(got, ['flow.json steps[0].terms[1]', 'glossary.json terms[0].links[0].url']);
  assert.equal(out.checked, 3); // system, glossary, flow
});

test('icons: an image file (src) works instead of a path, and one of them is required', () => {
  const sys = icons => ({ specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }], nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0, icon: 'img' }], icons });
  const flow = { specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'x', type: 'internal', label: 'l' }] };
  const errors = icons => validateBundle({ system: sys(icons), flows: [flow] }).filter(i => i.level === 'error').map(i => i.path);
  assert.deepEqual(errors({ img: { src: './icons/a.svg' } }), []);
  assert.deepEqual(errors({ img: {} }), ['icons.img']);
});

test('glossary: a malformed terms value is reported, not thrown', () => {
  const system = { specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }], nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0 }] };
  const flow = { specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'x', type: 'internal', label: 'l' }] };
  for (const glossary of [{ id: 'not-an-array' }, [{ id: 'k', title: 'K', summary: 's', links: { url: 'x' } }]]) {
    const errors = validateBundle({ system, flows: [flow], glossary }).filter(i => i.level === 'error');
    assert.ok(errors.length > 0);
  }
});

test('malformed shapes are reported as issues, never thrown', () => {
  const base = { specVersion: 1, name: 't', layers: [{ id: 'a', label: 'A' }], nodes: [{ id: 'x', label: 'x', layer: 'a', row: 0 }] };
  const flow = { specVersion: 1, id: 'f', title: 'f', steps: [{ from: 'x', to: 'x', type: 'internal', label: 'l' }] };
  const cases = [
    { system: { ...base, groups: {} }, flows: [flow] },
    { system: { ...base, icons: { bad: null } }, flows: [flow] },
    { system: { ...base, icons: 'nope' }, flows: [flow] },
    { system: { ...base, nodes: [null, ...base.nodes] }, flows: [flow] },
    { system: base, flows: [{ ...flow, steps: {} }] },
    { system: base, flows: [{ ...flow, steps: [null] }] },
  ];
  for (const bundle of cases) {
    const errors = validateBundle(bundle).filter(i => i.level === 'error');
    assert.ok(errors.length > 0, JSON.stringify(bundle));
  }
});

test('a flow whose steps key is missing is still checked, not skipped', () => {
  const { code, out } = cli('test/fixtures/missing-steps');
  assert.equal(code, 1);
  assert.ok(out.issues.some(i => i.level === 'error' && i.file.endsWith('flow.json')), JSON.stringify(out.issues));
});

const statesFixture = JSON.parse(readFileSync('test/fixtures/states-labels/states.json', 'utf8'));
const cliStates = doc => {
  const dir = mkdtempSync(join(tmpdir(), 'states-fields-'));
  writeFileSync(join(dir, 'states.json'), JSON.stringify(doc));
  return cli(dir);
};

test('states fields and labels: free rows are accepted, an unknown labels key is a warning', () => {
  const ok = cli('test/fixtures/states-labels');
  assert.equal(ok.code, 0, messages(ok.out).join('\n'));
  assert.deepEqual(ok.out.issues.map(i => `${i.level}:${i.path}`), ['warning:labels.notfy']);
});

test('states fields: a standard key inside fields, or an empty heading, is an error', () => {
  const tr = statesFixture.transitions[0];
  const std = cliStates({ ...statesFixture, transitions: [{ ...tr, fields: { ...tr.fields, when: '毎朝' } }] });
  assert.equal(std.code, 1);
  assert.ok(messages(std.out).some(m => m.startsWith('error:transitions[0].fields.when:')), messages(std.out).join('\n'));

  const empty = cliStates({ ...statesFixture, fields: { transition: [{ key: 'by', label: '' }] } });
  assert.equal(empty.code, 1);
});

test('states fields: values no row shows, and rows no item fills, are warnings', () => {
  const doc = structuredClone(statesFixture);
  doc.states[0].fields = { memo: 'メモ' };
  doc.fields.transition.push({ key: 'sla', label: '期限' });
  const { code, out } = cliStates(doc);
  assert.equal(code, 0, messages(out).join('\n'));
  const warnings = out.issues.filter(i => i.level === 'warning').map(i => i.path);
  assert.ok(warnings.includes('states[0].fields.memo'), warnings.join(', '));
  assert.ok(warnings.includes('fields.transition[3].key'), warnings.join(', '));
});

test('states fields: an unknown key under fields is a warning, also in the CLI (not a schema error)', () => {
  const { code, out } = cliStates({ ...statesFixture, fields: { ...statesFixture.fields, transiton: [] } });
  assert.equal(code, 0, messages(out).join('\n'));
  assert.ok(out.issues.some(i => i.level === 'warning' && i.path === 'fields.transiton'), messages(out).join('\n'));
});

test('states fields: a row that shows nothing anywhere is a warning, standard rows and empty lists included', () => {
  const doc = structuredClone(statesFixture);
  doc.transitions[0].fields.approver = [];
  doc.fields.transition.push({ key: 'when' }, { key: 'log', empty: '記録しない' });
  const { code, out } = cliStates(doc);
  assert.equal(code, 0, messages(out).join('\n'));
  const warnings = out.issues.filter(i => i.level === 'warning').map(i => i.path);
  assert.ok(warnings.includes('fields.transition[1].key'), warnings.join(', '));
  assert.ok(warnings.includes('fields.transition[3].key'), warnings.join(', '));
  assert.ok(!warnings.includes('fields.transition[4].key'), 'a row with empty always shows');
  assert.ok(!warnings.includes('fields.transition[0].key'), 'by has a value');
});
