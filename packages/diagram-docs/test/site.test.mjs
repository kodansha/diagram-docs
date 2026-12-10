import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkOutput } from '../src/check.mjs';
import { renderPage, rewriteHref, slugify } from '../src/markdown.mjs';

const ctx = {
  from: 'docs/dev/reservation.md',
  pages: new Map([['docs/dev/README.md', './'], ['docs/dev/reservation.md', 'reservation/'], ['docs/dev/waitlist.md', 'waitlist/']]),
  flowsDir: 'docs/dev/flows',
  repoUrl: 'https://github.com/example/sekitori',
  flowIds: new Map([['reservation', 'reservation.json'], ['seat-race', 'seat-race.json']]),
};

test('anchors follow GitHub, so links written for GitHub keep working', () => {
  assert.equal(slugify('申込と取消'), '申込と取消');
  assert.equal(slugify('申込の受付（API）'), '申込の受付api');
  assert.equal(slugify('`version` と ETag'), 'version-と-etag');
});

test('links: pages use directory URLs, the flows folder becomes the flows page, everything else goes to GitHub', () => {
  assert.equal(rewriteHref('waitlist.md#予約', ctx), 'waitlist/#予約');
  assert.equal(rewriteHref('README.md', ctx), './');
  assert.equal(rewriteHref('flows/', ctx), 'flows/');
  assert.equal(rewriteHref('../decisions.md', ctx), 'https://github.com/example/sekitori/blob/main/docs/decisions.md');
  assert.equal(rewriteHref('../../packages/diagram-player', ctx), 'https://github.com/example/sekitori/blob/main/packages/diagram-player');
  assert.equal(rewriteHref('../../infra/lib/', ctx), 'https://github.com/example/sekitori/tree/main/infra/lib');
  assert.equal(rewriteHref('#見出し', ctx), '#見出し');
  assert.equal(rewriteHref('https://example.com/a.md', ctx), 'https://example.com/a.md');
});

test('images copied with flows use the output path from nested pages', () => {
  const { html } = renderPage('![](../flows/icons/mark.svg) ![](diagram.svg) ![](https://example.com/mark.svg)', {
    ...ctx,
    from: 'docs/dev/guide/features.md',
    root: '../../',
    assetPaths: new Map([['docs/dev/flows/icons/mark.svg', 'flows/icons/mark.svg']]),
  });
  assert.match(html, /src="\.\.\/\.\.\/flows\/icons\/mark\.svg" alt=""/);
  assert.match(html, /src="diagram\.svg"/);
  assert.match(html, /src="https:\/\/example\.com\/mark\.svg"/);
});

test('flow blocks become a player; unknown ids fail the build', () => {
  const { html } = renderPage('# T\n\n```flow\nreservation seat-race\n```\n', ctx);
  assert.match(html, /<flow-player src="flows\/reservation\.json flows\/seat-race\.json" theme="auto" glossary-href="glossary\/#term-">/);
  assert.throws(() => renderPage('```flow\nnope\n```\n', ctx), /知らないフロー id/);
});

test('mermaid blocks stay code; headings feed the title and the table of contents', () => {
  const { html, title, headings } = renderPage('# 題\n\n## 一\n\n### 二\n\n## 一\n\n```mermaid\nflowchart LR\n  a-->b\n```\n', ctx);
  assert.equal(title, '題');
  assert.deepEqual(headings.map(h => h.slug), ['一', '二', '一-1']);
  assert.match(html, /<pre><code class="language-mermaid">flowchart LR\n {2}a--&gt;b\n<\/code><\/pre>/);
  assert.doesNotMatch(html, /class="mermaid"/);
});

test('the output is checked against the static-site output limits', () => {
  assert.deepEqual(checkOutput(['index.html', 'assets/site.css']), []);
  assert.equal(checkOutput(Array.from({ length: 101 }, (_, i) => (i ? `p${i}.html` : 'index.html'))).length, 1);
  assert.ok(checkOutput(['index.html', 'assets/@search.js']).some(i => i.includes('使えない文字')));
  assert.ok(checkOutput(['index.html', 'robots.txt']).some(i => i.includes('上げられません')));
  assert.ok(checkOutput(['about.html']).some(i => i.includes('index.html')));
});

test('front matter, callouts and term links', async () => {
  const { parseFrontMatter } = await import('../src/markdown.mjs');
  assert.deepEqual(parseFrontMatter('---\nkind: 流れ\nterms: [a, b]\ncode:\n  - x.ts\n  - y.ts\n---\n# T\n').meta,
    { kind: '流れ', terms: ['a', 'b'], code: ['x.ts', 'y.ts'] });
  const src = '# T\n\n:::rule 動かさない\n本文\n:::\n\n[ロック](flows/glossary.json#seat-lock) と [コード](../../a.ts)\n';
  const { html, terms } = renderPage(src, { ...ctx, from: 'docs/dev/reservation.md' });
  assert.match(html, /<aside class="callout callout-rule"><p class="callout-kind">決まり<\/p><p class="callout-title">動かさない<\/p>/);
  assert.match(html, /class="term" data-term="seat-lock"/);
  assert.match(html, /class="code-ref"/);
  assert.deepEqual(terms, ['seat-lock']);
  // Unknown kinds stay plain text, so a typo shows up on the page instead of vanishing.
  assert.match(renderPage(':::rul 誤字\nx\n:::\n', ctx).html, /<p>:::rul 誤字/);
});

