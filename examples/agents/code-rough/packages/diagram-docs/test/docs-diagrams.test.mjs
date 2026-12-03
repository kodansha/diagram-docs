// The diagrams in docs/dev describe this package. Their examples are run through the real code, so a change to the
// rules that leaves the diagram behind fails here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { classifyHref } from '../src/markdown.mjs';

const flowsDir = 'docs/dev/flows';
const read = name => JSON.parse(readFileSync(new URL(`../../../${flowsDir}/${name}`, import.meta.url), 'utf8'));

test('docs/dev/flows/link-kind.json: every case lands where the diagram says', () => {
  const decision = read('link-kind.json');
  // The site as docs/dev builds it: its pages, and the flows a step link can name.
  const pages = new Map([
    ['docs/dev/README.md', './'], ['docs/dev', './'], ['docs/dev/', './'],
    ['docs/dev/build.md', 'build/'], ['docs/dev/dev-server.md', 'dev-server/'],
    ['docs/dev/site-runtime.md', 'site-runtime/'], ['docs/dev/links.md', 'links/'],
  ]);
  const flowIds = new Map(['build', 'dev', 'browse'].map(id => [id, `${id}.json`]));
  // The kind classifyHref reports, for each rule of the diagram.
  const kindOf = { plain: 'plain', page: 'page', 'flows-dir': 'page', term: 'term', step: 'step', 'no-repo': 'code', code: 'code' };
  for (const c of decision.cases) {
    const { href, from, repoUrl } = c.input;
    const got = classifyHref(href, { from, pages, flowsDir, repoUrl, branch: 'main', flowIds });
    assert.equal(got.href, c.expect.uri, `${c.id}: href`);
    assert.equal(got.kind, kindOf[c.rule], `${c.id}: kind`);
  }
});
