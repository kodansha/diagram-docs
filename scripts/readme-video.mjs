// README のデモ動画（docs/readme/demo.mp4）を作り直す。架空のイベント申込サービス「つどい」の資料サイトを操作しながら撮り、
// 既定は字幕付き・音声なし。ナレーションを付ける場合は Google Cloud Text-to-Speech（TTS=google）か Amazon Polly（TTS=polly）。
// 使うもの: インストール済みの Google Chrome、ffmpeg。音声なしなら外部認証は不要。
//   corepack pnpm build && TTS=google GOOGLE_CLOUD_PROJECT=<プロジェクト> node scripts/readme-video.mjs
//   corepack pnpm build && TTS=polly AWS_PROFILE=your-profile node scripts/readme-video.mjs
// 声は TTS_VOICE で変えられる。音声は文ごとに作って node_modules/.cache/readme-video/ に取っておき、文が変わらなければ作り直さない。
// BGM は Google の Lyria（Vertex AI）で作り、同じ所に取っておく。BGM=0 で付けない。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import demoConfig from '../diagram-docs.config.mjs';
import { openExampleSite, repo } from './lib/example-site.mjs';

const TTS = process.env.TTS ?? 'none';
const VOICE = process.env.TTS_VOICE ?? { google: 'ja-JP-Chirp3-HD-Puck', polly: 'Kazuha' }[TTS];
const REGION = process.env.AWS_REGION ?? 'ap-northeast-1';
const GAP = 0.3; // 文と文の間（秒）
const GAIN = TTS === 'polly' ? '6dB' : '0dB'; // Polly の声は小さいので上げる（Google はそのままで十分大きい）
const LEAD = 0.4; // 場面が始まってからナレーションが始まるまで（秒）
const TAIL = 0.9; // ナレーションが終わってから次の場面まで（秒）
const W = 1920, H = 1080;
const CAPTION_BAND = 66; // 拡大表示の下に確保する字幕の高さ（録画時の CSS px）。
// 資料のヘッダーと、動画の表紙・締めで同じ製品名の書体を使う。
const wordmarkStyle = `color: ${demoConfig.brandColors}; font-family: var(--font, "Inter", "Noto Sans JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", system-ui, sans-serif);
  font-weight: 700; letter-spacing: .01em; -webkit-font-smoothing: antialiased`;
// BGM: Lyria に渡す指示。約 33 秒の曲を、つなぎ目を重ねながら繰り返して動画の長さにする。
const MUSIC = {
  prompt: 'Calm modern tech background music for a product demo video, soft electronic pads, light plucked synth arpeggio, gentle beat, 100 BPM, optimistic and unobtrusive, instrumental',
  negative_prompt: 'vocals, singing, heavy drums, distortion, aggressive',
  seed: 7,
};
const MUSIC_VOLUME = 0.2; // ナレーションより 14dB ほど下げる。声が出ている間は、さらに自動で下げる

function titleCard(content, css = '', head = '') {
  return `<!doctype html><html lang="ja"><meta charset="utf-8">${head}<style>
    * { box-sizing: border-box }
    body { margin: 0; color: #0f172a; background: #f4f7fb; font-family: "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif }
    main { min-height: 100vh; max-width: 1280px; margin: auto; padding: 72px; display: grid; align-items: center }
    h1, p { margin: 0 }
    h1 { font-size: 56px; line-height: 1.25; letter-spacing: -.025em }
    p { font-size: 22px; line-height: 1.65; color: #475569 }
    ${css}
  </style><main>${content}</main></html>`;
}

