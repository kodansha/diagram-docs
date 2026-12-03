---
kind: はじめに
nav: 全体像
summary: packages/diagram-docs は、Markdown と diagram-player の図の JSON から静的な資料サイトを作る CLI。build で書き出し、dev で手元に開き、書き出したサイトはブラウザの site.js だけで動く。
checked: 2026-12-03（main の f45ac38）
flow: build
code: [packages/diagram-docs/bin/diagram-docs.mjs, packages/diagram-docs/src/build.mjs]
terms: [config, staged-swap]
---

# diagram-docs の仕組み

上の図は `diagram-docs build` のひと回り。構成図の左から、人とブラウザ・コマンド・ビルド・ページを作る関数・ファイルの順に並ぶ。ノードを押すと、そのノードが頼っている仕組みの解説が開く。

## 3 つの流れ

| 流れ | いつ | ページ |
|---|---|---|
| `diagram-docs build` | CI や手元でサイトを書き出す | [build の仕組み](build.md) |
| `diagram-docs dev` | 書きながら手元で見る | [開発サーバーの仕組み](dev-server.md) |
| 書き出したサイトを読む | 読み手がブラウザで開く | [サイトの中で動くもの](site-runtime.md) |

3 本を同じ構成図の上で続けて再生するなら [すべての流れを再生](flows/)。

## ファイルの役目

| ファイル | 役目 | 出てくる流れ |
|---|---|---|
| [bin/diagram-docs.mjs](../../../../../packages/diagram-docs/bin/diagram-docs.mjs) | コマンド（`build`・`dev`）の入口 | build・dev |
| [src/config.mjs](../../../../../packages/diagram-docs/src/config.mjs) | 設定ファイルを探し、読み、既定値を埋める | build |
| [src/run.mjs](../../../../../packages/diagram-docs/src/run.mjs) | build を呼び、出力の制約を渡し、結果を表示する | build |
| [src/build.mjs](../../../../../packages/diagram-docs/src/build.mjs) | ページ・図・素材を一時フォルダに書き、outDir と入れ替える | build |
| [src/markdown.mjs](../../../../../packages/diagram-docs/src/markdown.mjs) | Markdown → HTML、リンクの書き換え、図のブロック | build |
| [src/template.mjs](../../../../../packages/diagram-docs/src/template.mjs) | ページの枠（メニュー・見出しの帯・目次） | build |
| [src/glossary-page.mjs](../../../../../packages/diagram-docs/src/glossary-page.mjs) | 用語集のページ | build |
| [src/search-index.mjs](../../../../../packages/diagram-docs/src/search-index.mjs) | 検索の索引 `assets/search.json` | build・サイト |
| [src/check.mjs](../../../../../packages/diagram-docs/src/check.mjs) | 出力の制約 | build |
| [src/urls.mjs](../../../../../packages/diagram-docs/src/urls.mjs) | ディレクトリ形式の URL、旧 URL からの移動 | build |
| [src/dev.mjs](../../../../../packages/diagram-docs/src/dev.mjs) | 開発サーバー、見張り、読み直しの知らせ | dev |
| [assets/site.js](../../../../../packages/diagram-docs/assets/site.js) | メニュー・用語の吹き出し・検索・ページ移動 | サイト |

## 参照

- [Markdown のリンクの行き先](links.md)：GitHub 向けに書いた相対リンクを、サイトのどこへ向けるか
