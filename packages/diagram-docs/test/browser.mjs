// Explicit browser regression suite. Uses an installed Chrome, or CHROME_PATH for another Chromium.
import assert from 'node:assert/strict';
import { createReadStream, readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, after, test } from 'node:test';
import { chromium } from 'playwright-core';
import { build } from '../src/build.mjs';
import { loadConfig, normalizeConfig } from '../src/config.mjs';

// The repository's own docs (diagram-docs.config.mjs at the root) are what the browser checks run against.
const site = await loadConfig(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'diagram-docs.config.mjs'));

const mount = '/demos/sekitori/';
let browser, server, dir, origin, files, foldersSrc, flatSrc;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'docs-browser-'));
  files = build({ site: { ...site, htmlRedirects: true }, outDir: dir });
  // A small site with folders, served below the demo at folders/: a group heading that is a folder's top page
  // (議事録), and a folder with a folder inside it among other items (参照: guide/, guide/deep/).
  foldersSrc = mkdtempSync(join(tmpdir(), 'docs-browser-folders-'));
  const put = (rel, text) => { mkdirSync(join(foldersSrc, rel, '..'), { recursive: true }); writeFileSync(join(foldersSrc, rel), text); };
  put('docs/README.md', '# トップ\n\n- [議事録](knowledge/)\n- [ガイド](guide/)\n- [ほか](other.md)\n');
  put('docs/knowledge/README.md', '---\nkind: 議事録\n---\n\n# 議事録の一覧\n\n- [A](a.md)\n- [B](b.md)\n');
  put('docs/knowledge/a.md', '# 会議 A\n\n[奥の手引き](../guide/deep/y.md)\n');
  put('docs/knowledge/b.md', '# 会議 B\n');
  put('docs/guide/README.md', '---\nkind: 参照\n---\n\n# ガイド\n\n- [X](x.md)\n- [奥](deep/)\n');
  put('docs/guide/x.md', '# 手引き X\n');
  put('docs/guide/deep/README.md', '# 奥\n\n- [Y](y.md)\n');
  put('docs/guide/deep/y.md', '# 手引き Y\n');
  put('docs/other.md', '---\nkind: 参照\n---\n\n# ほか\n');
  build({ site: normalizeConfig({ title: 'Folders', sourceDir: 'docs', outDir: 'site', groups: ['はじめに', '議事録', '参照'] }, foldersSrc), outDir: join(dir, 'folders') });
  // A site without folders whose menu has foldable headings, served at flat/: one starts closed.
  flatSrc = mkdtempSync(join(tmpdir(), 'docs-browser-flat-'));
  const putFlat = (rel, text) => writeFileSync(join(flatSrc, rel), text);
  mkdirSync(join(flatSrc, 'docs'));
  putFlat('docs/README.md', '# トップ\n\n- [手順](a.md)\n- [規則](b.md)\n');
  putFlat('docs/a.md', '---\nkind: 手順\n---\n\n# 手順 A\n');
  putFlat('docs/b.md', '---\nkind: 規則\n---\n\n# 規則 B\n');
  build({ site: normalizeConfig({ title: 'Flat', sourceDir: 'docs', outDir: 'site', groups: [{ name: 'はじめに' }, { name: '資料', open: false, groups: ['手順', '規則'] }] }, flatSrc), outDir: join(dir, 'flat') });
  server = createServer((req, res) => {
    let path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith(mount)) path = '/' + path.slice(mount.length);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(dir, '.' + decodeURI(path));
    if (!file.startsWith(dir + '/')) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' }[extname(file)] ?? 'application/octet-stream');
    const stream = createReadStream(file);
    stream.on('error', () => res.writeHead(404).end());
    stream.pipe(res);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, timeout: 15000, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) });
});
after(async () => {
  await browser?.close();
  if (server) await new Promise(r => server.close(r));
  if (dir) rmSync(dir, { recursive: true, force: true });
  if (foldersSrc) rmSync(foldersSrc, { recursive: true, force: true });
  if (flatSrc) rmSync(flatSrc, { recursive: true, force: true });
});

async function pageFor(t, path = 'flows/') {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, [], 'browser errors'));
  await page.goto(`${origin}${mount}${path}`);
  if (await page.locator('flow-player, decision-player, states-player').count()) {
    await page.evaluate(() => customElements.whenDefined('flow-player'));
  }
  return page;
}

// Keep native scrolling, and separately observe section alignment: tabs already scroll themselves and
// expanding/collapsing deliberately restores position. Neither should add a scrollBy from the site.
async function alignmentSubject(t, path) {
  const page = await pageFor(t, path);
  await page.setViewportSize({ width: 1600, height: 1100 });
  const frame = page.locator('.flow-frame').first();
  await frame.locator('.fp-stage').waitFor();
  await frame.locator('flow-player').evaluate(el => el.step(1, 'reservation'));
  await page.addStyleTag({ content: 'body { padding-bottom: 2000px; overflow-anchor: none; }' });
  await page.evaluate(() => {
    const original = window.scrollBy;
    window.alignmentCalls = [];
    window.scrollBy = function (...args) { window.alignmentCalls.push(args); return original.apply(this, args); };
  });
  const misalign = async () => {
    await frame.evaluate(el => {
      window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 150);
      window.alignmentCalls = [];
    });
    assert.ok(Math.abs(await frame.evaluate(el => el.getBoundingClientRect().top) - 150) < 2);
  };
  const noAlignment = async (target, check, options) => {
    await misalign();
    // Playwright may scroll to reveal a lower control; it still starts away from the alignment position.
    await target.scrollIntoViewIfNeeded();
    assert.ok(Math.abs(await frame.evaluate(el => el.getBoundingClientRect().top - document.querySelector('.top').getBoundingClientRect().height - 12)) > 8);
    await target.click(options);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
    assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0, 'interactive click must not align the frame');
    if (check) await check();
  };
  return { page, frame, misalign, noAlignment };
}