function productCard(ending = false) {
  const copy = ending ? `
    <div class="wordmark">diagram-docs</div>
    <h1>デモを手元で試す</h1>
    <code>corepack pnpm docs:dev</code>
    <p>開発手順は README にあります。</p>
  ` : `
    <h1 class="wordmark">diagram-docs</h1>
    <p>システムの動きを、<br>図の上で追える。</p>
  `;
  return titleCard(`
    <header class="${ending ? 'closing' : 'cover'}">${copy}</header>
    <div class="diagram ${ending ? 'complete' : ''}" aria-hidden="true">
      <i class="edge input-edge"></i>
      <i class="edge branch"></i>
      <i class="edge upper"></i>
      <i class="edge lower"></i>
      <span class="node input">入力</span>
      <span class="node process">処理</span>
      <span class="node storage">保存</span>
      <span class="node notify">通知</span>
      <i class="packet"></i>
    </div>
  `, `
    :root { --line: #a5b4c9; --request: #2f5bd3; --response: #12805b }
    main { padding: 0 78px; grid-template-columns: minmax(0, 1fr) 548px; gap: 38px }
    .wordmark { ${wordmarkStyle} }
    .cover .wordmark { font-size: 75px; line-height: 1; margin-bottom: 26px }
    .cover p { font-size: 34px; line-height: 1.48; font-weight: 600; letter-spacing: -.035em }
    .closing .wordmark { font-size: 28px; line-height: 1; margin-bottom: 23px }
    .closing h1 { font-size: 45px; font-weight: 700; margin-bottom: 25px }
    .closing code { display: inline-block; padding: 14px 17px; border: 1px solid #bddbcf; border-radius: 8px;
      background: #edf7f3; color: #0b6649; font: 600 24px/1.4 ui-monospace, SFMono-Regular, monospace }
    .closing p { font-size: 17px; letter-spacing: .025em; margin-top: 18px }
    .diagram { --signal: var(--request); position: relative; height: 382px; isolation: isolate;
      background: radial-gradient(circle, #dce4ef 1px, transparent 1px) center / 20px 20px, #fff;
      border-radius: 18px; box-shadow: inset 0 0 0 1px #d8dfeb }
    .diagram.complete { --signal: var(--response) }
    .node { position: absolute; display: flex; align-items: center; gap: 11px; padding-left: 17px;
      width: 108px; height: 54px; border-radius: 10px; border: 1px solid var(--line);
      background: #fff; font-size: 17px; font-weight: 600 }
    .node::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--line) }
    .input { left: 57px; top: 163px }
    .process { left: 219px; top: 163px }
    .storage { left: 391px; top: 77px }
    .notify { left: 391px; top: 249px }
    .process, .diagram:not(.complete) .storage, .complete .notify {
      border-color: var(--signal); background: color-mix(in srgb, var(--signal) 6%, white) }
    .process::before, .diagram:not(.complete) .storage::before, .complete .notify::before { background: var(--signal) }
    .edge { position: absolute; color: var(--line) }
    .input-edge, .branch { height: 2px; background: currentColor; top: 189px }
    .input-edge { left: 165px; width: 47px; color: var(--signal) }
    .branch { left: 327px; width: 34px; color: var(--signal) }
    .upper, .lower { left: 359px; width: 25px; height: 87px; border-left: 2px solid }
    .upper { top: 103px; border-top: 2px solid; border-top-left-radius: 13px }
    .lower { top: 190px; border-bottom: 2px solid; border-bottom-left-radius: 13px }
    .diagram:not(.complete) .upper, .complete .lower { color: var(--signal) }
    .input-edge::after, .upper::after, .lower::after { content: ""; position: absolute; right: 0;
      width: 7px; height: 7px; border: solid currentColor; border-width: 2px 2px 0 0; transform: rotate(45deg) }
    .input-edge::after { top: -3px }.upper::after { top: -5px }.lower::after { bottom: -5px }
    .packet { position: absolute; left: 0; top: 0; width: 9px; height: 9px; border-radius: 50%;
      background: var(--signal); box-shadow: 0 0 0 6px color-mix(in srgb, var(--signal), transparent 79%);
      offset-path: path("M 179 190 H 208"); offset-distance: 0 }
    .complete .packet { offset-path: path("M 360 190 V 263 Q 360 276 373 276 H 383"); offset-distance: 83% }
    .playing .packet { animation: travel 1.75s ease-in-out both }
    @keyframes travel {
      30% { offset-distance: 100%; opacity: 1 }
      34% { offset-path: path("M 179 190 H 208"); offset-distance: 100%; opacity: 0 }
      40% { offset-path: path("M 333 190 H 360 V 117 Q 360 104 373 104 H 383"); offset-distance: 0; opacity: 0 }
      47% { opacity: 1 }
      100% { offset-path: path("M 333 190 H 360 V 117 Q 360 104 373 104 H 383"); offset-distance: 100% }
    }
  `, '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+JP:wght@400;500;600&display=swap">');
}

const openingDiagram = readFileSync(join(repo, 'docs/readme/opening-architecture.svg')).toString('base64');
const introCard = titleCard(`
  <header>
    <p class="context">従来のシステム構成図</p>
    <h1>構成図だけで、システムの動きまで説明できる？</h1>
    <p class="question">どの順番で動く？ 何を渡す？ どの応答を待つ？</p>
  </header>
  <figure>
    <img src="data:image/svg+xml;base64,${openingDiagram}" alt="ブラウザ、AWS 上の申込 API と DB、通知ワーカー、外部メール配信を結んだ構成図">
  </figure>
`, `
  main { padding: 48px 60px; align-content: center; gap: 32px }
  .context { font-size: 16px; font-weight: 600; margin-bottom: 14px }
  h1 { font-size: 49px }
  .question { margin-top: 13px; font-size: 23px }
  figure { margin: 0; padding: 28px 16px; border: 1px solid #d8dfeb; border-radius: 14px; background: #fff }
  figure img { display: block; width: 100%; height: auto }
`);

