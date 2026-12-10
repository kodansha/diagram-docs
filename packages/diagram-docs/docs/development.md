# diagram-docs の開発

依存のインストールと見本の起動は、リポジトリの [開発手順](https://github.com/kodansha/diagram-docs#開発) を参照。以下のコマンドはリポジトリのルートで実行する。

```bash
corepack pnpm --filter @kodansha/diagram-docs test
corepack pnpm --filter @kodansha/diagram-docs test:browser
```

ブラウザテストにはインストール済みの Google Chrome を使う。別の Chromium を使う場合は、実行ファイルを `CHROME_PATH` で指定する。

## 内部構成

| ファイル | 役目 |
|---|---|
| `bin/diagram-docs.mjs` | コマンド（`build`・`dev`） |
| `src/config.mjs` | 設定ファイルの読み込みと既定値 |
| `src/markdown.mjs` | Markdown → HTML、リンクの変換、見出しのアンカー、図のブロック |
| `src/template.mjs` | ページの枠（メニュー・本文・目次） |
| `src/urls.mjs` | ディレクトリ形式の URL と旧 URL からの移動用 HTML |
| `src/build.mjs` | ページ・図の定義・アセットの書き出し |
| `src/glossary-page.mjs` | 用語集のページ |
| `src/search-index.mjs` | 検索窓の索引（`assets/search.json`） |
| `src/check.mjs` | 静的サイトの出力制約の検証 |
| `src/run.mjs` | ビルドの実行と出力の検証 |
| `src/dev.mjs` | 開発サーバー。変更のたびに別プロセスで再生成 |
| `assets/` | サイトの CSS、メニュー・検索・ページ移動の JS |

## 出力と読み込み

- 一時ディレクトリに生成し、検証に成功してから出力を差し替える。生成に失敗しても前回成功した出力を残す。
- `dev` の出力は OS の一時フォルダに置くため、リポジトリで無視設定を追加する必要はない。
- ファイルごとに認証するホストやキャッシュに制限があるホストでも読み込みを抑えるため、各ページで使う図の JSON と用語集を HTML に埋め込み、アイコンを `data:` URL にする。`flowsDir` 内の Markdown など、配信対象でないファイルはコピーしない。
- ページ移動では `<main>` を差し替える。図の操作をページ移動時のスクロール調整と区別するための規約は、[diagram-player の開発ガイド](../../diagram-player/docs/development.md#図の操作とページのスクロール) を参照。

配信先は子ディレクトリのURLを `index.html` に解決できる必要がある。ブラウザテストではルートと任意のサブディレクトリの両方を確認する。

## 公開用サンプル

`examples/sekitori` の架空のイベント申込サービスを、サイト・単独HTML・ブラウザテスト・READMEの画像と動画で共有する。題材と見せる要素の理由は、リポジトリの `docs/sample-design.md` にまとめている。図の形式検証と、実装の業務ロジックの検証は区別する。
