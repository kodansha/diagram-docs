---
kind: はじめに
summary: packages/diagram-docs の中で、build と dev が何をどの順で動かすかを、構成図と 2 本の流れで説明する。
checked: 2026-12-03（main の f45ac38）
code: [packages/diagram-docs/bin/diagram-docs.mjs, packages/diagram-docs/src/build.mjs, packages/diagram-docs/src/dev.mjs]
---

# diagram-docs のしくみ

`diagram-docs` は、リポジトリの Markdown と diagram-player の図の JSON から、静的な資料サイトを書き出す CLI。この資料は、その CLI 自身を直す人に向けて、コードがどう分かれていて、コマンドを打ったときに何がどの順で動くかを説明する。

1. [diagram-docs build の流れ](build.md)：設定の読み込みから HTML の書き出しまで
2. [dev で保存したときの流れ](dev.md)：ファイルの保存から、ブラウザが読み直すまで

## 構成

```flow
build dev-save
```

図のノードは、`packages/diagram-docs` のファイル（点線の枠）、使う側のリポジトリにあるもの、書き出し先のフォルダ。上のタブで 2 本の流れを切り替えられる。

| ファイル | 役目 |
|---|---|
| `bin/diagram-docs.mjs` | CLI の入口。引数を読み、設定ファイルを探して、`build` か `dev` に振り分ける |
| `src/config.mjs` | 設定ファイルを探して import し、既定値を埋めて確かめる（`findConfig` / `loadConfig` / `normalizeConfig`） |
| `src/run.mjs` | `build` コマンドの本体。`build()` を呼び、出力の制約を確かめ方として渡し、結果を表示する |
| `src/check.mjs` | 出力の制約（ファイル数・名前・深さ・拡張子）を確かめる |
| `src/build.mjs` | サイト生成の中心。ページを集めて並べ、描き、作業フォルダに書いて入れ替える |
| `src/markdown.mjs` | 1 ページの Markdown を HTML にする。リンクの振り分けと、図のブロックの置き換え |
| `src/template.mjs` | ページの枠（メニュー・要約・目次・前後のページ）を付けて HTML の文書にする |
| `src/glossary-page.mjs` | `glossary.json` から用語集のページを作る |
| `src/search-index.mjs` | 検索ボックス用の `assets/search.json` を作る |
| `src/urls.mjs` | ページのファイル名と URL の対応（`build.html` → `build/`） |
| `src/dev.mjs` | 開発サーバー。変更を見張り、別プロセスで build し直し、ブラウザに知らせる |
| `assets/site.css` / `assets/site.js` | 書き出したサイトにそのまま写す見た目とふるまい（メニュー・検索・用語のポップアップ） |

:::rule 依存の向き
`bin` → `config` / `run` → `build` → `markdown` / `template` / … の一方向。`build.mjs` は出力の制約を知らず、`run.mjs` が `validateOutput` として渡す。`dev.mjs` は `build.mjs` を直接呼ばず、CLI を子プロセスで起動する。
:::

## 出力のかたち

`outDir` には次の形で書き出す。参照はすべて相対なので、ホストのルートにもサブフォルダにも置ける。

```text
site/
├─ index.html            ← docs/README.md
├─ build/index.html      ← docs/build.md（URL は build/）
├─ dev/index.html        ← docs/dev.md
├─ flows/index.html      ← 自動：system.json を指す流れを全部再生するページ
├─ flows/*.json          ← flowsDir をそのまま写したもの
├─ glossary/index.html   ← 自動：glossary.json があるとき
└─ assets/               ← site.css・site.js・search.json・diagram-player.js
```

## この資料を直すとき

元は `docs/`（ページ）と `docs/flows/`（図と用語集）。設定は `examples/agents/code-scoped/diagram-docs.config.mjs`。

<!-- 公開時に人が直した: この例を examples/agents/code-scoped/ に移したので、リポジトリの一番上で実行する手順にした -->

```bash
# リポジトリの一番上で（先に pnpm build で diagram-player を作っておく）
node packages/diagram-player/dist/cli.js validate examples/agents/code-scoped/docs/flows
node packages/diagram-docs/bin/diagram-docs.mjs build --config examples/agents/code-scoped/diagram-docs.config.mjs
node packages/diagram-docs/bin/diagram-docs.mjs dev --config examples/agents/code-scoped/diagram-docs.config.mjs      # http://localhost:4400/
```

`packages/diagram-docs/src` を変えたら、同じ変更で図の該当するステップも直す。