// 台本。`<sub alias="読み">表記</sub>` は読み上げに読みを教え、字幕には表記を出す。文末で音声と字幕を切り替える。
const scenes = [
  {
    card: productCard(),
    duration: 2.6,
    poster: true,
    async act(page) {
      await page.evaluate(() => document.body.classList.add('playing'));
    },
  },
  {
    say: '初めて見るシステムの構成図を渡されて、「で、どこから動くんだろう？」と思ったこと、ありませんか？ どのサービスに何を渡して、どの応答を待つのか。そこまで分かると、システムの動きが見えてきます。',
    card: introCard,
    async act() {},
  },
  {
    say: '<sub alias="ダイアグラムドックス">diagram-docs</sub>なら、構成図を再生して、処理の順番や通信の中身を図の上で追えます。',
    page: './',
    async setup(page) {
      await page.getByRole('button', { name: /図だけを大きく見る/ }).click();
      const diagram = player(page);
      await diagram.locator('.fp-stage').waitFor();
      await diagram.evaluate(el => {
        const title = document.createElement('div');
        title.className = 'recording-flow-title';
        title.innerHTML = '<strong>diagram-docs</strong><span hidden>イベント申込の構成図</span>';
        el.closest('.flow-frame').prepend(title);
        const style = document.createElement('style');
        style.textContent = `
          .fp-drawer { max-height: calc(100vh - var(--fp-drawer-top, 16px) - 16px - var(--caption-band)) }
          .recording-guide .fp-panel > :not(.recording-guide-card) { display: none }
          .recording-guide :is([data-r="hist"], [data-r="trail"]) { opacity: .3 }
          .recording-guide :is([data-r="pill"], [data-r="packet"]) { visibility: hidden }
          .recording-guide [data-r="nodes"] .node { opacity: .38; transition: opacity .25s }
          .recording-guide [data-r="nodes"] .recording-highlight { opacity: 1 }
          .recording-guide [data-r="nodes"] .recording-highlight .box { fill: #eff6ff; stroke: #2563eb; stroke-width: 2.5 }
        `;
        el.shadowRoot.append(style);
        el.step(5);
      });
      await page.mouse.move(0, 0);
    },
    async act() {},
  },
  {
    say: 'これは、イベントの申込を受け付けるシステムです。左のブラウザから申し込みます。中央の申込<sub alias="エーピーアイ">API</sub>がデータベースに内容を保存します。下の通知ワーカーは、確認メールを送る担当です。では、ブラウザに「参加確定」が表示されるのは、どの時点でしょう？',
    async setup(page) {
      await page.locator('.recording-flow-title span').evaluate(el => { el.hidden = false; });
      await player(page).evaluate(el => {
        const root = el.shadowRoot;
        root.querySelector('.fp').classList.add('recording-guide');
        const card = document.createElement('div');
        card.className = 'fp-card recording-guide-card';
        card.innerHTML = '<p class="fp-label">イベントの申込受付</p><p class="fp-note">申込の受付と確認メールの送信</p>';
        root.querySelector('.fp-panel').append(card);
      });
    },
    async act(page, ui, cue) {
      const beats = [
        { nodes: ['ブラウザ'], title: 'ブラウザ', note: '参加者がイベントに申し込む' },
        { nodes: ['申込 API', 'Amazon RDS'], title: '申込 API とデータベース', note: '申込の内容を保存する' },
        { nodes: ['通知ワーカー'], title: '通知ワーカー', note: '確認メールを送る' },
        { nodes: ['ブラウザ'], title: 'ブラウザ', note: '参加確定が表示されるのはいつ？' },
      ];
      const diagram = player(page);
      for (const [i, beat] of beats.entries()) {
        await cue(i + 1);
        await diagram.evaluate((el, { nodes, title, note }) => {
          const root = el.shadowRoot;
          let found = 0;
          for (const node of root.querySelectorAll('[data-r="nodes"] .node')) {
            const selected = nodes.includes(node.querySelector('.t')?.textContent);
            node.classList.toggle('recording-highlight', selected);
            if (selected) found++;
          }
          if (found !== nodes.length) throw new Error('案内するノードが見つかりません');
          root.querySelector('.recording-guide-card .fp-label').textContent = title;
          root.querySelector('.recording-guide-card .fp-note').textContent = note;
        }, beat);
      }
    },
  },
  {
    say: '再生すると、ブラウザからの申込が<sub alias="エーピーアイ">API</sub>に届きます。<sub alias="エーピーアイ">API</sub>はその内容をデータベースに保存します。保存が完了すると参加が確定します。確認メールは、この時点では送信待ちです。そして参加確定の応答がブラウザまで戻ります。',
    async setup(page) {
      await player(page).evaluate(el => {
        el.shadowRoot.querySelector('.fp').classList.remove('recording-guide');
        el.shadowRoot.querySelector('.recording-guide-card').remove();
      });
    },
    async act(page, ui, cue) {
      const diagram = player(page);
      await diagram.locator('[data-r="speed"]').selectOption('2');
      await ui.click(diagram.locator('[data-r="play"]'));
      await diagram.locator('[data-r="nowLabel"]').filter({ hasText: /^201 Created$/ }).waitFor();
      await pause(page, ui);
      await cue(4);
      await ui.click(diagram.locator('[data-r="next"]'));
      await ui.click(diagram.locator('[data-r="next"]'));
      await diagram.locator('[data-r="nowLabel"]').filter({ hasText: /^参加確定を表示$/ }).waitFor();
    },
  },
  {
    say: '何を渡したかは、矢印の吹き出しを押すと読めます。リクエストの<sub alias="ジェイソン">JSON</sub>も、データベースに送る<sub alias="エスキューエル">SQL</sub>も、図の上で確認できます。',
    async act(page, ui) {
      await pause(page, ui);
      const diagram = player(page);
      for (const step of [5, 8]) {
        await diagram.evaluate((el, n) => el.step(n), step);
        await ui.click(diagram.locator('[data-r="pill"]'));
        await page.waitForTimeout(1600);
        await ui.click(diagram.locator('[data-r="inspClose"]'));
      }
    },
  },
  {
    say: '同じ処理をシーケンス図に切り替えると、どの応答を待って次に進むのかが分かります。',
    async act(page, ui) {
      const diagram = player(page);
      await ui.click(diagram.locator('[data-v="sequence"]'));
      await diagram.evaluate(el => el.step(5));
      await ui.click(diagram.locator('[data-r="play"]'));
    },
  },
  {
    say: '初めて読む人が迷うのは、処理の順番だけではありません。このサービスは、ここで何をしているんでしょう？ このシステムでは、申込<sub alias="エーピーアイ">API</sub>を<sub alias="イーシーエス オン ファーゲート">ECS on Fargate</sub>で動かしています。',
    async act(page, ui, cue) {
      await pause(page, ui);
      const diagram = player(page);
      await ui.click(diagram.locator('[data-v="architecture"]'));
      await diagram.evaluate(el => el.step(7));
      await cue(1);
      await ui.click(diagram.locator('g.has-term', { has: page.locator('title', { hasText: /^申込 API:/ }) }));
      await diagram.getByRole('heading', { name: 'Amazon ECS on Fargate', exact: true }).waitFor();
    },
  },
  {
    say: 'では、満席でも、すでに申込済みなら？ 入力例を切り替えると、どの規則で受付の結果が決まるかを比べられます。',
    page: 'admission/',
    viewport: { width: 1280, height: 1600 },
    focus: 'decision-player',
    async act(page, ui) {
      const cases = page.locator('decision-player').first().locator('button.case');
      for (const i of [0, 2, 3]) {
        await page.waitForTimeout(700);
        await ui.click(cases.nth(i));
      }
    },
  },
  {
    say: 'キャンセル待ちの案内に返事がなければ？ シナリオを切り替えて、参加確定と期限切れの二つの結末を追えます。',
    page: 'waitlist/',
    viewport: { width: 1280, height: 1440 },
    focus: 'states-player',
    focusGrowth: 100, // 再生中に状態の説明欄が伸びても、字幕が重ならないようにする。
    async act(page, ui) {
      const diagram = page.locator('states-player').first();
      await ui.click(diagram.locator('button.chip').first());
      await page.waitForTimeout(2400);
      await ui.click(diagram.locator('button.chip').nth(1));
    },
  },
  {
    say: 'このチームでいう「取り置き」って何でしょう？ ここでは、キャンセル待ちの人が返事をするまで、席を20分確保することです。サービスの役割や独自のルールを用語として定義しておけば、初めて読む人も図を見ながら意味を確かめられます。',
    page: 'waitlist/',
    async setup(page) {
      const diagram = page.locator('states-player').first();
      await diagram.locator('.stage').waitFor();
      await diagram.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      // 初回の自動再生で案内状態に入ってから、そのステップに止めて用語リンクを残す。
      const offerStep = diagram.locator('button.step[data-k="1"]');
      await offerStep.and(diagram.locator('.step.now')).waitFor();
      await offerStep.click();
      await diagram.getByRole('link', { name: '20分間の取り置きを用語集で読む' }).waitFor();
    },
    async act(page, ui, cue) {
      const diagram = page.locator('states-player').first();
      await cue(1);
      await ui.click(diagram.getByRole('link', { name: '20分間の取り置きを用語集で読む' }));
      await page.waitForURL(url => url.pathname.endsWith('/glossary/') && url.hash === '#term-offer');
      await page.getByRole('heading', { name: '20分間の取り置き', exact: true }).waitFor();
    },
  },
  {
    say: '<sub alias="リードミー">README</sub>の開発手順に沿って起動すると、同じ図を操作できます。',
    card: productCard(true),
    async act() {},
  },
];