// architecture/ is a folder's README page, which has no .html redirect, so it is opened by its directory URL.
for (const path of ['flows.html', 'architecture/', 'reservation.html']) {
  test(`${path}: non-interactive areas align the whole flow section below the header`, async t => {
    const { page, frame, misalign } = await alignmentSubject(t, path);
    const areas = [
      [frame, { x: 12, y: 12 }],
      [frame.locator('.fp-svg'), { x: 2, y: 2 }],
      [frame.locator('.fp-summary'), undefined],
      [frame.locator('.fp-panel'), { x: 1, y: 1 }],
      [frame.locator('.fp-controls'), { x: 2, y: 2 }],
    ];
    for (const [target, position] of areas) {
      await misalign();
      await target.click({ position });
      await page.waitForFunction(() => window.alignmentCalls.length === 1);
      const delta = await frame.evaluate(el => el.getBoundingClientRect().top - document.querySelector('.top').getBoundingClientRect().height - 12);
      assert.ok(Math.abs(delta) < 2, `section should align below header, delta=${delta}`);
    }
  });

  test(`${path}: player actions and their children take priority over section alignment`, async t => {
    const { page, frame, noAlignment } = await alignmentSubject(t, path);
    const shownStep = () => frame.locator('[data-r="nowCount"]').textContent();
    await noAlignment(frame.locator('[data-r="next"] svg path'), async () => assert.match(await shownStep(), /STEP 2 /));
    await noAlignment(frame.locator('[data-r="prev"] svg path'), async () => assert.match(await shownStep(), /STEP 1 /));
    await noAlignment(frame.locator('[data-r="play"] span'), async () => assert.equal(await frame.locator('[data-r="playTxt"]').textContent(), '一時停止'));
    await noAlignment(frame.locator('[data-r="play"] svg path'), async () => assert.equal(await frame.locator('[data-r="playTxt"]').textContent(), '再生'));
    await noAlignment(frame.locator('.fp-seg').nth(2), async () => assert.match(await shownStep(), /STEP 3 /));
    await noAlignment(frame.locator('.fp-steps .fp-lbl').nth(1), async () => assert.match(await shownStep(), /STEP 2 /));
    await noAlignment(frame.locator('[data-r="auto"]'), async () => assert.equal(await frame.locator('.fp-insp').isVisible(), true));
    await noAlignment(frame.locator('[data-r="inspClose"]'), async () => assert.equal(await frame.locator('.fp-insp').isVisible(), false));
    await noAlignment(frame.locator('label').filter({ has: page.locator('[data-r="auto"]') }), async () => assert.equal(await frame.locator('[data-r="auto"]').isChecked(), true));
    await frame.locator('[data-r="inspClose"]').click();
    await noAlignment(frame.locator('[data-r="all"]'), async () => assert.equal(await frame.locator('[data-r="all"]').isChecked(), true));
    await noAlignment(frame.locator('[data-r="speed"]'));
    await page.keyboard.press('Escape');
    await frame.locator('[data-r="speed"]').selectOption('2');
    assert.equal(await frame.locator('[data-r="speed"]').inputValue(), '2');

    const card = frame.locator('[data-fold="steps"]');
    await noAlignment(card.locator('.fp-card-t'), async () => assert.equal(await card.locator('.fp-fold').getAttribute('aria-expanded'), 'false'));
    await noAlignment(card.locator('.fp-fold path'), async () => assert.equal(await card.locator('.fp-fold').getAttribute('aria-expanded'), 'true'));
    await frame.locator('flow-player').evaluate(el => el.step(1));
    const dataTab = frame.locator('[data-r="nowData"] .fp-dtab').first();
    await noAlignment(dataTab, async () => assert.equal(await dataTab.getAttribute('aria-selected'), 'true'));

    await noAlignment(frame.locator('.has-term').first().locator('text').first(), async () => assert.equal(await frame.locator('.fp-drawer').isVisible(), true));
    await noAlignment(frame.locator('[data-r="drawerClose"]'), async () => assert.equal(await frame.locator('.fp-drawer').isVisible(), false));
    await noAlignment(frame.locator('.fp-term b').first(), async () => assert.equal(await frame.locator('.fp-drawer').isVisible(), true));
    // A real link still navigates. Cancel only its default navigation so the remaining checks can continue.
    await frame.locator('.fp-term-page').evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }));
    await noAlignment(frame.locator('.fp-term-page'));
    await frame.locator('[data-r="drawerClose"]').click();
    const summary = frame.locator('.fp-gloss-more summary');
    await noAlignment(summary, async () => assert.equal(await frame.locator('.fp-gloss-more').getAttribute('open'), ''));

    await noAlignment(frame.locator('.pill text'), async () => assert.equal(await frame.locator('.fp-insp').isVisible(), true));
    await frame.locator('[data-r="inspClose"]').click();
    // Dispatch on SVG hit paths directly: their geometry can overlap other steps/nodes. This checks all
    // registered line/packet actions, including paths replaced by the action itself during bubbling.
    for (const selector of ['[data-r="hist"] .hit', '[data-r="trailHit"]', '[data-r="packet"] .pk-dot']) {
      await frame.locator(selector).first().dispatchEvent('click');
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
      assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0, selector);
      assert.equal(await frame.locator('.fp-insp').isVisible(), true);
      await frame.locator('[data-r="inspClose"]').click();
    }
    await noAlignment(frame.locator('[data-v="sequence"]'), async () => assert.equal(await frame.locator('[data-v="sequence"]').getAttribute('aria-pressed'), 'true'));
    await noAlignment(frame.locator('.sq-l').first(), async () => assert.equal(await frame.locator('.fp-insp').isVisible(), true));
    await frame.locator('[data-r="inspClose"]').click();
    await noAlignment(frame.locator('[data-r="seq"] .has-term text').first(), async () => assert.equal(await frame.locator('.fp-drawer').isVisible(), true));
    await frame.locator('[data-r="drawerClose"]').click();
    await noAlignment(frame.locator('[data-v="architecture"]'));

    if (path !== 'reservation.html') {
      const tab = frame.locator('.fp-tab:not([aria-selected="true"])').first();
      const id = await tab.getAttribute('data-id');
      await noAlignment(tab, async () => assert.equal(await frame.locator('.fp-tab[aria-selected="true"]').getAttribute('data-id'), id));
      if (path === 'flows.html') assert.equal(new URL(page.url()).hash, `#${id}`);
    }
    await noAlignment(frame.locator('.flow-focus'), async () => assert.equal(await frame.getAttribute('aria-modal'), 'true'));
    await frame.locator('.fp-summary').click();
    assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0, 'expanded frame does not align');
    await frame.locator('.flow-focus-x path').click();
    assert.equal(await frame.getAttribute('aria-modal'), null);
    assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0, 'collapse icon does not align');
  });
}

test('handled clicks and explicitly marked custom actions do not align a flow section', async t => {
  const { page, frame, misalign } = await alignmentSubject(t, 'reservation.html');
  const prose = frame.locator('.fp-summary');
  // A handler later in propagation can claim a click too.
  await page.evaluate(() => document.addEventListener('click', e => e.preventDefault(), { once: true }));
  await misalign();
  await prose.click();
  assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0);
  await prose.evaluate(el => {
    el.setAttribute('data-flow-interactive', '');
    el.innerHTML = '<span>Custom action</span>';
    el.addEventListener('click', () => { el.dataset.clicked = 'yes'; });
  });
  await misalign();
  await prose.locator('span').click();
  assert.equal(await prose.getAttribute('data-clicked'), 'yes');
  assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0);
});

test('side cards animate their natural height and handle reversal and keyboard activation', async t => {
  const { page, frame } = await alignmentSubject(t, 'reservation.html');
  for (const name of ['now', 'steps', 'gloss']) {
    const card = frame.locator(`[data-fold="${name}"]`);
    const toggle = card.locator('.fp-fold');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await toggle.click();
    const collapsed = await card.evaluate(el => el.getBoundingClientRect().height);
    assert.equal(await card.locator('.fp-card-content').getAttribute('inert'), '');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await toggle.click();
    const sample = await card.evaluate(el => {
      const animations = el.getAnimations({ subtree: true });
      const heightAnimation = animations.find(a => a.transitionProperty === 'grid-template-rows');
      if (!heightAnimation) throw new Error('Card height transition did not start');
      animations.forEach(a => { a.pause(); a.currentTime = 110; });
      const middle = el.getBoundingClientRect().height;
      animations.forEach(a => a.finish());
      const expanded = el.getBoundingClientRect().height;
      return { middle, expanded };
    });
    assert.ok(sample.middle > collapsed + 1 && sample.middle < sample.expanded - 1, `${name}: height interpolates between closed and open`);
    assert.equal(await card.locator('.fp-card-content').getAttribute('aria-hidden'), 'false');

    // Reverse a close halfway through, then finish the new opening transition. No fixed height may
    // remain, otherwise longer steps/flows would be clipped after the animation.
    await toggle.click();
    const reopened = await card.evaluate(el => {
      el.getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = 110; });
      el.getBoundingClientRect();
      el.querySelector('.fp-fold').click();
      el.getBoundingClientRect();
      el.getAnimations({ subtree: true }).forEach(a => a.finish());
      return el.getBoundingClientRect().height;
    });
    assert.ok(Math.abs(reopened - sample.expanded) < 2, `${name}: reversing ends fully open`);
    await toggle.focus();
    await page.keyboard.press('Enter');
    await card.evaluate(async el => { await Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)); });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await card.locator('.fp-card-content').getAttribute('aria-hidden'), 'true');
    assert.ok(Math.abs(await card.evaluate(el => el.getBoundingClientRect().height) - collapsed) < 2);
  }
  assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0, 'folding must not align the section');
  await page.reload();
  await frame.locator('.fp-stage').waitFor();
  for (const name of ['now', 'steps', 'gloss']) {
    assert.equal(await frame.locator(`[data-fold="${name}"] .fp-fold`).getAttribute('aria-expanded'), 'false', 'saved fold state survives reload');
  }
});

test('reduced motion switches side cards immediately and folded content cannot receive focus', async t => {
  const { frame } = await alignmentSubject(t, 'reservation.html');
  const card = frame.locator('[data-fold="steps"]');
  const fullHeight = await card.evaluate(el => el.getBoundingClientRect().height);
  await card.locator('.fp-fold').click();
  const folded = await card.evaluate(el => {
    const step = el.querySelector('.fp-steps button');
    step.focus();
    return {
      height: el.getBoundingClientRect().height,
      animations: el.getAnimations({ subtree: true }).length,
      focused: el.getRootNode().activeElement === step,
    };
  });
  assert.ok(folded.height < fullHeight);
  assert.equal(folded.animations, 0);
  assert.equal(folded.focused, false);
  await card.locator('.fp-fold').click();
  assert.ok(Math.abs(await card.evaluate(el => el.getBoundingClientRect().height) - fullHeight) < 2);
  assert.equal(await card.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
});

test('step content fades in, keeps the latest rapid selection and respects folding and reduced motion', async t => {
  const { page, frame } = await alignmentSubject(t, 'reservation.html');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const player = frame.locator('flow-player');
  const sample = await player.evaluate(el => {
    const body = el.shadowRoot.querySelector('[data-r="now"] .fp-card-body');
    el.step(2);
    const animation = body.getAnimations()[0];
    if (!animation) throw new Error('Step content animation did not start');
    animation.pause(); animation.currentTime = 110;
    const opacity = Number(getComputedStyle(body).opacity);
    animation.finish();
    const finalOpacity = Number(getComputedStyle(body).opacity);
    el.step(3);
    const previous = body.getAnimations()[0];
    el.step(4);
    const current = body.getAnimations()[0];
    el.step(4); // replaying the same step must not flash the explanation again
    return {
      opacity, finalOpacity,
      cancelled: previous.playState === 'idle',
      count: body.getAnimations().length,
      same: body.getAnimations()[0] === current,
      text: el.shadowRoot.querySelector('[data-r="nowCount"]').textContent,
    };
  });
  assert.ok(sample.opacity > 0.25 && sample.opacity < 1, 'content opacity interpolates');
  assert.equal(sample.finalOpacity, 1);
  assert.equal(sample.cancelled, true);
  assert.equal(sample.count, 1);
  assert.equal(sample.same, true);
  assert.match(sample.text, /STEP 4 /);

  const card = frame.locator('[data-r="now"]');
  await card.locator('.fp-fold').click();
  await player.evaluate(el => el.step(5));
  assert.equal(await card.locator('.fp-card-body').evaluate(el => el.getAnimations().length), 0);
  assert.match(await frame.locator('[data-r="nowCount"]').textContent(), /STEP 5 /);
  await card.locator('.fp-fold').click();
  await player.evaluate(el => el.step(6));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('flow-player').shadowRoot.querySelector('[data-r="now"] .fp-card-body').getAnimations().length === 0);
  await player.evaluate(el => el.step(7));
  assert.equal(await card.locator('.fp-card-body').evaluate(el => el.getAnimations().length), 0);
  assert.match(await frame.locator('[data-r="nowCount"]').textContent(), /STEP 7 /);
  assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await player.evaluate(el => {
    el.step(8);
    const animation = el.shadowRoot.querySelector('.fp-card-body').getAnimations()[0];
    el.remove();
    return animation.playState;
  }), 'idle', 'disconnect cancels the running animation');
});

