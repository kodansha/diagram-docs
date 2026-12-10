import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { G, Layout } from '../dist/node.js';

// Sample a route path (M / L / Q only) into points.
function sample(d) {
  const nums = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g);
  const pts = [];
  let i = 0, cur = null;
  while (i < nums.length) {
    const c = nums[i++];
    if (c === 'M') { cur = [+nums[i++], +nums[i++]]; pts.push(cur); }
    else if (c === 'L') {
      const n = [+nums[i++], +nums[i++]];
      for (let t = 1; t <= 20; t++) pts.push([cur[0] + (n[0] - cur[0]) * t / 20, cur[1] + (n[1] - cur[1]) * t / 20]);
      cur = n;
    } else if (c === 'Q') {
      const q = [+nums[i++], +nums[i++]], n = [+nums[i++], +nums[i++]];
      for (let t = 1; t <= 10; t++) {
        const u = t / 10, a = (1 - u) ** 2, b = 2 * (1 - u) * u, e = u * u;
        pts.push([a * cur[0] + b * q[0] + e * n[0], a * cur[1] + b * q[1] + e * n[1]]);
      }
      cur = n;
    }
  }
  return pts;
}

// compact: lay out each flow with only the nodes it uses, as the player does by default.
function crossings(dir, compact = false) {
  const out = [];
  const flowDir = readdirSync(dir).includes('flows') ? join(dir, 'flows') : dir;
  for (const file of readdirSync(flowDir).filter(f => f.endsWith('.json') && f !== 'system.json')) {
    const flow = JSON.parse(readFileSync(join(flowDir, file), 'utf8'));
    if (!Array.isArray(flow.steps)) continue;
    const system = JSON.parse(readFileSync(join(flowDir, flow.system), 'utf8'));
    const L = compact ? new Layout(system, flow.steps.flatMap(s => [s.from, s.to])) : new Layout(system);
    for (const s of flow.steps) {
      if (s.from === s.to) continue;
      for (const off of [0, 7]) {
        const pts = sample(L.route(s.from, s.to, off));
        for (const n of system.nodes) {
          if (n.id === s.from || n.id === s.to || !L.has(n.id)) continue;
          const B = L.box(n.id);
          if (pts.some(([x, y]) => x > B.x + 2 && x < B.x + G.NW - 2 && y > B.y + 2 && y < B.y + G.NH - 2)) {
            out.push(`${file}: ${s.from}→${s.to} crosses ${n.id}`);
          }
        }
      }
    }
  }
  return [...new Set(out)];
}

test('routes in the example never pass through another node', () => {
  assert.deepEqual(crossings('../../examples/sekitori/docs/dev/flows'), []);
});

test('compact layouts keep column order, close empty rows and never cross a node', () => {
  assert.deepEqual(crossings('../../examples/sekitori/docs/dev/flows', true), []);
  const layers = ['a', 'b', 'c'].map(id => ({ id, label: id }));
  const nodes = [
    { id: 'x', label: 'x', layer: 'a', row: 1 },
    { id: 'y', label: 'y', layer: 'b', row: 4 },
    { id: 'z', label: 'z', layer: 'c', row: 3 },
  ];
  const L = new Layout({ specVersion: 1, name: 't', layers, nodes }, ['x', 'z']);
  assert.deepEqual(L.layers, ['a', 'c']);
  assert.equal(L.has('y'), false);
  assert.equal(L.maxRow, 1);
  assert.ok(L.box('x').y < L.box('z').y);
  assert.ok(L.W < new Layout({ specVersion: 1, name: 't', layers, nodes }).W);
});

test('routes between far-apart columns never pass through another node', () => {
  // Five columns with every row filled in the middle ones: the router has to use the gaps.
  const nodes = [];
  const layers = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, label: id }));
  for (const l of layers) for (let row = 0; row < 4; row++) nodes.push({ id: `${l.id}${row}`, label: 'x', layer: l.id, row });
  const L = new Layout({ specVersion: 1, name: 't', layers, nodes });
  for (const a of nodes) for (const b of nodes) {
    if (a === b) continue;
    const pts = sample(L.route(a.id, b.id));
    for (const n of nodes) {
      if (n === a || n === b) continue;
      const B = L.box(n.id);
      const hit = pts.find(([x, y]) => x > B.x + 2 && x < B.x + G.NW - 2 && y > B.y + 2 && y < B.y + G.NH - 2);
      assert.equal(hit, undefined, `${a.id}→${b.id} crosses ${n.id}`);
    }
  }
});