const player = page => page.locator('flow-player').first();
// 再生中なら止める（最後まで進んでいれば、ボタンは「もう一度」なので押さない）。
async function pause(page, ui) {
  const play = player(page).locator('[data-r="play"]');
  if ((await play.innerText()).includes('一時停止')) await ui.click(play);
}
const caption = say => say.replace(/<sub alias="[^"]*">([^<]*)<\/sub>/g, '$1');

// --- ナレーション ---
const cacheDir = join(repo, 'node_modules/.cache/readme-video');
mkdirSync(cacheDir, { recursive: true });
const seconds = file => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
const sentences = say => say.split(/(?<=[。！？])(?![」』])/).map(s => s.trim()).filter(Boolean)
  .map(s => ({ ssml: s, read: s.replace(/<sub alias="([^"]*)">[^<]*<\/sub>/g, '$1'), text: caption(s) }));

let googleToken;
const googleProject = process.env.GOOGLE_CLOUD_PROJECT;
function googleAccessToken() {
  if (!googleToken) {
    try {
      googleToken = execFileSync('gcloud', ['auth', 'print-access-token'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    } catch {
      googleToken = execFileSync('gcloud', ['auth', 'application-default', 'print-access-token']).toString().trim();
    }
  }
  return googleToken;
}

async function synth(sentence) {
  const key = createHash('sha1').update(`${TTS}\n${TTS === 'google' ? googleProject : ''}\n${VOICE}\n${sentence.ssml}`).digest('hex').slice(0, 16);
  const mp3 = join(cacheDir, `${TTS}-${key}.mp3`);
  if (existsSync(mp3)) return mp3;
  if (TTS === 'polly') {
    execFileSync('aws', ['polly', 'synthesize-speech', '--region', REGION, '--engine', 'neural', '--voice-id', VOICE, '--text-type', 'ssml',
      '--text', `<speak>${sentence.ssml}</speak>`, '--sample-rate', '24000', '--output-format', 'mp3', mp3], { stdio: ['ignore', 'ignore', 'inherit'] });
  } else if (TTS === 'google') {
    // Chirp 3 HD の声は SSML を受け付けないので、読みに置き換えた文を渡す。
    if (!googleProject) throw new Error('GOOGLE_CLOUD_PROJECT を指定する（料金と API の有効化はそのプロジェクトに付く）');
    const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${googleAccessToken()}`, 'x-goog-user-project': googleProject, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text: sentence.read }, voice: { languageCode: 'ja-JP', name: VOICE }, audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000 } }),
    });
    if (!res.ok) throw new Error(`Text-to-Speech: ${res.status} ${await res.text()}`);
    writeFileSync(mp3, Buffer.from((await res.json()).audioContent, 'base64'));
  } else throw new Error(`TTS は google か polly: ${TTS}`);
  return mp3;
}

// 文ごとの音声を GAP 秒あけてつなぎ、字幕はそれぞれの文の頭で切り替える。
async function speak(say, n) {
  const parts = sentences(say);
  const files = [], captions = [];
  let at = 0;
  for (const [i, p] of parts.entries()) {
    const file = (TTS === 'none' || process.env.DRY) ? silence(p.text.length * 0.14) : await synth(p);
    files.push(file);
    captions.push({ text: p.text, at });
    at += seconds(file) + (i < parts.length - 1 ? GAP : 0);
  }
  const out = join(cacheDir, `scene${n}.wav`);
  const pads = files.map((_, i) => `[${i}:a]aresample=24000,aformat=channel_layouts=mono${i < files.length - 1 ? `,apad=pad_dur=${GAP}` : ''}[a${i}]`).join(';');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    `${pads};${files.map((_, i) => `[a${i}]`).join('')}concat=n=${files.length}:v=0:a=1[out]`, '-map', '[out]', out]);
  return { mp3: out, duration: seconds(out), captions };
}
// BGM を Lyria で作る（取ってあればそれを使う）。
async function music() {
  const key = createHash('sha1').update(JSON.stringify([googleProject, MUSIC])).digest('hex').slice(0, 16);
  const wav = join(cacheDir, `bgm-${key}.wav`);
  if (existsSync(wav)) return wav;
  if (!googleProject) throw new Error('BGM を作るには GOOGLE_CLOUD_PROJECT を指定する（Vertex AI の API を有効にしたプロジェクト）');
  const res = await fetch(`https://us-central1-aiplatform.googleapis.com/v1/projects/${googleProject}/locations/us-central1/publishers/google/models/lyria-002:predict`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${googleAccessToken()}`, 'x-goog-user-project': googleProject, 'Content-Type': 'application/json' },
    body: JSON.stringify({ instances: [MUSIC] }),
  });
  if (!res.ok) throw new Error(`Lyria: ${res.status} ${await res.text()}`);
  const { predictions } = await res.json();
  const audio = predictions?.[0]?.audioContent ?? predictions?.[0]?.bytesBase64Encoded;
  if (!audio) throw new Error('Lyria の応答に音声データがありません');
  writeFileSync(wav, Buffer.from(audio, 'base64'));
  return wav;
}

// 動画の音（ナレーション）に BGM を重ねる。曲は 2 秒ずつ重ねてつなぎ、頭と終わりはフェードし、声が出ている間は下げる。
function mixMusic(input, bgm, output) {
  const total = seconds(input), length = seconds(bgm), X = 2;
  const n = Math.max(1, Math.ceil((total + X) / (length - X)));
  const copies = Array.from({ length: n }, (_, i) => `[m${i}]`);
  let chain = `[1:a]aresample=48000,asplit=${n}${copies.join('')};`;
  let last = copies[0];
  for (let i = 1; i < n; i++) { chain += `${last}${copies[i]}acrossfade=d=${X}[x${i}];`; last = `[x${i}]`; }
  const filter = chain +
    `${last}atrim=0:${total.toFixed(3)},asetpts=N/SR/TB,volume=${MUSIC_VOLUME},afade=t=in:d=1.5,afade=t=out:st=${(total - 3).toFixed(3)}:d=3[bg];` +
    `[0:a]asplit=2[voice][key];[bg][key]sidechaincompress=threshold=0.03:ratio=4:attack=30:release=500[duck];` +
    `[voice][duck]amix=inputs=2:duration=first:normalize=0[a]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-i', bgm, '-filter_complex', filter,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', output]);
}

// TTS=none（既定）またはDRY=1: 外部APIを使わず、字幕を読む時間だけ無音を用意する。
function silence(duration) {
  const mp3 = join(cacheDir, `silent-${duration.toFixed(2)}.mp3`);
  if (!existsSync(mp3)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(duration), mp3]);
  return mp3;
}

// --- 画面の上に重ねるもの（字幕とカーソル） ---
const overlay = `
/* サイトのヘッダー（高さ 60px）は本物どおり上に残し、図へ飛んだときはその下で止める。 */
.flow-frame, decision-player, states-player { scroll-margin-top: 76px }
:root { --caption-band: ${CAPTION_BAND}px }
.flow-frame.focused { bottom: var(--caption-band); --fp-max-height: calc(100vh - 210px - var(--caption-band)) }
.recording-flow-title { position: fixed; top: 16px; left: 20px; display: flex; align-items: center; gap: 14px; pointer-events: none; color: #475569 }
.recording-flow-title strong { ${wordmarkStyle}; font-size: 23px }
.recording-flow-title span { padding-left: 14px; border-left: 1px solid #cbd5e1; font-size: 14px }
body.flow-focused::after { content: ""; position: fixed; inset: auto 0 0; height: var(--caption-band); background: var(--bg); z-index: 41; pointer-events: none }
#__cap { position: fixed; left: var(--cap-x, 50%); bottom: var(--cap-bottom, 14px); transform: translateX(-50%); box-sizing: border-box;
  width: max-content; max-width: var(--cap-max, calc(100vw - 48px)); padding: .4em 1.05em; border-radius: .57em;
  background: rgba(15, 23, 42, .9); color: #fff; font: 600 var(--cap-size, 21px)/1.5 "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif;
  text-align: center; white-space: nowrap; letter-spacing: .02em; z-index: 2147483647; pointer-events: none; box-shadow: 0 6px 24px rgba(0, 0, 0, .25) }
#__cap:empty { display: none }
#__cur { position: fixed; left: 0; top: 0; width: var(--cur, 26px); height: var(--cur, 26px); transform: translate(-50%, -50%); border-radius: 50%; background: rgba(37, 99, 235, .35);
  border: 2px solid rgba(37, 99, 235, .9); z-index: 2147483646; pointer-events: none; opacity: 0; transition: left .5s ease, top .5s ease, opacity .3s }
#__cur.on { opacity: 1 }
#__cur.tap { animation: __tap .45s ease-out }
@keyframes __tap { 0% { box-shadow: 0 0 0 0 rgba(37, 99, 235, .55) } 100% { box-shadow: 0 0 0 22px rgba(37, 99, 235, 0) } }`;
async function prepare(page) {
  await page.addStyleTag({ content: overlay });
  await page.evaluate(() => {
    for (const id of ['__cap', '__cur']) if (!document.getElementById(id)) document.body.append(Object.assign(document.createElement('div'), { id }));
  });
}
const ui = page => ({
  // カーソルを動かしてから押す。押した所が動画で分かるように。
  async click(locator, { direct = false } = {}) {
    await locator.scrollIntoViewIfNeeded();
    const b = await locator.boundingBox();
    await page.evaluate(([x, y]) => { const c = document.getElementById('__cur'); c.classList.add('on'); c.style.left = `${x}px`; c.style.top = `${y}px`; }, [b.x + b.width / 2, b.y + b.height / 2]);
    await page.waitForTimeout(550);
    await page.evaluate(() => { const c = document.getElementById('__cur'); c.classList.remove('tap'); void c.offsetWidth; c.classList.add('tap'); });
    if (direct) await locator.dispatchEvent('click'); else await locator.click();
    await page.waitForTimeout(250);
  },
});

// --- 撮る ---
const out = join(repo, 'docs/readme');
mkdirSync(out, { recursive: true });
// 録画（CDP の screencast）は Playwright の窓の指定を引き継がないので、ブラウザ自体を 1.5 倍で描かせる。
const site = await openExampleSite({ args: [`--force-device-scale-factor=${W / 1280}`] });
const parts = [];
let elapsed = 0, posterAt;
try {
  const DSF = W / 1280;
  const bgm = process.env.BGM !== '0' && TTS !== 'none' && !process.env.DRY ? await music() : null;
  let page;
  // SCENES=7,8 のように番号（1 から）を渡すと、その場面だけ撮って docs/readme/demo-partial.mp4 に書く（直すときの確かめ用）。
  const only = process.env.SCENES?.split(',').map(Number);
  // 場面は、page か card を持つ場面から始まる同じページの上で続く。
  const opener = i => { while (!scenes[i].page && !scenes[i].card) i--; return i; };
  // 選ばれた場面より前で、同じページを使う場面は、録画せずに操作だけ流して画面を同じ状態にする。
  const replay = i => only && !only.includes(i + 1) && only.some(k => k - 1 > i && opener(k - 1) <= i);
  const open = async (scene, viewport) => {
    // 窓の大きさを途中で変えると録画のコマの大きさが前のまま残ることがあるので、ページを開き直す。
    await page?.close();
    page = await site.browser.newPage({ viewport, deviceScaleFactor: DSF, colorScheme: 'light' });
    if (scene.card) await page.setContent(scene.card); else await page.goto(`${site.origin}/${scene.page}`);
    await page.waitForTimeout(1000);
    await page.evaluate(() => document.fonts.ready);
    await prepare(page);
  };
  for (const [n, scene] of scenes.entries()) {
    const viewport = scene.viewport ?? { width: 1280, height: 720 };
    if (replay(n)) {
      if (scene.page || scene.card) await open(scene, viewport);
      if (scene.setup) await scene.setup(page);
      await scene.act(page, ui(page), () => Promise.resolve());
      continue;
    }
    if (only && !only.includes(n + 1)) continue;
    const voice = scene.say ? await speak(scene.say, n) : { mp3: silence(scene.duration), captions: [] };
    const length = scene.duration ?? LEAD + voice.duration + TAIL;
    if (scene.page || scene.card) await open(scene, viewport);
    if (scene.setup) await scene.setup(page);
    // focus: その要素のまわり（24px あけて）だけを切り出して画面いっぱいに広げる。字幕とカーソルは、広げたあとに普段の大きさになるよう合わせる。
    let crop = null, padColor = 'white';
    if (scene.focus) {
      const el = page.locator(scene.focus).first();
      await el.evaluate(e => e.scrollIntoView({ block: 'start' }));
      const b = await el.boundingBox();
      const x = Math.max(0, b.x - 24), y = Math.max(0, b.y - 24);
      // 下に字幕の置き場（170px）をあけ、字幕が図にかぶらないようにする。
      const w = Math.min(viewport.width - x, b.width + 48);
      const h = Math.min(viewport.height - y, b.height + 48 + 170 + (scene.focusGrowth ?? 0));
      const s = Math.min(1280 / w, 720 / h);
      const even = v => Math.round(v * DSF / 2) * 2;
      crop = `crop=${even(w)}:${even(h)}:${even(x)}:${even(y)},`;
      padColor = await page.evaluate(() => { const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return '0x' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''); });
      await page.evaluate(([x, w, bottom, s]) => {
        const st = document.documentElement.style;
        st.setProperty('--cap-x', `${x + w / 2}px`); st.setProperty('--cap-bottom', `${bottom}px`); st.setProperty('--cap-max', `${w - 32 / s}px`);
        st.setProperty('--cap-size', `${21 / s}px`); st.setProperty('--cur', `${26 / s}px`);
      }, [x, w, viewport.height - (y + h) + 18 / s, s]);
      // 図より下（字幕の置き場）にページの続きが写らないよう、背景色で覆う。図の高さが変わったら追いかける。
      await el.evaluate(e => {
        const mask = Object.assign(document.createElement('div'), { id: '__mask' });
        mask.style.cssText = `position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483645; pointer-events: none; background: ${getComputedStyle(document.body).backgroundColor}`;
        document.body.append(mask);
        const follow = () => { mask.style.top = `${e.getBoundingClientRect().bottom + 24}px`; };
        follow();
        new ResizeObserver(follow).observe(e);
      });
    }
    await page.waitForTimeout(400);

    const dir = join(site.work, `scene${n}`);
    mkdirSync(dir);
    const frames = [];
    const cdp = await page.context().newCDPSession(page);
    // この接続にも窓の大きさを指定しないと、実際のウィンドウの大きさ（下が欠ける）で撮られる。
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: viewport.width, height: viewport.height, deviceScaleFactor: DSF, mobile: false });
    cdp.on('Page.screencastFrame', async f => {
      const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
      writeFileSync(file, Buffer.from(f.data, 'base64'));
      frames.push({ file, t: f.metadata.timestamp });
      await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: Math.round(viewport.width * DSF), maxHeight: Math.round(viewport.height * DSF) });
    const start = Date.now() / 1000;
    await page.evaluate(({ caps, lead, showCaptions }) => {
      const el = document.getElementById('__cap');
      el.textContent = '';
      if (!showCaptions) return;
      caps.forEach(c => setTimeout(() => {
        el.style.removeProperty('font-size');
        el.textContent = c.text;
        // 切り出し幅の狭い場面でも、字幕は1行のまま収める。
        const text = document.createRange();
        text.selectNodeContents(el);
        const width = text.getBoundingClientRect().width;
        const style = getComputedStyle(el);
        const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        if (width > room) el.style.fontSize = `${parseFloat(style.fontSize) * room / width}px`;
      }, (lead + c.at) * 1000));
    }, { caps: voice.captions, lead: LEAD, showCaptions: !scene.card });
    const cue = index => page.waitForTimeout(Math.max(0, (start + LEAD + voice.captions[index].at) * 1000 - Date.now()));
    await Promise.all([scene.act(page, ui(page), cue), page.waitForTimeout(length * 1000)]);
    await page.waitForTimeout(300);
    await cdp.send('Page.stopScreencast');
    await cdp.detach();
    await page.evaluate(() => { document.getElementById('__cap').textContent = ''; });
    if (!frames.length) throw new Error(`scene ${n}: no frames`);

    // コマを実時間どおりに並べ、ナレーションを LEAD 秒遅らせて重ねる。場面の長さは、操作が延びたらそのぶん延ばす。
    const end = Math.max(start + length, frames.at(-1).t + 0.5);
    const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - (i ? f.t : start)).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`;
    writeFileSync(join(dir, 'frames.txt'), list);
    const part = join(site.work, `part${n}.mp4`);
    const ms = Math.round(LEAD * 1000);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'frames.txt'), '-i', voice.mp3,
      '-filter_complex', `[0:v]fps=30,scale=${Math.round(viewport.width * DSF)}:${Math.round(viewport.height * DSF)},${crop ?? ''}scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${padColor},format=yuv420p[v];[1:a]volume=${GAIN},adelay=${ms}|${ms},apad,aresample=48000[a]`,
      '-map', '[v]', '-map', '[a]', '-t', (end - start).toFixed(3), '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', part]);
    parts.push(part);
    if (scene.poster) posterAt = elapsed + 0.5;
    elapsed += end - start;
    console.log(`scene ${n + 1}/${scenes.length}: ${(end - start).toFixed(1)}s`);
  }
  const listFile = join(site.work, 'parts.txt');
  writeFileSync(listFile, parts.map(p => `file '${p}'`).join('\n') + '\n');
  const target = join(out, only ? 'demo-partial.mp4' : 'demo.mp4');
  const joined = join(site.work, 'joined.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', joined]);
  if (bgm) mixMusic(joined, bgm, target);
  else execFileSync('cp', [joined, target]);
  // README にも動画の表紙を使う。
  if (!only) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', (posterAt ?? 0).toFixed(2), '-i', join(out, 'demo.mp4'), '-frames:v', '1', join(out, 'demo-poster.png')]);
} finally {
  await site.close();
}
console.log(`wrote ${join(out, process.env.SCENES ? 'demo-partial.mp4' : 'demo.mp4')}`);