test('node term changes animate the latest content and respect closing and reduced motion', async t => {
  const { page, frame } = await alignmentSubject(t, 'reservation/');
  const player = frame.locator('flow-player');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const sample = await player.evaluate(el => {
    const root = el.shadowRoot;
    const nodes = [...root.querySelectorAll('[data-r="nodes"] .has-term')];
    const click = node => node.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    const body = root.querySelector('[data-r="drawerBody"]');
    click(nodes[0]);
    const firstTitle = body.querySelector('h3').textContent;
    const other = nodes.find(node => {
      click(node);
      return body.querySelector('h3').textContent !== firstTitle;
    });
    if (!other) throw new Error('Fixture needs nodes with different terms');
    const title = body.querySelector('h3').textContent;
    const animation = body.getAnimations()[0];
    if (!animation) throw new Error('Term content animation did not start');
    animation.pause(); animation.currentTime = 110;
    const opacity = Number(getComputedStyle(body).opacity);
    const offset = new DOMMatrix(getComputedStyle(body).transform).m41;
    animation.finish();
    const finalOpacity = Number(getComputedStyle(body).opacity);
    click(nodes[0]);
    const previous = body.getAnimations()[0];
    click(other);
    const current = body.getAnimations()[0];
    click(other);
    const same = body.getAnimations()[0] === current;
    const count = body.getAnimations().length;
    const latestTitle = body.querySelector('h3').textContent;
    root.querySelector('[data-r="drawerClose"]').click();
    const closed = current.playState === 'idle' && root.querySelector('.fp-drawer').hidden;
    click(other);
    return { opacity, offset, finalOpacity, cancelled: previous.playState === 'idle',
      same, count, title, latestTitle, closed, reopened: !root.querySelector('.fp-drawer').hidden };
  });
  assert.ok(sample.opacity > 0.25 && sample.opacity < 1, 'term opacity interpolates');
  assert.ok(sample.offset > 0 && sample.offset < 8, 'term slides into place');
  assert.equal(sample.finalOpacity, 1);
  assert.equal(sample.cancelled, true);
  assert.equal(sample.same, true, 'same term does not restart the animation');
  assert.equal(sample.count, 1);
  assert.equal(sample.latestTitle, sample.title, 'rapid selection keeps the latest term');
  assert.equal(sample.closed, true);
  assert.equal(sample.reopened, true);

  // Changing the OS preference during a switch must also stop motion already in progress.
  await player.evaluate(el => el.shadowRoot.querySelector('[data-r="nodes"] .has-term').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('flow-player').shadowRoot.querySelector('[data-r="drawerBody"]').getAnimations().length === 0);
  assert.equal(await player.evaluate(el => {
    const root = el.shadowRoot;
    root.querySelectorAll('.fp-term')[1].click();
    return root.querySelector('[data-r="drawerBody"]').getAnimations().length;
  }), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await player.evaluate(el => {
    const root = el.shadowRoot;
    const selected = root.querySelector('.fp-term.current');
    [...root.querySelectorAll('.fp-term')].find(term => term !== selected).click();
    const animation = root.querySelector('[data-r="drawerBody"]').getAnimations()[0];
    el.remove();
    return animation.playState;
  }), 'idle', 'disconnect cancels term motion');
});

test('automatic playback animates the explanation when it advances to the next step', async t => {
  const { page, frame } = await alignmentSubject(t, 'reservation.html');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await frame.locator('flow-player').evaluate(el => {
    const root = el.shadowRoot;
    const count = root.querySelector('[data-r="nowCount"]');
    window.playbackTransition = null;
    const observer = new MutationObserver(() => {
      if (!count.textContent.includes('STEP 2 /')) return;
      window.playbackTransition = {
        text: root.querySelector('[data-r="nowLabel"]').textContent,
        animations: root.querySelector('.fp-card-body').getAnimations().length,
      };
      observer.disconnect();
    });
    observer.observe(count, { childList: true });
  });
  await frame.locator('[data-r="speed"]').selectOption('2');
  await frame.locator('[data-r="play"]').click();
  await page.waitForFunction(() => window.playbackTransition !== null);
  const result = await page.evaluate(() => window.playbackTransition);
  assert.equal(result.animations, 1, 'automatic step change starts an explanation animation');
  assert.ok(result.text.length > 0);
  await frame.locator('[data-r="play"]').click();
  assert.equal(await page.evaluate(() => window.alignmentCalls.length), 0);
});

const smallSystem = {
  specVersion: 1, name: 'Visibility test',
  layers: ['a', 'b', 'c'].map(id => ({ id, label: id })),
  nodes: ['a', 'b', 'c'].map(id => ({ id, label: id, layer: id, row: 0 })),
};
const smallFlow = id => ({
  specVersion: 1, id, title: id,
  steps: [['a', 'b'], ['b', 'c'], ['c', 'a']].map(([from, to], i) => ({ from, to, type: 'request', label: `${id} step ${i + 1}` })),
});

async function bundledPlayer(t, bundle, { below = false, showAll = false } = {}) {
  const page = await pageFor(t);
  await page.evaluate(({ bundle, below, showAll }) => {
    document.body.replaceChildren();
    const spacer = document.createElement('div'); spacer.style.height = below ? '2000px' : '0';
    const player = document.createElement('flow-player');
    player.id = 'subject'; player.toggleAttribute('show-all', showAll); player.data = bundle;
    document.body.append(spacer, player);
    window.scrollTo(0, 0);
    player.shadowRoot.querySelector('[data-r="speed"]').value = '2';
    player.shadowRoot.querySelector('[data-r="speed"]').dispatchEvent(new Event('change'));
  }, { bundle, below, showAll });
  return { page, player: page.locator('#subject') };
}

const wideIds = Array.from({ length: 14 }, (_, i) => `n${i}`);
const wideBundle = {
  system: {
    specVersion: 1, name: 'Wide sequence',
    layers: wideIds.map(id => ({ id, label: id })),
    nodes: wideIds.map(id => ({ id, label: id, layer: id, row: 0 })),
  },
  flows: [{
    specVersion: 1, id: 'wide', title: 'Wide',
    steps: [
      ...wideIds.slice(1).map((to, i) => [wideIds[i], to]),
      [wideIds[0], wideIds.at(-1)], [wideIds.at(-1), wideIds[0]],
      [wideIds.at(-1), wideIds.at(-1)],
    ].map(([from, to], i) => ({ from, to, type: from === to ? 'internal' : 'request', label: `Step ${i + 1}` })),
  }],
};