test('decision blocks become a ladder; the table right after is kept for GitHub but hidden on the site', () => {
  const dctx = { ...ctx, decisionIds: new Map([['admission', 'admission.json']]) };
  const { html } = renderPage('# T\n\n```decision\nadmission\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n| c |\n|---|\n| 3 |\n', dctx);
  assert.match(html, /<decision-player src="flows\/admission\.json"/);
  assert.equal((html.match(/decision-fallback/g) ?? []).length, 1);
  assert.throws(() => renderPage('```decision\nnope\n```\n', dctx), /decision のブロックに知らない id/);
});

test('states blocks become a state machine; a Mermaid diagram right after is kept for GitHub only', () => {
  const sctx = { ...ctx, statesIds: new Map([['reservation-states', 'reservation-states.json']]) };
  const { html } = renderPage('# T\n\n```states\nreservation-states\n```\n\n```mermaid\nstateDiagram-v2\n  a --> b\n```\n\n```mermaid\nflowchart LR\n  x --> y\n```\n', sctx);
  assert.match(html, /<states-player src="flows\/reservation-states\.json"/);
  assert.equal((html.match(/language-mermaid/g) ?? []).length, 1);
  assert.doesNotMatch(html, /stateDiagram/);
  assert.throws(() => renderPage('```states\nnope\n```\n', sctx), /states のブロックに知らない id/);
});

test('links to a step of a flow become step chips; a step that does not exist fails the build', () => {
  const sctx = { ...ctx, flowSteps: new Map([['reservation', 10]]) };
  const { html } = renderPage('# T\n\n保存（[6](flows/reservation.json#step-6)）が先。\n', sctx);
  assert.match(html, /<a href="flows\/#reservation" class="step-link" data-flow="reservation" data-src="flows\/reservation\.json" data-step="6"/);
  assert.throws(() => renderPage('[12](flows/reservation.json#step-12)\n', sctx), /ステップ 12 はありません（1〜10）/);
});

test('a Mermaid diagram right after a decision block is kept for GitHub only', () => {
  const dctx = { ...ctx, decisionIds: new Map([['admission', 'admission.json']]) };
  const { html } = renderPage('# T\n\n```decision\nadmission\n```\n\n```mermaid\nflowchart TD\n  a --> b\n```\n', dctx);
  assert.match(html, /<decision-player src="flows\/admission\.json"/);
  assert.doesNotMatch(html, /mermaid/);
});

test('```flow sequence starts the player in the sequence view', () => {
  const { html } = renderPage('```flow sequence\nreservation\n```\n', ctx);
  assert.match(html, /<flow-player src="flows\/reservation\.json" theme="auto" view="sequence"/);
  assert.doesNotMatch(renderPage('```flow\nreservation\n```\n', ctx).html, /view="sequence"/);
});

test('HTML in Markdown: a few tags GitHub renders pass, anything else stays text, comments go', () => {
  const { html } = renderPage('# T\n\n<details open>\n<summary>答え</summary>\n\n**中身**\n</details>\n\n`<id>` と <domainId> と <script>alert(1)</script> と a<br>b <!-- 消える -->\n\n<div class="x">箱</div>\n', ctx);
  assert.match(html, /<details open>\n<summary>答え<\/summary>/);
  assert.match(html, /<p><strong>中身<\/strong><\/p>\n<\/details>/);
  assert.match(html, /&lt;domainId&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /a<br>b/);
  assert.doesNotMatch(html, /消える/);
  assert.match(html, /<p>&lt;div class=&quot;x&quot;&gt;箱&lt;\/div&gt;<\/p>/);
});

test('links to code follow the configured branch, and stay as written without a repository', () => {
  assert.equal(rewriteHref('../../infra/a.ts', { ...ctx, branch: 'develop' }), 'https://github.com/example/sekitori/blob/develop/infra/a.ts');
  assert.equal(rewriteHref('../../infra/a.ts', { ...ctx, repoUrl: null }), '../../infra/a.ts');
  assert.equal(rewriteHref('flows/', { ...ctx, flowsDir: null }), 'https://github.com/example/sekitori/tree/main/docs/dev/flows');
});

test('an unfinished tag after an allowed one is text, not markup the page could finish', () => {
  const { html } = renderPage('<details>\n<img src=x onerror=alert(1)\n', ctx);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;details&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)/);
  assert.doesNotMatch(renderPage('<details>\n<!-- 閉じない\n', ctx).html, /<details>/);
});
