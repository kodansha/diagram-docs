import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, excludeMatcher } from '../src/build.mjs';
import { checkOutput } from '../src/check.mjs';
import { normalizeConfig } from '../src/config.mjs';

test('failed builds preserve the last successful output; a successful build replaces it', t => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-build-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'source'));
  mkdirSync(join(dir, 'flows'));
  const page = join(dir, 'source', 'README.md');
  const out = join(dir, 'out');
  const config = normalizeConfig({ title: 'Test docs', sourceDir: 'source', flowsDir: 'flows', outDir: 'out' }, dir);
  writeFileSync(page, '# Last good site\n');
  build({ site: config });
  const lastGood = readFileSync(join(out, 'index.html'), 'utf8');
  writeFileSync(join(out, 'obsolete.html'), 'old');
  const unchanged = () => {
    assert.equal(readFileSync(join(out, 'index.html'), 'utf8'), lastGood);
    assert.equal(readFileSync(join(out, 'obsolete.html'), 'utf8'), 'old');
    assert.deepEqual(readdirSync(dir).sort(), ['flows', 'out', 'source']);
  };

  writeFileSync(join(dir, 'flows', 'broken.json'), '{');
  assert.throws(() => build({ site: config }), SyntaxError);
  unchanged();
  rmSync(join(dir, 'flows', 'broken.json'));

  writeFileSync(page, '# Invalid flow\n\n```flow\nunknown\n```\n');
  assert.throws(() => build({ site: config }), /知らないフロー id/);
  unchanged();

  // Fail output validation after pages and assets have been generated.
  writeFileSync(page, '# New site\n');
  writeFileSync(join(dir, 'flows', 'bad@name.svg'), '<svg/>');
  assert.throws(() => build({ site: config, validateOutput: files => {
    assert.ok(checkOutput(files).length);
    throw new Error('output validation failed');
  } }), /output validation failed/);
  unchanged();
  rmSync(join(dir, 'flows', 'bad@name.svg'));

  const written = build({ site: config });
  assert.deepEqual(checkOutput(written), []);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /New site/);
  assert.ok(!readdirSync(out).includes('obsolete.html'));
  assert.deepEqual(readdirSync(dir).sort(), ['flows', 'out', 'source']);
});

test('a repository without a README or diagrams still gets a site: pages by file name, a generated top page', t => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-plain-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs', 'b-search.md'), '# 検索\n\n<details>\n<summary>Q1. 答えは？</summary>\n\nこれ\n</details>\n\n[コード](../src/a.ts)\n');
  writeFileSync(join(dir, 'docs', 'a-deploy.md'), '# デプロイ\n\n```mermaid\nflowchart LR\n  a-->b\n```\n');
  const site = normalizeConfig({ title: 'セキトリ 開発資料', sourceDir: 'docs', outDir: 'site', repoUrl: 'https://github.com/example/sekitori', branch: 'develop' }, dir);
  const written = build({ site });
  assert.deepEqual(checkOutput(written), []);
  assert.ok(!written.some(f => f.startsWith('flows') || f.startsWith('glossary/') || f === 'assets/diagram-player.js'));
  assert.ok(!written.some(f => f.includes('mermaid')));
  const index = readFileSync(join(dir, 'site', 'index.html'), 'utf8');
  assert.match(index, /<title>セキトリ 開発資料<\/title>/);
  assert.ok(index.indexOf('a-deploy/') < index.indexOf('b-search/'));
  assert.doesNotMatch(index, /class="brand-mark"/); // no logo configured
  const page = readFileSync(join(dir, 'site', 'b-search', 'index.html'), 'utf8');
  assert.match(page, /<details>\n<summary>Q1\. 答えは？<\/summary>/);
  assert.match(page, /https:\/\/github\.com\/example\/sekitori\/blob\/develop\/src\/a\.ts/);
  assert.match(page, /https:\/\/github\.com\/example\/sekitori\/blob\/develop\/docs\/b-search\.md/); // the page's source
  // The search index: every page, its text by heading, without tags.
  assert.ok(written.includes('assets/search.json'));
  const search = JSON.parse(readFileSync(join(dir, 'site', 'assets', 'search.json'), 'utf8'));
  const b = search.pages.find(p => p.u === 'b-search/');
  assert.equal(b.t, '検索');
  assert.match(b.s[0].x, /Q1\. 答えは？ これ/);
  assert.doesNotMatch(JSON.stringify(search), /<summary>|<a /);
});