for (const maxHeight of ['740px', '340px']) {
  test(`wide sequence follows the moving tip in both directions with max-height ${maxHeight}`, async t => {
    const { page, player } = await bundledPlayer(t, wideBundle);
    await page.setViewportSize({ width: 900, height: 1000 });
    await player.evaluate((el, maxHeight) => {
      el.style.setProperty('--fp-max-height', maxHeight);
      el.step(1); // cancel autoplay before enabling animation
    }, maxHeight);
    await player.locator('[data-v="sequence"]').click();
    await page.waitForTimeout(250); // let responsive spacing settle
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const [step, direction] of [[14, 1], [15, -1]]) {
      const result = await player.evaluate(async (el, step) => {
        const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas');
        const packet = root.querySelector('[data-r="packet"]'), trail = root.querySelector('[data-r="trail"]');
        const samples = [], outside = [];
        el.step(step);
        const deadline = performance.now() + 3000;
        while (true) {
          await new Promise(requestAnimationFrame);
          const c = canvas.getBoundingClientRect();
          samples.push(canvas.scrollLeft);
          if (packet.getAttribute('visibility') === 'hidden') break;
          const p = packet.getBoundingClientRect(), x = p.left + p.width / 2;
          if (x < c.left || x > c.left + canvas.clientWidth) outside.push(x);
          if (performance.now() > deadline) throw new Error('Arrow did not arrive');
        }
        const end = trail.getPointAtLength(trail.getTotalLength()).matrixTransform(trail.getScreenCTM());
        const c = canvas.getBoundingClientRect(), target = root.querySelector('.seqhead.to').getBoundingClientRect();
        return { samples, outside, end: end.x - c.left, width: canvas.clientWidth, targetLeft: target.left - c.left, targetRight: target.right - c.left };
      }, step);
      assert.ok(result.samples.length > 5, 'observed the arrow during animation');
      assert.deepEqual(result.outside, [], 'moving tip stays visible throughout the step');
      assert.ok(direction * (result.samples.at(-1) - result.samples[0]) > 100, 'canvas follows the direction of travel');
      assert.ok(result.end > 16 && result.end < result.width - 16, 'arrowhead has room at arrival');
      assert.ok(result.targetLeft >= 0 && result.targetRight <= result.width, 'destination header is visible');
    }
    // Reduced motion jumps straight to the destination; internal steps still reveal their participant.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const step of [14, 15, 16]) {
      await player.evaluate((el, step) => el.step(step), step);
      const visible = await player.evaluate(el => {
        const root = el.shadowRoot, c = root.querySelector('.fp-canvas').getBoundingClientRect();
        const target = root.querySelector('.seqhead.to').getBoundingClientRect();
        return target.left >= c.left && target.right <= c.right;
      });
      assert.equal(visible, true, `destination visible for step ${step} without animation`);
    }
    const spacing = await player.evaluate(el => {
      const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas'), svg = root.querySelector('svg');
      canvas.scrollLeft = canvas.scrollWidth;
      const c = canvas.getBoundingClientRect(), last = [...root.querySelectorAll('.seqhead')].at(-1).getBoundingClientRect();
      return { gap: c.left + canvas.clientWidth - last.right, overflow: canvas.scrollWidth - canvas.clientWidth, boxWidth: svg.clientWidth, drawingWidth: svg.viewBox.baseVal.width * svg.getScreenCTM().a };
    });
    assert.ok(spacing.overflow > 100, 'fixture requires horizontal scrolling');
    assert.ok(spacing.gap >= 0 && spacing.gap < 40, `no blank tail after last participant: ${spacing.gap}px`);
    assert.ok(Math.abs(spacing.boxWidth - spacing.drawingWidth) < 2, 'SVG scroll box matches rendered drawing width');
  });
}

test('wide sequence grows when only viewport height increases', async t => {
  const { page, player } = await bundledPlayer(t, wideBundle);
  await page.setViewportSize({ width: 900, height: 500 });
  await player.evaluate(el => el.step(1)); // cancel autoplay
  await player.locator('[data-v="sequence"]').click();
  await page.waitForTimeout(250); // let responsive spacing settle
  await player.evaluate(el => el.step(14));
  const size = () => player.evaluate(el => {
    const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas'), svg = root.querySelector('svg');
    const c = canvas.getBoundingClientRect(), target = root.querySelector('.seqhead.to').getBoundingClientRect();
    return { width: svg.clientWidth, height: svg.clientHeight, canvasWidth: canvas.clientWidth, viewBox: svg.getAttribute('viewBox'), drawingWidth: svg.viewBox.baseVal.width * svg.getScreenCTM().a, targetVisible: target.left >= c.left && target.right <= c.right };
  });
  const small = await size();
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(250);
  const medium = await size();
  assert.equal(medium.viewBox, small.viewBox, 'intermediate height leaves sequence spacing unchanged');
  assert.ok(medium.width > small.width + 100, 'intermediate height enlarges the rendered SVG');
  assert.equal(medium.targetVisible, true, 'destination stays visible even when relayout keeps the same spacing');
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.waitForTimeout(250);
  const large = await size();
  assert.equal(large.canvasWidth, small.canvasWidth, 'only the available height changed');
  assert.ok(large.width > small.width + 100, 'drawing grows to use the additional height');
  assert.ok(large.height > small.height + 100, 'drawing is no longer stuck at its old height');
  assert.ok(Math.abs(large.width - large.drawingWidth) < 2, 'growing the drawing leaves no blank scroll tail');
  assert.equal(large.targetVisible, true, 'current destination remains visible after growing');
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 14 /);
  await page.setViewportSize({ width: 900, height: 500 });
  await page.waitForTimeout(250);
  const restored = await size();
  assert.ok(Math.abs(restored.width - small.width) < 2, 'shrinking restores the original drawing size');
  assert.equal(restored.targetVisible, true, 'current destination remains visible after shrinking');
  await player.evaluate(el => el.step(16));
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(250);
  assert.equal((await size()).targetVisible, true, 'completed internal step remains visible with unchanged spacing');
});

test('height-only resizing with unchanged spacing preserves an active arrow animation', async t => {
  const { page, player } = await bundledPlayer(t, wideBundle);
  await page.setViewportSize({ width: 900, height: 500 });
  await player.evaluate(el => el.step(1));
  await player.locator('[data-v="sequence"]').click();
  await page.waitForTimeout(250);
  await player.locator('[data-r="speed"]').selectOption('0.5');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await player.evaluate(el => el.step(14));
  await page.waitForFunction(() => {
    const trail = document.querySelector('#subject').shadowRoot.querySelector('[data-r="trail"]');
    return 1 - Number(trail.style.strokeDashoffset) / trail.getTotalLength() > 0.1;
  });
  const state = () => player.evaluate(el => {
    const root = el.shadowRoot, trail = root.querySelector('[data-r="trail"]');
    return { progress: 1 - Number(trail.style.strokeDashoffset) / trail.getTotalLength(), moving: root.querySelector('[data-r="packet"]').getAttribute('visibility') === 'visible', viewBox: root.querySelector('svg').getAttribute('viewBox') };
  });
  const before = await state();
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(250); // include the debounced relayout
  const after = await state();
  assert.equal(after.viewBox, before.viewBox, 'sequence spacing did not change');
  assert.equal(after.moving, true, 'resizing does not finish the arrow prematurely');
  assert.ok(after.progress > before.progress && after.progress < 1, 'animation advances instead of restarting');
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('[data-r="packet"]').getAttribute('visibility') === 'hidden');
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 14 /);
});

test('show-all is hidden only when toggling it cannot change the architecture layout', async t => {
  const subset = { ...smallFlow('subset'), steps: smallFlow('subset').steps.slice(0, 1) };
  const { player } = await bundledPlayer(t, { system: smallSystem, flows: [smallFlow('all'), subset] }, { showAll: true });
  await player.evaluate(el => el.step(1));
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), false);
  await player.evaluate(el => el.step(1, 'subset'));
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), true);
  assert.equal(await player.locator('[data-r="all"]').isChecked(), true);
  assert.equal(await player.locator('[data-r="nodes"] .node:not(.gone)').count(), 3);
  await player.locator('[data-r="all"]').uncheck();
  assert.equal(await player.locator('[data-r="nodes"] .node:not(.gone)').count(), 2);
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), true);
  await player.locator('[data-v="sequence"]').click();
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), false);
  await player.locator('[data-v="architecture"]').click();
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), true);
  await player.evaluate(el => el.step(1, 'all'));
  assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), false);
});

for (const gap of ['rows', 'columns']) {
  test(`show-all remains available when only empty ${gap} change the layout`, async t => {
    const system = structuredClone(smallSystem);
    if (gap === 'rows') system.nodes[1].row = 3;
    else system.layers.splice(1, 0, { id: 'empty', label: 'Empty' });
    const { player } = await bundledPlayer(t, { system, flows: [smallFlow('all')] });
    await player.evaluate(el => el.step(1));
    assert.equal(await player.locator('[data-r="allOpt"]').isVisible(), true);
    const before = await player.locator('.fp-svg').getAttribute('viewBox');
    await player.locator('[data-r="all"]').check();
    assert.notEqual(await player.locator('.fp-svg').getAttribute('viewBox'), before);
  });
}

test('entering the viewport plays the whole flow once and completed flows do not restart', async t => {
  const { page, player } = await bundledPlayer(t, { system: smallSystem, flows: [smallFlow('one'), smallFlow('two')] }, { below: true });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForTimeout(900); // longer than one step at the selected reduced-motion speed
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 1 /);
  assert.equal(await player.locator('[data-r="playTxt"]').textContent(), '再生');
  await player.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('[data-r="playTxt"]').textContent === '一時停止');
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('[data-r="playTxt"]').textContent === 'もう一度');
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 3 \/ 3/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(50);
  await player.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 3 \/ 3/);
  assert.equal(await player.locator('[data-r="playTxt"]').textContent(), 'もう一度');
  await player.locator('.fp-tab[data-id="two"]').click();
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('[data-r="nowLabel"]').textContent === 'two step 2');
});