test('group boxes wrap their nodes and nested groups, outermost first', () => {
  const layers = ['a', 'b', 'c'].map(id => ({ id, label: id }));
  const system = {
    specVersion: 1, name: 't', layers,
    groups: [{ id: 'outer', label: 'O' }, { id: 'inner', label: 'I', parent: 'outer' }, { id: 'empty', label: 'E' }],
    nodes: [
      { id: 'x', label: 'x', layer: 'a', row: 0, group: 'inner' },
      { id: 'y', label: 'y', layer: 'b', row: 1, group: 'outer' },
      { id: 'z', label: 'z', layer: 'c', row: 0 },
    ],
  };
  const L = new Layout(system);
  const rects = L.groups();
  assert.deepEqual(rects.map(r => r.id), ['outer', 'inner']); // a group with no node is not drawn
  const [outer, inner] = rects;
  const inside = (r, x, y, w, h) => r.x <= x && r.y <= y && r.x + r.w >= x + w && r.y + r.h >= y + h;
  for (const id of ['x', 'y']) { const B = L.box(id); assert.ok(inside(outer, B.x, B.y, G.NW, G.NH), id); }
  assert.ok(inside(outer, inner.x, inner.y, inner.w, inner.h));
  assert.ok(outer.y < inner.y, 'the outer label sits above the inner one');
  const Bz = L.box('z');
  assert.ok(!inside(outer, Bz.x, Bz.y, G.NW, G.NH));
  // A compact layout without x drops the inner box.
  assert.deepEqual(new Layout(system, ['y', 'z']).groups().map(r => r.id), ['outer']);
});

test('same-column detours stay inside the drawing, also in the rightmost and only column', () => {
  const nodes = [0, 1, 2].flatMap(row => [{ id: `l${row}`, label: 'x', layer: 'left', row }, { id: `r${row}`, label: 'x', layer: 'right', row }]);
  for (const layers of [[{ id: 'left', label: 'L' }, { id: 'right', label: 'R' }], [{ id: 'left', label: 'L' }]]) {
    const L = new Layout({ specVersion: 1, name: 't', layers, nodes: nodes.filter(n => layers.some(l => l.id === n.layer)) });
    const ids = layers.length > 1 ? [['r0', 'r2'], ['r2', 'r0'], ['l0', 'l2'], ['l2', 'l0']] : [['l0', 'l2'], ['l2', 'l0']];
    for (const [a, b] of ids) for (const off of [0, 7]) {
      for (const [x] of sample(L.route(a, b, off))) assert.ok(x >= 0 && x <= L.W, `${a}→${b} off=${off} leaves the drawing at x=${x}`);
    }
  }
});

test('wider spacing spreads nodes apart and routes still avoid every node', () => {
  const nodes = [];
  const layers = ['a', 'b', 'c', 'd'].map(id => ({ id, label: id }));
  for (const l of layers) for (let row = 0; row < 3; row++) nodes.push({ id: `${l.id}${row}`, label: 'x', layer: l.id, row });
  const system = { specVersion: 1, name: 't', layers, nodes };
  const base = new Layout(system), wide = new Layout(system, undefined, { colW: G.COLW * 1.6, rowH: G.ROWH * 1.5 });
  assert.ok(wide.W > base.W && wide.H > base.H);
  assert.equal(new Layout(system, undefined, { colW: 10, rowH: 10 }).W, base.W); // never tighter than the default
  for (const a of nodes) for (const b of nodes) {
    if (a === b) continue;
    for (const off of [0, 7]) {
      const pts = sample(wide.route(a.id, b.id, off));
      for (const n of nodes) {
        if (n === a || n === b) continue;
        const B = wide.box(n.id);
        assert.equal(pts.find(([x, y]) => x > B.x + 2 && x < B.x + G.NW - 2 && y > B.y + 2 && y < B.y + G.NH - 2), undefined, `${a.id}→${b.id} crosses ${n.id}`);
      }
    }
  }
});