test('the config: required keys, defaults, a root away from the config file', () => {
  assert.throws(() => normalizeConfig({ title: 'x' }, '/repo'), /sourceDir, outDir/);
  const c = normalizeConfig({ title: 't', sourceDir: 'docs', outDir: 'out', root: '..' }, '/repo/tools');
  assert.equal(c.root, '/repo');
  assert.equal(c.branch, 'main');
  assert.equal(c.groups[0], 'はじめに');
  assert.equal(c.flowsPage.group, '流れ');
  assert.throws(() => normalizeConfig({ title: 't', sourceDir: 'd', outDir: 'o', groups: ['A'], flowsPage: { group: 'B' } }, '/r'), /groups にありません/);
});

test('foldable headings: an object in groups folds its own pages and the groups under it', t => {
  // Config: the names pages are filed under come out flat, in menu order; a bad entry or a name twice stops the build.
  const raw = { title: 'T', sourceDir: 'docs', outDir: 'site', groups: [{ name: 'はじめに' }, { name: 'デモ', open: false, groups: ['構成', '流れ'] }, '参照'] };
  const c = normalizeConfig(raw, '/r');
  assert.deepEqual(c.groups, ['はじめに', 'デモ', '構成', '流れ', '参照']);
  assert.deepEqual(c.menu.map(m => [m.name, m.fold, m.open]), [['はじめに', true, true], ['デモ', true, false], ['参照', false, true]]);
  assert.throws(() => normalizeConfig({ ...raw, groups: [{ groups: ['A'] }] }, '/r'), /groups には見出しの名前か/);
  assert.throws(() => normalizeConfig({ ...raw, groups: [{ name: 'A', open: 'yes' }] }, '/r'), /groups には見出しの名前か/);
  assert.throws(() => normalizeConfig({ ...raw, groups: ['A', { name: 'B', groups: ['A'] }] }, '/r'), /「A」が 2 回/);

  const dir = mkdtempSync(join(tmpdir(), 'docs-sections-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (f, text) => { mkdirSync(join(dir, 'docs', f, '..'), { recursive: true }); writeFileSync(join(dir, 'docs', f), text); };
  put('README.md', '---\nkind: はじめに\n---\n\n# 案内\n\n[始める](start.md) [デモ](demo.md) [構成](arch.md) [流れ](flow.md) [用語](terms.md)\n');
  put('start.md', '---\nkind: はじめに\n---\n\n# 始める\n');
  put('demo.md', '---\nkind: デモ\n---\n\n# デモについて\n');
  put('arch.md', '---\nkind: 構成\n---\n\n# 構成\n');
  put('flow.md', '---\nkind: 流れ\n---\n\n# 流れ\n');
  put('terms.md', '---\nkind: 参照\n---\n\n# 用語\n');
  build({ site: normalizeConfig(raw, dir) });
  const menuOf = rel => { const html = readFileSync(join(dir, 'site', rel), 'utf8'); return html.slice(html.indexOf('class="side"'), html.indexOf('</nav>', html.indexOf('class="side"'))); };
  const section = (menu, name) => new RegExp(`<p class="side-group side-section side-row"><span class="side-section-name">${name}</span><button class="side-toggle" type="button" aria-expanded="(true|false)" aria-controls="(side:branch-\\d+)"[^>]*></button></p><div class="side-children side-group-children side-section-children" id="\\2"( data-folded)?>(.*?)</div>`).exec(menu);
  const top = menuOf('index.html');
  // はじめに: its own pages right under it, no second heading; open by default.
  const intro = section(top, 'はじめに');
  assert.ok(intro, 'はじめに is a foldable heading');
  assert.equal(intro[1], 'true');
  assert.equal(intro[3], undefined);
  assert.match(intro[4], /^<ul>.*start\/.*<\/ul>$/);
  // デモ: its own page first, then its groups with their headings; closed as configured …
  const demo = section(top, 'デモ');
  assert.equal(demo[1], 'false');
  assert.equal(demo[3], ' data-folded');
  assert.match(demo[4], /^<ul>.*demo\/.*<\/ul><p class="side-group">構成<\/p><ul>.*arch\/.*<\/ul><p class="side-group">流れ<\/p><ul>.*flow\/.*<\/ul>$/);
  // … but open on a page inside it.
  assert.equal(section(menuOf('flow/index.html'), 'デモ')[1], 'true');
  // A plain group stays as before.
  assert.match(top, /<p class="side-group">参照<\/p><ul>/);
});

test('brand colors: one to three CSS colors, always handed to the page as three', () => {
  const base = { title: 't', sourceDir: 'd', outDir: 'o' };
  assert.equal(normalizeConfig(base, '/r').brandColors, null);
  assert.deepEqual(normalizeConfig({ ...base, brandColors: '#C2410C' }, '/r').brandColors, ['#C2410C', '#C2410C', '#C2410C']);
  assert.deepEqual(normalizeConfig({ ...base, brandColors: ['#0EA5E9', 'rgb(13 148 136)'] }, '/r').brandColors, ['#0EA5E9', 'rgb(13 148 136)', 'rgb(13 148 136)']);
  assert.throws(() => normalizeConfig({ ...base, brandColors: [] }, '/r'), /brandColors/);
  assert.throws(() => normalizeConfig({ ...base, brandColors: ['a', 'b', 'c', 'd'] }, '/r'), /brandColors/);
  assert.throws(() => normalizeConfig({ ...base, brandColors: ['red;}</style><script>'] }, '/r'), /brandColors/);
});

test('index.md is the top page when there is no README; both at once stop the build', t => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-index-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs', 'index.md'), '# はじめに\n\n[検索](search.md)\n');
  writeFileSync(join(dir, 'docs', 'search.md'), '# 検索\n');
  writeFileSync(join(dir, 'docs', 'about.md'), '# このサイト\n');
  const site = normalizeConfig({ title: 'T', sourceDir: 'docs', outDir: 'site' }, dir);
  const written = build({ site });
  assert.equal(written.filter(f => f === 'index.html').length, 1);
  const index = readFileSync(join(dir, 'site', 'index.html'), 'utf8');
  assert.match(index, /<h1[^>]*>はじめに<\/h1>/);
  const menu = index.slice(index.indexOf('class="side"'), index.indexOf('</nav>', index.indexOf('class="side"')));
  assert.ok(menu.indexOf('search/') < menu.indexOf('about/')); // linked first, then the rest
  writeFileSync(join(dir, 'docs', 'README.md'), '# 説明\n');
  assert.throws(() => build({ site }), /README\.md と index\.md/);
});

test('subfolders: URLs follow the folders, a README files its folder, links resolve from any depth, exclude leaves some out', t => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-folders-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (rel, text) => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
  // Links elsewhere, even with a broken %-escape, don't stop the page order.
  // A link to a folder, as on GitHub, brings its README's pages into the menu order.
  // Reference-style and <…> links count the same as inline ones.
  put('docs/README.md', '# トップ\n\n- [ナレッジ][k]\n- [API](dev/api.md)\n- [外](https://example.com/100%.md)\n- [壊れ](bad%zz.md)\n\n[k]: knowledge/\n');
  // A file whose name starts with "." is a page, as before; a link to nothing is left alone.
  put('docs/.guide.md', '# 隠し\n');
  symlinkSync(join(dir, 'docs', 'missing.txt'), join(dir, 'docs', 'ignored.txt'));
  symlinkSync(join(dir, 'docs', 'missing.md'), join(dir, 'docs', 'gone.md'));
  put('docs/knowledge/README.md', '---\nkind: 議事録\n---\n\n# ナレッジ\n\n- [後](<meetings/b.md>)\n- [先](meetings/a.md)\n');
  put('docs/knowledge/meetings/a.md', '# 会議 A\n\n[API](../../dev/api.md) [ナレッジへ](../) [トップへ](../../)\n');
  // Markdown left in the configured outDir is not a page, even when a build writes elsewhere (dev, --out).
  put('docs/built/old.md', '# 古い出力\n');
  put('docs/knowledge/meetings/b.md', '# 会議 B\n');
  put('docs/knowledge/meetings/c.md', '---\nkind: 参照\n---\n\n# 会議 C\n');
  put('docs/guide/README.md', '---\nkind: 参照\n---\n\n# ガイド\n');
  put('docs/guide/x.md', '# 手引き\n');
  // A folder with only its README so far, filed under a group of its own.
  put('docs/notes/README.md', '---\nkind: 調査\n---\n\n# 調べもの\n');
  put('docs/dev/api.md', '# API\n\n[会議 A](../knowledge/meetings/a.md) [用語](../flows/glossary.json#t) [手順](../flows/f.json#step-1)\n\n```flow\nf\n```\n\n## Side branch 1\n');
  // The flows folder sits inside sourceDir; its README is not a page.
  put('docs/flows/README.md', '# 図のメモ\n');
  put('docs/flows/glossary.json', JSON.stringify({ terms: [{ id: 't', title: '用語', summary: '説明' }] }));
  put('docs/flows/f.json', JSON.stringify({ id: 'f', system: 'system.json', title: '流れ', steps: [{ from: 'a', to: 'b', type: 'request', label: '送る' }] }));
  // Left out by exclude: a folder, and files by name at any depth.
  put('docs/drafts/idea.md', '# 下書き\n');
  put('docs/knowledge/meetings/_memo.md', '# メモ\n');
  // Links to folders are not followed: one outside sourceDir, one back up to it (a loop).
  put('outside/secret.md', '# 外\n');
  symlinkSync(join(dir, 'outside'), join(dir, 'docs', 'linked'), 'dir');
  symlinkSync(join(dir, 'docs'), join(dir, 'docs', 'knowledge', 'loop'), 'dir');
  const config = extra => normalizeConfig({ title: 'T', sourceDir: 'docs', flowsDir: 'docs/flows', outDir: 'site', groups: ['はじめに', '議事録', '調査', '参照'], ...extra }, dir);
  const site = config({ exclude: ['drafts/', '**/_*.md'] });
  assert.ok(!build({ site: config({ outDir: 'docs/built' }), outDir: 'elsewhere' }).some(f => f.startsWith('built/')), 'the configured outDir is not read');
  const written = build({ site });
  assert.deepEqual(checkOutput(written), []);
  for (const f of ['index.html', 'knowledge/index.html', 'knowledge/meetings/a/index.html', 'dev/api/index.html']) assert.ok(written.includes(f), f);
  assert.ok(!written.some(f => f.endsWith('.html') && !f.endsWith('index.html')), 'no x.html redirects unless htmlRedirects');
  assert.ok(!written.some(f => f.startsWith('flows/README') || f.startsWith('docs/')), 'the flows folder is not read for pages');
  assert.ok(!written.some(f => f.startsWith('drafts/') || f.includes('_memo')), 'exclude leaves them out');
  assert.ok(!written.some(f => f.startsWith('linked/') || f.includes('/loop/')), 'folder links are not followed');
  assert.ok(written.includes('.guide/index.html'), 'a dot file is still a page');
  assert.ok(!written.some(f => f.startsWith('gone')), 'a link to nothing is not a page');
  // Without exclude they are pages; `*/` keeps only the pages directly in sourceDir, as before folders were read.
  assert.ok(build({ site: config({}) }).includes('drafts/idea/index.html'));
  const flat = build({ site: config({ exclude: ['*/'] }) });
  assert.deepEqual(flat.filter(f => f.endsWith('index.html')).sort(), ['.guide/index.html', 'flows/index.html', 'glossary/index.html', 'index.html']);
  build({ site });

  const page = rel => readFileSync(join(dir, 'site', rel), 'utf8');
  const menuOf = html => html.slice(html.indexOf('class="side"'), html.indexOf('</nav>', html.indexOf('class="side"')));
  const menu = menuOf(page('index.html'));
  // Order: the top README's links, a folder README's links in place, then the rest. Groups: own kind, else the folder's.
  const at = s => menu.indexOf(s);
  assert.ok(at('knowledge/"') < at('>議事録<') && at('>議事録<') < at('meetings/b/') && at('meetings/b/') < at('meetings/a/'));
  assert.ok(at('>参照<') < at('dev/api/') && at('dev/api/') < at('meetings/c/'));
  assert.ok(at('meetings/a/') < at('>参照<'));
  // The menu nests a folder's pages under its top page (meetings/ has none, so knowledge/ holds them) and folds them
  // away unless the current page is among them. A page filed under another group (c: 参照) stays flat there.
  // 議事録 holds only knowledge/ and its pages, so the heading itself goes to knowledge/ and folds them.
  const branch = html => /<p class="side-group side-row"><a href="[^"]*knowledge\/"[^>]*>議事録<\/a><button class="side-toggle" type="button" aria-expanded="(true|false)" aria-controls="(side:branch-\d+)"[^>]*><\/button><\/p><ul class="side-children side-group-children" id="\2"( data-folded)?>(.*?)<\/ul>/.exec(html);
  const atTop = branch(menu);
  assert.ok(atTop, 'the 議事録 heading is knowledge/ and its toggle');
  assert.doesNotMatch(menu, />ナレッジ</, 'the folder page is the heading, not an item');
  // 参照 holds more than one item, so its heading stays and guide/ is a branch among them.
  assert.match(menu, /<p class="side-group">参照<\/p><ul>/);
  assert.match(menu, /<li class="side-branch"><div class="side-row"><a href="[^"]*guide\/"[^>]*>ガイド<\/a><button class="side-toggle" type="button" aria-expanded="false"/);
  assert.equal(menu.match(/class="side-toggle"/g).length, 2, 'no other branches');
  // 調査 holds only notes/ with no pages under it yet: the heading is the link, with nothing to fold.
  assert.match(menu, /<p class="side-group side-row"><a href="[^"]*notes\/">調査<\/a><\/p>/);
  assert.doesNotMatch(menu, />調べもの</);
  assert.equal(atTop[1], 'false');
  assert.equal(atTop[3], ' data-folded');
  // Folding needs the script, so the page marks <html> before the menu; without it nothing is hidden.
  assert.match(page('index.html'), /<script>document\.documentElement\.classList\.add\("js"\)<\/script>/);
  assert.doesNotMatch(menu, / hidden/);
  assert.match(atTop[4], /meetings\/b\/.*meetings\/a\//);
  assert.doesNotMatch(atTop[4], /meetings\/c\//);
  const inside = branch(menuOf(page('knowledge/meetings/a/index.html')));
  assert.equal(inside[1], 'true');
  assert.equal(inside[3], undefined);
  assert.match(inside[4], /aria-current="page">会議 A/);
  const folderPage = menuOf(page('knowledge/index.html'));
  assert.equal(branch(folderPage)[1], 'true', 'the folder page itself shows its pages');
  assert.match(folderPage, /<a href="[^"]*knowledge\/" aria-current="page">議事録<\/a>/);

  // A folder's top page is the page itself, not a redirect.
  const folderTop = page('knowledge/index.html');
  assert.match(folderTop, /<h1>ナレッジ<\/h1>/);
  assert.doesNotMatch(folderTop, /ページを移動しました/);
  assert.match(folderTop, /href="\.\.\/assets\/site\.css"/);

  const a = page('knowledge/meetings/a/index.html');
  assert.match(a, /href="\.\.\/\.\.\/\.\.\/assets\/site\.css"/);
  assert.match(a, /href="\.\.\/\.\.\/\.\.\/dev\/api\/"/);
  assert.match(a, /<a href="\.\.\/\.\.\/\.\.\/knowledge\/">ナレッジへ<\/a>/);
  assert.match(a, /<a href="\.\.\/\.\.\/\.\.\/\.\/">トップへ<\/a>/);
  assert.match(menuOf(a), /href="\.\.\/\.\.\/\.\.\/knowledge\/meetings\/b\/"/);
  const api = page('dev/api/index.html');
  // A heading can't take a menu branch's id: `## Side branch 1` is side-branch-1, the menu's are side:branch-N.
  assert.equal(api.match(/id="side-branch-1"/g)?.length, 1);
  assert.match(api, /<h2 id="side-branch-1">/);
  assert.match(api, /id="side:branch-1"/);
  assert.match(api, /href="\.\.\/\.\.\/knowledge\/meetings\/a\/"/);
  assert.match(api, /href="\.\.\/\.\.\/glossary\/#term-t"/);
  assert.match(api, /data-src="\.\.\/\.\.\/flows\/f\.json"/);
  assert.match(api, /<flow-player src="\.\.\/\.\.\/flows\/f\.json"/);
  // htmlRedirects: each x.html moves on to x/, from any depth; a folder's top page needs none.
  const redirected = build({ site: config({ exclude: ['drafts/', '**/_*.md'], htmlRedirects: true }) });
  assert.match(page('knowledge/meetings/a.html'), /new URL\("a\/"/);
  assert.ok(redirected.includes('flows.html') && redirected.includes('glossary.html'));
  assert.ok(!redirected.includes('knowledge.html'), 'a folder top page needs no redirect');
  assert.equal(redirected.length - written.length, redirected.filter(f => f.endsWith('.html') && !f.endsWith('index.html')).length);
  build({ site });

  put('docs/knowledge.md', '# 同じ場所\n');
  assert.throws(() => build({ site }), /docs\/knowledge\.md と docs\/knowledge\/README\.md がどちらも knowledge\/index\.html/);
  rmSync(join(dir, 'docs/knowledge.md'));
  put('docs/knowledge/index.md', '# もう一つ\n');
  assert.throws(() => build({ site }), /docs\/knowledge: README\.md と index\.md/);
  rmSync(join(dir, 'docs/knowledge/index.md'));
  // Pages that would land on the generated glossary or flows page.
  put('docs/glossary/README.md', '# 用語\n');
  assert.throws(() => build({ site }), /docs\/glossary\/README\.md は glossary\/index\.html になり、自動で作る用語集のページと重なります/);
  rmSync(join(dir, 'docs/glossary'), { recursive: true });
  put('docs/flows.md', '# 流れ\n');
  assert.throws(() => build({ site }), /docs\/flows\.md は flows\/index\.html になり、自動で作る「すべての流れを再生」のページと重なります/);
  rmSync(join(dir, 'docs/flows.md'));
  // With htmlRedirects, a file can't also be a folder: a.md writes the redirect a.html. Without them, both fit.
  const withRedirects = config({ exclude: ['drafts/', '**/_*.md'], htmlRedirects: true });
  put('docs/a.md', '# A\n');
  put('docs/a.html/b.md', '# B\n');
  assert.ok(build({ site }).includes('a.html/b/index.html'));
  assert.throws(() => build({ site: withRedirects }), /docs\/a\.html\/b\.md の a\.html\/b\/index\.html と、docs\/a\.md の a\.html が重なります/);
  // …nor a generated page's redirect (flows.html) a folder.
  rmSync(join(dir, 'docs/a.html'), { recursive: true });
  put('docs/flows.html/x.md', '# X\n');
  assert.throws(() => build({ site: withRedirects }), /flows\.html\/x\/index\.html と、自動で作る「すべての流れを再生」のページ の flows\.html が重なります/);
  rmSync(join(dir, 'docs/flows.html'), { recursive: true });
  // …nor a file diagram-docs copies: its own assets, and the flows folder's files.
  put('docs/assets/site.css/x.md', '# X\n');
  assert.throws(() => build({ site }), /docs\/assets\/site\.css\/x\.md の assets\/site\.css\/x\/index\.html と、diagram-docs が書き出すファイル の assets\/site\.css が重なります/);
  rmSync(join(dir, 'docs/assets'), { recursive: true });
  put('pages/README.md', '# 別のサイト\n');
  put('pages/flows/glossary.json/x.md', '# X\n');
  const apart = normalizeConfig({ title: 'T', sourceDir: 'pages', flowsDir: 'docs/flows', outDir: 'site2' }, dir);
  assert.throws(() => build({ site: apart }), /pages\/flows\/glossary\.json\/x\.md の flows\/glossary\.json\/x\/index\.html と、docs\/flows\/glossary\.json の flows\/glossary\.json が重なります/);
});

test('exclude patterns: * stays in a folder, ** crosses folders, a trailing / is a folder only, paths start at sourceDir', () => {
  const m = excludeMatcher(['drafts/', 'adr/**', '**/_*.md', 'notes.md', './old/*.md', 'a?.md']);
  assert.ok(m('drafts', true) && !m('drafts', false) && !m('x/drafts', true));
  assert.ok(m('adr/0001.md', false) && m('adr/2026/0001.md', false));
  assert.ok(m('_memo.md', false) && m('a/b/_memo.md', false) && !m('a/memo.md', false));
  assert.ok(m('notes.md', false) && !m('sub/notes.md', false));
  assert.ok(m('old/x.md', false) && !m('old/sub/x.md', false));
  assert.ok(m('a1.md', false) && !m('a10.md', false) && !m('a.md', false));
  assert.ok(excludeMatcher(['*/'])('team', true) && !excludeMatcher(['*/'])('team/x.md', false));
  assert.throws(() => normalizeConfig({ title: 'T', sourceDir: 'd', outDir: 'o', exclude: ['ok/', 3] }, '.'), /exclude/);
});

test('the agent skill ships with the package and names itself', () => {
  const pkgDir = join(import.meta.dirname, '..');
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  assert.ok(pkg.files.includes('skills'));
  const skill = readFileSync(join(pkgDir, 'skills', 'diagram-docs', 'SKILL.md'), 'utf8');
  const head = /^---\n([\s\S]*?)\n---\n/.exec(skill)?.[1] ?? '';
  assert.match(head, /^name: diagram-docs$/m);
  assert.match(head, /^description: .{40,}$/m);
});

test('the search index cuts pages at their h2/h3 headings and keeps words joined across inline tags', async () => {
  const { searchIndex } = await import('../src/search-index.mjs');
  const html = '<h1 class="page-title" id="通知">通知</h1>\n<p>前書き &amp; <strong>大事</strong>。</p>\n<h2 id="失敗">失敗</h2>\n<p><a href="x">再送</a>しない</p><flow-player src="a.json"></flow-player>\n<h3 id="a&amp;b">A&amp;B</h3>\n<ul><li>一</li><li>二</li></ul><div class="flow-embed decision-embed"><decision-player src="d.json"></decision-player></div>\n<div class="table-wrap decision-fallback"><table>\n<tr><td>表だけの言葉</td></tr></table></div>\n<p>三</p>';
  const [page] = JSON.parse(searchIndex([{ file: 'notes.html', title: '通知', group: '仕組み', html, meta: { summary: '要約', nav: '通知の話' },
    headings: [{ level: 2, text: '失敗', slug: '失敗' }, { level: 3, text: 'A&B', slug: 'a&b' }] }])).pages;
  assert.deepEqual(page, { t: '通知', n: '通知の話', u: 'notes/', g: '仕組み', s: [
    { h: '', a: '', x: '要約 前書き & 大事。' },
    { h: '失敗', a: '失敗', x: '再送しない' },
    { h: 'A&B', a: 'a&b', x: '一 二 三' }, // not the table the site hides behind a decision diagram
  ] });
});