test('pausing at step one is preserved after leaving and re-entering the viewport', async t => {
  const { page, player } = await bundledPlayer(t, { system: smallSystem, flows: [smallFlow('one')] }, { below: true });
  await player.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('[data-r="playTxt"]').textContent === '一時停止');
  await player.locator('[data-r="play"]').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(50);
  await player.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 1 /);
  assert.equal(await player.locator('[data-r="playTxt"]').textContent(), '再生');
});

for (const action of ['api', 'step-button', 'details']) {
  test(`a manual ${action} selection before entry cancels pending autoplay, even at step one`, async t => {
    const { page, player } = await bundledPlayer(t, { system: smallSystem, flows: [smallFlow('one')] }, { below: true });
    await player.evaluate((el, action) => {
      if (action === 'api') el.step(1);
      else el.shadowRoot.querySelector(action === 'step-button' ? '.fp-seg' : '[data-r="trailHit"]').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    }, action);
    await player.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    assert.match(await player.locator('[data-r="nowCount"]').textContent(), /STEP 1 /);
    assert.equal(await player.locator('[data-r="playTxt"]').textContent(), '再生');
  });
}

// Fetch promises controlled by the test let old JSON, glossary JSON and failures arrive in any order.
async function delayedPlayer(page, tag) {
  await page.evaluate(tag => {
    document.body.replaceChildren();
    window.pending = new Map();
    window.fetch = url => new Promise((resolve, reject) => {
      window.pending.set(new URL(url, document.baseURI).pathname, { resolve, reject });
    });
    const player = document.createElement(tag);
    player.id = 'subject';
    player.setAttribute('glossary-href', 'glossary.html#term-');
    player.setAttribute('src', 'old.json');
    document.body.append(player);
  }, tag);
}
async function respond(page, path, data, error = false) {
  path = new URL(path, page.url()).pathname;
  await page.waitForFunction(path => window.pending.has(path), path);
  await page.evaluate(async ({ path, data, error }) => {
    const request = window.pending.get(path);
    if (error) request.reject(new Error('old request failed'));
    else request.resolve({ ok: true, json: async () => data });
    // Flush the fetch and JSON continuations before checking the DOM.
    await new Promise(resolve => setTimeout(resolve, 0));
  }, { path, data, error });
}

for (const [tag, fixture] of [['decision-player', 'admission'], ['states-player', 'reservation-states']]) {
  const spec = JSON.parse(readFileSync(join(site.root, site.flowsDir, `${fixture}.json`), 'utf8'));
  const glossary = JSON.parse(readFileSync(join(site.root, site.flowsDir, 'glossary.json'), 'utf8'));
  const currentSpec = { ...spec, title: 'Current diagram', glossary: 'new-glossary.json' };
  for (const outcome of ['success', 'failure', 'glossary']) {
    test(`${tag}: stale ${outcome} cannot replace the latest diagram or glossary`, async t => {
      const page = await pageFor(t);
      await delayedPlayer(page, tag);
      if (outcome === 'glossary') await respond(page, 'old.json', { ...spec, title: 'Old diagram', glossary: 'old-glossary.json' });
      await page.locator('#subject').evaluate(el => el.setAttribute('src', 'new.json'));
      await respond(page, 'new.json', currentSpec);
      await respond(page, 'new-glossary.json', glossary);
      const title = await page.locator('#subject').evaluate(el => {
        window.currentDiagram = el.shadowRoot.querySelector('.dp, .sp');
        return window.currentDiagram.querySelector('.title').textContent;
      });
      assert.equal(title, 'Current diagram');
      if (outcome === 'glossary') await respond(page, 'old-glossary.json', { terms: [] });
      else await respond(page, 'old.json', { ...spec, title: 'Old diagram' }, outcome === 'failure');
      assert.equal(await page.locator('#subject').evaluate(el => el.shadowRoot.querySelector('.dp, .sp') === window.currentDiagram), true);
    });
  }
  test(`${tag}: disconnect and src removal invalidate pending requests`, async t => {
    const page = await pageFor(t);
    await delayedPlayer(page, tag);
    await page.locator('#subject').evaluate(el => el.removeAttribute('src'));
    await respond(page, 'old.json', spec);
    assert.equal(await page.locator('#subject').evaluate(el => el.shadowRoot.innerHTML), '');
    await page.locator('#subject').evaluate(el => {
      el.setAttribute('src', 'disconnected.json');
      el.remove();
      window.subject = el;
    });
    await respond(page, 'disconnected.json', spec);
    assert.equal(await page.evaluate(() => window.subject.shadowRoot.innerHTML), '');
  });
}

test('a step requested during load selects the requested flow and keeps the latest step after mount', async t => {
  // The synthetic system.json must not share a URL with the real flows page's carried system.
  const page = await pageFor(t, 'reservation/');
  await delayedPlayer(page, 'flow-player');
  const system = { specVersion: 1, name: 'Test', layers: [{ id: 'app', label: 'App' }], nodes: [{ id: 'app', label: 'App', layer: 'app', row: 0 }] };
  const flow = id => ({ specVersion: 1, id, title: id, system: 'system.json', steps: [1, 2, 3].map(i => ({ from: 'app', to: 'app', type: 'internal', label: `${id} step ${i}` })) });
  await page.locator('#subject').evaluate(el => { el.setAttribute('src', 'one.json two.json'); el.step(2, 'one'); el.step(3, 'two'); });
  await respond(page, 'one.json', flow('one'));
  await respond(page, 'two.json', flow('two'));
  await respond(page, 'system.json', system);
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('.fp-steps .now'));
  assert.equal(await page.locator('#subject').evaluate(el => el.shadowRoot.querySelector('[aria-selected="true"]').dataset.id), 'two');
  assert.match(await page.locator('#subject').evaluate(el => el.shadowRoot.querySelector('.fp-steps .now').textContent), /two step 3/);
});

test('hide leaves out the named parts, keeps the rest, and gives the diagram the side panel\'s width', async t => {
  const page = await pageFor(t, 'reservation/');
  const warnings = [];
  page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()); });
  // Present before the first load: the terms card is shown when the flows have terms, and must stay hidden.
  await page.evaluate(() => {
    const src = document.querySelector('flow-player').getAttribute('src');
    const player = document.createElement('flow-player');
    player.id = 'subject';
    player.setAttribute('hide', 'steps gloss legend nope');
    player.setAttribute('src', src);
    document.body.replaceChildren(player);
  });
  const player = page.locator('#subject');
  await player.locator('.fp-stage').waitFor();
  const shown = () => player.evaluate(el => Object.fromEntries(
    ['.fp-stage', '.fp-svg', '.fp-controls', '.fp-legend', '.fp-panel', '[data-fold="now"]', '[data-fold="steps"]', '[data-fold="gloss"]']
      .map(sel => [sel, getComputedStyle(el.shadowRoot.querySelector(sel)).display !== 'none'])));
  assert.deepEqual(await shown(), {
    '.fp-stage': true, '.fp-svg': true, '.fp-controls': true, '.fp-legend': false,
    '.fp-panel': true, '[data-fold="now"]': true, '[data-fold="steps"]': false, '[data-fold="gloss"]': false,
  });
  assert.ok(warnings.some(w => w.includes('nope')), 'an unknown name is reported');
  // Moving through steps and flows must not bring a hidden part back.
  await player.evaluate(el => el.step(3));
  assert.equal((await shown())['[data-fold="gloss"]'], false);

  // With every card gone, the side panel leaves no empty column beside the diagram.
  await player.evaluate(el => el.setAttribute('hide', 'now steps gloss'));
  const widths = () => player.evaluate(el => {
    const q = s => el.shadowRoot.querySelector(s).getBoundingClientRect().width;
    return { main: q('.fp-main'), stage: q('.fp-stage') };
  });
  const s = await shown();
  assert.equal(s['.fp-panel'], false);
  assert.equal(s['.fp-legend'], true);
  const w = await widths();
  assert.ok(Math.abs(w.main - w.stage) < 1, `stage ${w.stage} fills main ${w.main}`);

  // Removing the attribute brings everything back, the terms card included since these flows have terms.
  await player.evaluate(el => el.removeAttribute('hide'));
  assert.ok(Object.values(await shown()).every(Boolean));
});

// The architecture view at phone width: `all` fits the whole map, `follow` keeps it readable and scrolls to the step.
const archView = el => {
  const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas'), c = canvas.getBoundingClientRect();
  const to = root.querySelector('[data-r="nodes"] .to')?.getBoundingClientRect();
  const fit = root.querySelector('[data-r="fit"]');
  return {
    overflow: canvas.scrollWidth - canvas.clientWidth,
    toVisible: !!to && to.left >= c.left - 1 && to.right <= c.left + canvas.clientWidth + 1,
    switchShown: !fit.hidden,
    pressed: fit.querySelector('[aria-pressed="true"]')?.dataset.f,
  };
};

