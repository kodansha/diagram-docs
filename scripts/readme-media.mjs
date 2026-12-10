// README の静止画（docs/readme/*.png）を作り直す。見た目を変えたら流す。動画は readme-video.mjs。
// 使うもの: インストール済みの Google Chrome（CHROME_PATH で別の Chromium も可）。
//   corepack pnpm build && node scripts/readme-media.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openExampleSite, repo, staticHeader } from './lib/example-site.mjs';

const out = join(repo, 'docs/readme');
mkdirSync(out, { recursive: true });
const site = await openExampleSite();

try {
  const still = async (path, name, target, prepare) => {
    const page = await site.browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
    await page.goto(`${site.origin}/${path}`);
    await page.waitForTimeout(1200);
    await page.addStyleTag({ content: staticHeader });
    const el = target ? page.locator(target).first() : null;
    if (el) await el.scrollIntoViewIfNeeded();
    if (prepare) await prepare(page, el);
    await page.waitForTimeout(600);
    await (el ?? page).screenshot({ path: join(out, name) });
    await page.close();
  };
  await still('aws-architecture/', 'aws-architecture.png', 'flow-player .fp-svg', async page => {
    await page.getByRole('button', { name: '図だけを大きく見る' }).first().click();
    await page.locator('flow-player').first().evaluate(el => {
      el.step(21);
      // 静止画では経路を残し、サービス名に重なるステップの吹き出しだけを隠す。
      const style = document.createElement('style');
      style.textContent = '.pill { visibility: hidden }';
      el.shadowRoot.append(style);
    });
  });
  await still('flows/', 'docs-site.png', null, async page => {
    await page.locator('flow-player').evaluate(el => el.step(5, 'reservation'));
    await page.locator('flow-player [data-r="all"]').check();
  });
  await still('admission/', 'decision-player.png', 'decision-player', async page => {
    await page.locator('decision-player button.case').nth(2).click();
  });
  await still('waitlist/', 'states-player.png', 'states-player', async page => {
    const state = page.locator('states-player');
    await state.locator('button.chip').first().click();
    await state.locator('.steps .step').nth(2).click();
  });
  await still('aws-architecture/', 'glossary-drawer.png', null, async page => {
    const diagram = page.locator('flow-player').first();
    await diagram.locator('.fp-svg').waitFor();
    await page.getByRole('button', { name: '図だけを大きく見る' }).first().click();
    await diagram.evaluate(el => el.step(7));
    await diagram.locator('g.has-term', { has: page.locator('title', { hasText: /^申込 API:/ }) }).click();
    await diagram.locator('[data-r="drawer"]:not([hidden])').waitFor();
  });
} finally {
  await site.close();
}
console.log(`wrote ${out}`);
