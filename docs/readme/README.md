# README の画像・動画の再生成

[ルート README](../../README.md) の画像と動画は、[examples/sekitori](../../examples/sekitori) の資料サイトから生成する。図やサイトの見た目を変えたら作り直す。以下のコマンドはリポジトリのルートで実行する。

## 準備

依存関係をインストールし、パッケージと見本の資料をビルドする。

```bash
corepack pnpm install
corepack pnpm build
```

インストール済みの Google Chrome を使う。別の Chromium を使う場合は、実行ファイルのパスを `CHROME_PATH` で指定する。

## 画像

```bash
node scripts/readme-media.mjs
```

[scripts/readme-media.mjs](../../scripts/readme-media.mjs) が、このフォルダの `aws-architecture.png`・`decision-player.png`・`states-player.png`・`glossary-drawer.png`・`docs-site.png` を更新する。

## 動画

Chrome に加え、`ffmpeg` と `ffprobe` が必要。既定は字幕付き・音声なしで、外部アカウントやAPIを使わず再生成できる。

```bash
node scripts/readme-video.mjs
```

音声を付ける場合だけ `TTS=google GOOGLE_CLOUD_PROJECT=your-project-id`、または `TTS=polly AWS_PROFILE=your-profile` を指定する。GoogleはText-to-Speech、PollyはAWS CLIの認証が必要。音声付きの既定のBGMはVertex AI（Lyria）で作るため、Google側のプロジェクト設定も必要。BGMを使わない場合は `BGM=0` を指定する。

[scripts/readme-video.mjs](../../scripts/readme-video.mjs) が [demo.mp4](demo.mp4) と `demo-poster.png` を更新する。台本と画面の操作はスクリプト内で管理する。

冒頭の静止図は [Mermaid のソース](opening-architecture.mmd) と [書き出した SVG](opening-architecture.svg) を同梱する。図を編集したときは [Mermaid CLI](https://github.com/mermaid-js/mermaid-cli) で SVG を更新する。

```bash
mmdc -i docs/readme/opening-architecture.mmd -o docs/readme/opening-architecture.svg -b transparent
```

- Google の既定の声は Chirp 3 HD の Puck。`TTS_VOICE` で変更できる。
- `BGM=0` を指定すると BGM を付けない。この場合、Vertex AI は不要。
- `TTS=polly` で Amazon Polly に切り替えられる。AWS CLI の認証が必要で、BGM を付ける場合は Google 側の準備も必要。
- 音声と BGM は `node_modules/.cache/readme-video/` に保存され、同じ内容なら再利用される。

ルート README の画像は、このフォルダの PNG を相対パスで参照する。

ルート README の動画プレイヤーは、GitHub にアップロードした `demo.mp4` の URL（`https://github.com/user-attachments/assets/...`）を埋め込んでいる。リポジトリ内の MP4 を相対パスで書くとリンクにしかならないため。動画を作り直したら、変更の PR にアップロードして README の URL を差し替える。

```bash
gh pr comment <PR番号> --attach docs/readme/demo.mp4
```

`--attach` は GitHub CLI v2.99.0 以降で使える。古い CLI では `unknown flag: --attach` になるため、更新するか、PR のコメント欄に MP4 をドラッグして同じ URL を得る。

コメントに入った URL を、README の URL と置き換える。動画の上限は Free プランで 10MB、有料プランで 100MB。

## 紹介動画の構成

[Slackの紹介動画](https://www.youtube.com/watch?v=q19RtuCHt1Q)の公式チャプターは、製品の役割、利用場面、試す案内の順。[Notionの1分動画の公式ガイド](https://www.notion.com/help/guides/what-is-notion)は、考える場所と必要な情報がほしいという場面から製品の説明へ進む。冒頭では、構成図から処理を読み解くときの疑問を示し、実演に入るところで題材を紹介する。

1. 表紙に製品名と「システムの動きを、図の上で追える。」を出す。次に、初めて構成図を渡された人へ話しかける。
2. 同じ構成を diagram-docs で開き、処理の再生と通信の中身を読めることを伝える。
3. ブラウザ、申込 API と DB、通知ワーカーの役割を順に示す。再生でブラウザから申込を送り、`201 Created` を返した時点ではメールが送信待ちだと確認する。ブラウザに参加確定が戻るまでを追う。
4. 通信内容とシーケンス図を開き、渡したデータと待っていた応答を確認する。
5. ECS on Fargate がどこで使われているかを構成図の解説から読む。判定と状態の例を切り替え、状態図からシステム独自の「20分間の取り置き」を調べる。
6. README の開発手順とデモの起動コマンドを示す。