// The same map with the end nodes as wide as a node gets, so arriving at either edge needs more room than one standard node.
const wideNodeIds = new Set([wideIds[0], wideIds.at(-1)]);
const wideNodesBundle = { ...wideBundle, system: { ...wideBundle.system, nodes: wideBundle.system.nodes.map(n =>
  wideNodeIds.has(n.id) ? { ...n, label: `${n.id} とても長い名前のサービス`, tech: 'とても長い説明の文字列がここに入ります' } : n) } };

test('fit switches a wide architecture view between the whole map and following the step', async t => {
  const { page, player } = await bundledPlayer(t, wideNodesBundle);
  await page.setViewportSize({ width: 375, height: 812 });
  await player.evaluate(el => el.step(1)); // cancel autoplay
  await page.waitForTimeout(250); // let responsive spacing settle
  let v = await player.evaluate(archView);
  assert.equal(v.switchShown, true, 'the switch is offered when the diagram overflows');
  assert.equal(v.pressed, 'follow', 'follow is the default');
  assert.ok(v.overflow > 100, `fixture requires horizontal scrolling: ${v.overflow}`);

  // follow: each step scrolls to where it arrives, in both directions, also without animation.
  for (const step of [13, 14, 1, 15]) {
    await player.evaluate((el, step) => el.step(step), step);
    assert.equal((await player.evaluate(archView)).toVisible, true, `destination of step ${step} in view`);
  }

  // all: the whole diagram fits the width, so there is nothing to scroll.
  await player.locator('[data-f="all"]').click();
  v = await player.evaluate(archView);
  assert.equal(v.pressed, 'all');
  assert.ok(v.overflow <= 0, `whole diagram fits: overflow ${v.overflow}`);
  await player.evaluate(el => el.step(13));
  assert.ok((await player.evaluate(archView)).overflow <= 0, 'steps do not bring the scrolling back');

  // Back to follow: the canvas returns to the current step at once, even after scrolling elsewhere.
  await player.evaluate(el => { el.shadowRoot.querySelector('[data-f="follow"]').click(); el.shadowRoot.querySelector('.fp-canvas').scrollLeft = 0; });
  await player.locator('[data-f="all"]').click();
  await player.locator('[data-f="follow"]').click();
  v = await player.evaluate(archView);
  assert.ok(v.overflow > 100 && v.toVisible, 'readable again and the current step is in view');

  // Animated steps follow the moving packet as well.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const outside = await player.evaluate(async el => {
    const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas'), packet = root.querySelector('[data-r="packet"]');
    el.step(1);
    await new Promise(r => setTimeout(r, 100));
    canvas.scrollLeft = 0;
    el.step(14); // n0 → n13, across the whole map
    const out = [], deadline = performance.now() + 3000;
    while (true) {
      await new Promise(requestAnimationFrame);
      if (packet.getAttribute('visibility') === 'hidden') break;
      const c = canvas.getBoundingClientRect(), p = packet.getBoundingClientRect(), x = p.left + p.width / 2;
      if (x < c.left || x > c.left + canvas.clientWidth) out.push(x);
      if (performance.now() > deadline) throw new Error('Arrow did not arrive');
    }
    return out;
  });
  assert.deepEqual(outside, [], 'moving packet stays in view');
  assert.equal((await player.evaluate(archView)).toVisible, true, 'destination in view on arrival');

  // With motion the switch grows the drawing smoothly, keeping the current step in view on the way and at the end.
  const zoom = await player.evaluate(async el => {
    const root = el.shadowRoot, svg = root.querySelector('svg'), canvas = root.querySelector('.fp-canvas');
    el.step(13);
    await new Promise(r => setTimeout(r, 100));
    root.querySelector('[data-f="all"]').click();
    await new Promise(r => setTimeout(r, 600));
    const from = svg.getBoundingClientRect().width;
    root.querySelector('[data-f="follow"]').click();
    const widths = [], hidden = [], t0 = performance.now();
    while (performance.now() - t0 < 600) {
      await new Promise(requestAnimationFrame);
      widths.push(svg.getBoundingClientRect().width);
      const c = canvas.getBoundingClientRect(), to = root.querySelector('[data-r="nodes"] .to').getBoundingClientRect();
      const mid = (to.left + to.right) / 2;
      if (mid < c.left || mid > c.left + canvas.clientWidth) hidden.push(mid);
    }
    return { from, widths, hidden };
  });
  const to = zoom.widths.at(-1);
  assert.ok(to > zoom.from + 100, `grows back: ${zoom.from} → ${to}`);
  assert.ok(zoom.widths.some(w => w > zoom.from + 20 && w < to - 20), 'passes through sizes in between');
  assert.deepEqual(zoom.hidden, [], 'the current step stays in view while zooming');
  assert.equal((await player.evaluate(archView)).toVisible, true, 'destination in view after zooming');

  // Switching while a step is still moving keeps the moving packet in view, not the place it will arrive at.
  const mid = await player.evaluate(async el => {
    const root = el.shadowRoot, canvas = root.querySelector('.fp-canvas'), packet = root.querySelector('[data-r="packet"]');
    root.querySelector('[data-f="all"]').click();
    el.step(1);
    await new Promise(r => setTimeout(r, 600));
    el.step(14); // n0 → n13, across the whole map
    await new Promise(r => setTimeout(r, 150));
    root.querySelector('[data-f="follow"]').click();
    const out = [], deadline = performance.now() + 3000;
    let frames = 0;
    while (true) {
      await new Promise(requestAnimationFrame);
      if (packet.getAttribute('visibility') === 'hidden') break;
      frames++;
      const c = canvas.getBoundingClientRect(), p = packet.getBoundingClientRect(), x = p.left + p.width / 2;
      if (x < c.left || x > c.left + canvas.clientWidth) out.push(Math.round(x - c.left));
      if (performance.now() > deadline) throw new Error('Arrow did not arrive');
    }
    return { out, frames };
  });
  assert.ok(mid.frames > 5, 'switched while the packet was still moving');
  assert.deepEqual(mid.out, [], 'moving packet stays in view through the switch');
  await page.waitForTimeout(200);
  assert.equal((await player.evaluate(archView)).toVisible, true, 'the whole wide destination is in view on arrival');

  // The attribute switches it from outside, and the sequence view has no switch.
  await player.evaluate(el => el.setAttribute('fit', 'all'));
  await page.waitForTimeout(600); // the transition
  assert.ok((await player.evaluate(archView)).overflow <= 0, 'fit="all" set later applies');
  await player.locator('[data-v="sequence"]').click();
  assert.equal((await player.evaluate(archView)).switchShown, false, 'no switch in the sequence view');
});

test('fit="all" opens fitted, and the switch is left out where the diagram already fits', async t => {
  const page = await pageFor(t);
  await page.setViewportSize({ width: 375, height: 812 });
  const warnings = [];
  page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()); });
  await page.evaluate(bundle => {
    const small = { system: { specVersion: 1, name: 'Small', layers: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }], nodes: [{ id: 'a', label: 'a', layer: 'a', row: 0 }, { id: 'b', label: 'b', layer: 'b', row: 0 }] },
      flows: [{ specVersion: 1, id: 's', title: 'S', steps: [{ from: 'a', to: 'b', type: 'request', label: 'x' }] }] };
    const make = (id, data, fit) => { const p = document.createElement('flow-player'); p.id = id; if (fit) p.setAttribute('fit', fit); p.data = data; return p; };
    document.body.replaceChildren(make('wide', bundle, 'all'), make('small', small), make('odd', small, 'zoom'));
  }, wideBundle);
  await page.locator('#wide').locator('.fp-stage').waitFor();
  await page.waitForTimeout(250);
  const wide = await page.locator('#wide').evaluate(archView);
  assert.equal(wide.pressed, 'all');
  assert.ok(wide.overflow <= 0, `opens fitted: overflow ${wide.overflow}`);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.waitForTimeout(250);
  assert.equal((await page.locator('#small').evaluate(archView)).switchShown, false, 'nothing to switch when it fits');
  assert.ok(warnings.some(w => w.includes('zoom')), 'an unknown value is reported');
});

test('Enter on a focused glossary link navigates to its definition', async t => {
  const page = await pageFor(t, 'reservation/');
  const term = page.locator('.term[data-term]').first();
  await page.waitForFunction(() => document.querySelector('.term-pop'));
  const href = await term.getAttribute('href');
  await term.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(new URL(href, `${origin}${mount}reservation/`).href);
});

test('expanded diagrams exclude background links from keyboard focus and restore them on Escape', async t => {
  const page = await pageFor(t);
  const frame = page.locator('.flow-frame').first();
  await frame.locator('flow-player .fp').waitFor();
  await page.evaluate(() => { const el = document.createElement('a'); el.id = 'already-inert'; el.inert = true; document.body.append(el); });
  await frame.locator('.flow-focus').click();
  assert.equal(await frame.getAttribute('aria-modal'), 'true');
  const background = page.locator('.side a').first();
  await background.evaluate(el => el.focus());
  assert.equal(await frame.evaluate(el => el.contains(document.activeElement)), true);
  // Include all shadow-root controls and traverse past both ends.
  const count = await frame.locator('button, a, select, [tabindex="0"]').count();
  for (let i = 0; i < count + 5; i++) {
    await page.keyboard.press('Tab');
    assert.equal(await frame.evaluate(el => document.activeElement === document.body || el.contains(document.activeElement)), true);
  }
  await frame.locator('.flow-focus').focus();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await frame.evaluate(el => document.activeElement === document.body || el.contains(document.activeElement)), true);
  await page.keyboard.press('Escape');
  assert.equal(await frame.getAttribute('aria-modal'), null);
  assert.equal(await frame.locator('.flow-focus').evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#already-inert').evaluate(el => el.inert), true);
  await background.focus();
  assert.equal(await background.evaluate(el => el === document.activeElement), true);
});

test('directory pages work without JavaScript at the root and below a nested hosting prefix', async t => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  t.after(() => context.close());
  const page = await context.newPage();
  for (const prefix of ['/', mount]) {
    const checked = new Set();
    for (const file of files.filter(f => f.endsWith('/index.html') || f === 'index.html')) {
      const path = file.replace(/index\.html$/, '');
      const response = await page.goto(`${origin}${prefix}${path}`, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      assert.ok(await page.locator('main h1').count());
      assert.ok(await page.locator('.search').isHidden()); // it could do nothing without the script
      const refs = await page.locator('[href], [src], [data-src], [glossary-href]').evaluateAll(els => els.flatMap(el =>
        ['href', 'src', 'data-src', 'glossary-href'].flatMap(attr => (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean)
          .map(value => new URL(value, document.baseURI).href))));
      for (const ref of refs) {
        const url = new URL(ref);
        if (url.origin !== origin) continue;
        assert.ok(url.pathname.startsWith(prefix), `${file}: ${url.pathname} escapes ${prefix}`);
        if (url.hash && url.pathname === new URL(page.url()).pathname) {
          const id = decodeURIComponent(url.hash.slice(1));
          assert.ok(await page.locator('[id]').evaluateAll((els, id) => els.some(el => el.id === id), id), `${file}: missing #${id}`);
        }
        url.hash = '';
        if (checked.has(url.href)) continue;
        checked.add(url.href);
        const resource = await context.request.get(url.href);
        assert.equal(resource.status(), 200, `${file}: ${url.href}`);
        if (resource.headers()['content-type']?.startsWith('text/html')) assert.ok(url.pathname.endsWith('/'), `page link exposes .html: ${url}`);
      }
    }
  }
});

test('page swaps keep root, sibling, glossary and heading links correct from a deep entry URL', async t => {
  // Start without a player script: entering flows must load it relative to the destination page.
  const page = await pageFor(t, 'glossary/');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.evaluate(() => { window.navigationToken = 'same document'; });
  await page.locator('.side a[href$="/flows/"]').click();
  await page.waitForURL(u => u.pathname === mount + 'flows/');
  await page.locator('flow-player .fp').waitFor();
  assert.equal(await page.evaluate(() => window.navigationToken), 'same document');
  await page.locator('.side a[href$="/reservation/"]').click();
  await page.waitForURL(u => u.pathname === mount + 'reservation/');
  await page.locator('#page-flow .fp').waitFor();
  const term = page.locator('.term[data-term]').first();
  await term.hover();
  await page.locator('.term-pop-more').waitFor();
  assert.ok((await page.locator('.term-pop-more').getAttribute('href')).startsWith(`${origin}${mount}glossary/#term-`));
  const heading = page.locator('.toc a').first();
  const hash = await heading.getAttribute('href');
  await heading.click();
  await page.waitForURL(u => u.pathname === mount + 'reservation/' && u.hash === hash);
  assert.equal(await page.evaluate(() => window.navigationToken), 'same document');
  await page.locator('.brand').click();
  await page.waitForURL(`${origin}${mount}`);
  await page.goBack();
  await page.waitForURL(u => u.pathname === mount + 'reservation/');
  await page.locator('#page-flow .fp').waitFor();
  assert.equal(await page.evaluate(() => window.navigationToken), 'same document');
  await page.reload();
  await page.locator('#page-flow .fp').waitFor();
});

test('the search box finds a heading on another page and goes there in the same document', async t => {
  const page = await pageFor(t, 'glossary/');
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.evaluate(() => { window.navigationToken = 'same document'; });
  await page.keyboard.press('/');
  assert.ok(await page.locator('.search-input').evaluate(el => el === document.activeElement));
  // Full-width letters find the half-width word, and every word must appear.
  await page.keyboard.type('ＯＵＴＢＯＸ 再送');
  const first = page.locator('.search-results a').first();
  await first.waitFor();
  assert.equal(await first.getAttribute('aria-selected'), 'true');
  assert.ok(await first.locator('mark').count());
  const href = await first.getAttribute('href');
  assert.ok(href.startsWith(`${origin}${mount}`), href);
  await page.keyboard.press('Enter');
  await page.waitForURL(u => href === u.href);
  assert.equal(await page.evaluate(() => window.navigationToken), 'same document');
  assert.ok(await page.locator('.search-panel').isHidden());
  // Half-width kana with voiced marks find the full-width word.
  await page.locator('.search-input').fill('ｲﾍﾞﾝﾄ ｻｰﾋﾞｽ');
  await page.locator('.search-results a mark').first().waitFor();
  // The ids cannot be taken by a heading's anchor (## Search results → search-results).
  assert.equal(await page.locator('.search-input').getAttribute('aria-controls'), 'search:results');
  assert.ok((await page.locator('.search-results a').first().getAttribute('id')).startsWith('search:result-'));
  // Closed results keep no selection: Enter in the box does not open one.
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.search-panel').isHidden());
  assert.equal(await page.locator('.search-input').getAttribute('aria-activedescendant'), null);
  assert.equal(await page.locator('.search-results a[aria-selected="true"]').count(), 0);
  // A search typed just before the results are dismissed does not bring them back.
  await page.locator('.search-input').fill('');
  await page.locator('.search-input').pressSequentially('通知');
  await page.mouse.click(700, 500);
  await page.waitForTimeout(400);
  assert.ok(await page.locator('.search-panel').isHidden());
  // Back in the box, the same words show again from the top result.
  await page.locator('.search-input').focus();
  await page.locator('.search-panel').waitFor();
  assert.equal(await page.locator('.search-results a').first().getAttribute('aria-selected'), 'true');
  // Nothing found says so.
  await page.locator('.search-input').fill('存在しない言葉ぞなもし');
  await page.locator('.search-status', { hasText: '見つかりませんでした' }).waitFor();
});

test('page swaps open the folders above the destination and leave the others as the reader left them', async t => {
  const page = await pageFor(t, 'folders/');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.evaluate(() => { window.navigationToken = 'same document'; });
  const toggle = label => page.locator(`.side-toggle[aria-label="${label} の下のページ"]`);
  const state = async label => {
    const btn = toggle(label);
    const list = page.locator(`[id="${await btn.getAttribute('aria-controls')}"]`);
    return { expanded: await btn.getAttribute('aria-expanded'), folded: (await list.getAttribute('data-folded')) !== null };
  };
  // At the top every folder is folded; the 議事録 heading itself is the folder's link and toggle.
  for (const label of ['議事録', 'ガイド', '奥']) assert.deepEqual(await state(label), { expanded: 'false', folded: true }, label);
  assert.equal(await page.locator('.side a', { hasText: '議事録の一覧' }).count(), 0);
  // The reader opens ガイド; going to 議事録 (the heading) opens it and leaves ガイド open.
  await toggle('ガイド').click();
  await page.locator('.side-group a', { hasText: '議事録' }).click();
  await page.waitForURL(u => u.pathname === mount + 'folders/knowledge/');
  assert.deepEqual(await state('議事録'), { expanded: 'true', folded: false });
  assert.deepEqual(await state('ガイド'), { expanded: 'true', folded: false });
  // The reader folds both; a page under 議事録 opens it again, and ガイド stays folded.
  await toggle('議事録').click();
  await toggle('ガイド').click();
  await page.locator('main a', { hasText: 'A' }).first().click();
  await page.waitForURL(u => u.pathname === mount + 'folders/knowledge/a/');
  assert.deepEqual(await state('議事録'), { expanded: 'true', folded: false });
  assert.deepEqual(await state('ガイド'), { expanded: 'false', folded: true });
  // The reader folds 議事録; a page two folders down opens both folders above it, and 議事録 stays folded.
  await toggle('議事録').click();
  await page.locator('main a', { hasText: '奥の手引き' }).click();
  await page.waitForURL(u => u.pathname === mount + 'folders/guide/deep/y/');
  assert.deepEqual(await state('ガイド'), { expanded: 'true', folded: false });
  assert.deepEqual(await state('奥'), { expanded: 'true', folded: false });
  assert.deepEqual(await state('議事録'), { expanded: 'false', folded: true });
  assert.equal(await page.locator('.side a[aria-current="page"]').textContent(), '手引き Y');
  assert.equal(await page.evaluate(() => window.navigationToken), 'same document');
});

test('old .html links redirect to clean URLs and preserve queries and fragments', async t => {
  const page = await pageFor(t, 'flows.html?from=old#reservation');
  await page.waitForURL(`${origin}${mount}flows/?from=old#reservation`);
  await page.locator('flow-player .fp').waitFor();
  assert.equal(await page.locator('flow-player').evaluate(el => el.shadowRoot.querySelector('[aria-selected="true"]').dataset.id), 'reservation');
  await page.goto(`${origin}${mount}glossary.html?from=old#term-seat-lock`);
  await page.waitForURL(`${origin}${mount}glossary/?from=old#term-seat-lock`);
  await page.locator('#term-seat-lock').waitFor();
});

test('directory diagrams use carried JSON after navigation without fetching it from a wrong base', async t => {
  const page = await pageFor(t, 'glossary/');
  const requests = [];
  page.on('request', req => { if (new URL(req.url()).pathname.endsWith('.json')) requests.push(req.url()); });
  // architecture/transaction/ sits one folder deeper, so its JSON base differs from the others.
  for (const path of ['flows/', 'reservation/', 'admission/', 'waitlist/', 'architecture/', 'architecture/transaction/']) {
    await page.locator(`.side a[href$="/${path}"]`).click();
    await page.waitForURL(u => u.pathname === mount + path);
    if (path === 'admission/') await page.locator('decision-player .dp').first().waitFor();
    else await page.locator('flow-player .fp').first().waitFor();
    if (path === 'waitlist/') await page.locator('states-player .sp').first().waitFor();
  }
  assert.deepEqual(requests, []);
});

test('a foldable heading folds its groups, by its name or its toggle', async t => {
  const page = await pageFor(t, '');
  const toggle = page.getByRole('button', { name: 'デモ の下のページ' });
  const inside = page.locator('.side a[href$="/reservation/"]');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await inside.isVisible(), true);
  await page.locator('.side-section-name', { hasText: 'デモ' }).click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await inside.isVisible(), false);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await inside.isVisible(), true);
});

test('foldable headings fold on a site without folders, and open: false starts closed', async t => {
  const page = await pageFor(t, 'flat/');
  const toggle = page.getByRole('button', { name: '資料 の下のページ' });
  const inside = page.locator('.side a[href$="/a/"]');
  assert.equal(await toggle.isVisible(), true);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await inside.isVisible(), false);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await inside.isVisible(), true);
});

test('moving between the root and directories never loads the site script twice', async t => {
  const page = await pageFor(t, '');
  const requests = [];
  page.on('request', req => { if (new URL(req.url()).pathname.endsWith('/site.js')) requests.push(req.url()); });
  for (const path of ['flows/', '', 'glossary/', '']) {
    if (path) await page.locator(`.side a[href$="/${path}"]`).click();
    else await page.locator('.brand').click();
    await page.waitForURL(u => u.pathname === mount + path);
    await page.waitForFunction(() => !document.body.classList.contains('nav-busy'));
    await page.locator('.menu-btn').evaluate(el => el.click());
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('menu-open')), true);
    await page.locator('.menu-btn').evaluate(el => el.click());
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('menu-open')), false);
  }
  assert.deepEqual(requests, []);
});

test('a height-capped sequence only scrolls across its drawn participants', async t => {
  const page = await pageFor(t, 'aws-architecture/');
  await page.setViewportSize({ width: 1280, height: 720 });
  // The page's own flow comes first; the page also embeds a second player further down.
  await page.getByRole('button', { name: '図だけを大きく見る' }).first().click();
  const player = page.locator('#page-flow');
  await player.locator('[data-v="sequence"]').click();
  await player.evaluate(el => el.step(6));

  const canvas = player.locator('.fp-canvas');
  const participant = player.locator('.seqhead');
  const edge = await canvas.boundingBox();
  const first = await participant.first().boundingBox();
  const leftGap = first.x - edge.x;
  assert.ok(leftGap >= 0 && leftGap < 40, `first participant gap: ${leftGap}px`);

  // Step 17 reaches the last participant and should scroll there without a large trailing gap.
  await player.evaluate(el => el.step(17));
  assert.ok(await canvas.evaluate(el => el.scrollLeft) > 0);
  const last = await participant.last().boundingBox();
  const rightGap = edge.x + edge.width - last.x - last.width;
  assert.ok(rightGap >= 0 && rightGap < 28, `last participant gap: ${rightGap}px`);
});

test('state boxes grow around centered labels and transitions end at the new edges', async t => {
  const page = await pageFor(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await delayedPlayer(page, 'states-player');
  const spec = JSON.parse(readFileSync(join(site.root, site.flowsDir, 'reservation-states.json'), 'utf8'));
  delete spec.glossary;
  const offered = spec.states.find(state => state.id === 'offered');
  offered.label = '案内中・20分取り置き（Waiting for confirmation）';
  await respond(page, 'old.json', spec);
  const player = page.locator('#subject');
  const state = player.locator('.st[data-s="offered"]');
  await state.waitFor({ state: 'attached' });
  const layout = await state.evaluate(el => {
    const root = el.getRootNode();
    const { x: boxX, width } = el.querySelector('rect').getBBox();
    const { x: dotX, width: dotWidth } = el.querySelector('.dot').getBBox();
    const { x: labelX, width: labelWidth } = el.querySelector('text').getBBox();
    const sameColumn = root.querySelector('.st[data-s="expired"] rect').getBBox();
    const shortLabel = root.querySelector('.st[data-s="expired"] text').getBBox();
    const next = root.querySelector('.st[data-s="confirmed"] rect').getBBox();
    const path = root.querySelector('.ed[data-t="offer"] .line');
    return {
      width,
      shortWidth: sameColumn.width,
      aligned: boxX + width / 2 === sameColumn.x + sameColumn.width / 2,
      labelOffset: labelX + labelWidth / 2 - (boxX + width / 2),
      shortLabelOffset: shortLabel.x + shortLabel.width / 2 - (sameColumn.x + sameColumn.width / 2),
      dotGap: labelX - dotX - dotWidth,
      rightPad: boxX + width - labelX - labelWidth,
      columnGap: next.x - boxX - width,
      arrowGap: boxX - path.getPointAtLength(path.getTotalLength()).x,
    };
  });
  assert.ok(layout.width > layout.shortWidth);
  assert.ok(layout.aligned);
  assert.ok(Math.abs(layout.labelOffset - 8) <= 1 && Math.abs(layout.shortLabelOffset - 8) <= 1, JSON.stringify(layout));
  assert.ok(layout.dotGap >= 8 && layout.rightPad >= 8, JSON.stringify(layout));
  assert.ok(layout.columnGap > 30 && layout.arrowGap > 0 && layout.arrowGap < 15, JSON.stringify(layout));
  await player.locator('.step[data-k="1"]').click();
  await page.waitForFunction(() => document.querySelector('#subject').shadowRoot.querySelector('.stage').scrollLeft > 0);
});

// Every diagram in the published sample must load, including the second map inside the API.
test('the fictional sample renders all diagrams and its cases and scenarios remain operable', async t => {
  for (const path of ['architecture/', 'aws-architecture/', 'reservation/', 'admission/', 'waitlist/', 'notifications/', 'architecture/transaction/']) {
    const page = await pageFor(t, path);
    for (const player of await page.locator('flow-player, decision-player, states-player').all()) {
      await player.locator('.fp, .dp, .sp').waitFor();
      assert.equal(await player.locator('.fp-error, .issues').count(), 0, path);
      if (await player.locator('.fp').count()) {
        const tabs = player.locator('.fp-tab');
        for (let i = 0; i < Math.max(1, await tabs.count()); i++) {
          if (await tabs.count() && await tabs.nth(i).isVisible()) await tabs.nth(i).click();
          await player.locator('.fp-seg').last().click();
          const count = await player.locator('.fp-seg').count();
          assert.match(await player.locator('[data-r="nowCount"]').textContent(), new RegExp(`STEP ${count} / ${count}`));
        }
      } else if (await player.locator('.dp').count()) {
        for (const button of await player.locator('button.case').all()) {
          await button.click();
          assert.equal(await button.getAttribute('aria-pressed'), 'true');
          assert.ok((await player.locator('.result .v').textContent()).trim());
        }
      } else {
        for (const button of await player.locator('button.chip').all()) {
          await button.click();
          await player.locator('.steps .step').last().click();
          assert.equal(await button.getAttribute('aria-pressed'), 'true');
          assert.ok((await player.locator('.st.now text').textContent()).trim());
        }
      }
    }
  }
});
