---
kind: 仕組み
nav: build
summary: 設定を読み、Markdown と図の JSON から一時フォルダにサイトを作り、出力の制約を満たしたときだけ outDir と入れ替える。
checked: 2026-12-03（main の f45ac38）
flow: build
code:
  - packages/diagram-docs/src/run.mjs
  - packages/diagram-docs/src/build.mjs
  - packages/diagram-docs/src/markdown.mjs
  - packages/diagram-docs/src/check.mjs
terms: [config, staged-swap, output-limits]
---

# build の仕組み

## 設定を読む

CLI は今いるフォルダから上へ [設定ファイル](flows/glossary.json#config) を探し（[ステップ 2](flows/build.json#step-2)）、`?t=<時刻>` を付けて import する（[ステップ 3](flows/build.json#step-3)）。読み込んだ設定は `normalizeConfig` が確かめて既定値で埋める（[ステップ 4](flows/build.json#step-4)）。

:::why なぜ import に時刻を付けるか
Node の ESM は同じ URL のモジュールを一度しか読まない。URL を毎回変えないと、同じプロセスの中で書き換えた設定が反映されない。
:::

## 何を読むか

- **図の JSON**：`flowsDir` の直下の `.json` だけ。`steps` があれば流れ、`kind: "decision"` なら判定、`kind: "states"` なら状態として id を控える（[ステップ 7](flows/build.json#step-7)）
- **Markdown**：`sourceDir` の下を全部。`.` で始まるフォルダ、`node_modules`、`flowsDir` と出力先、`exclude` に当たるものは読まない（[ステップ 8](flows/build.json#step-8)）

ページの並びはトップの `README.md` からのリンク順。フォルダの `README.md` へのリンクは、そのフォルダのページをその場所に連れてくる。

:::rule ビルドを止めるもの
- 同じ URL になるページ（`team.md` と `team/README.md`、同じフォルダの `README.md` と `index.md`）
- 自動で作る `flows/`・`glossary/` と重なるページ
- ` ```flow ` などの知らない id、front matter の知らない `flow`・`terms`、無いステップへのリンク
- 出力の制約から外れた出力
:::

## 1 ページずつ HTML にする

`renderPage` が [front matter](flows/glossary.json#front-matter) を取り出し、markdown-it で描く（[ステップ 9〜11](flows/build.json#step-10)）。リンクは行き先ごとに書き換える。どこへ向けるかは [Markdown のリンクの行き先](links.md) の判定の図にまとめた。

図のブロックは次のタグになる。

| ブロック | サイトでは |
|---|---|
| ` ```flow ` | `<flow-player>`。id を並べるとタブ、` ```flow sequence ` でシーケンス図から |
| ` ```decision ` | `<decision-player>`。すぐ次の表か Mermaid は GitHub 向けとして消す |
| ` ```states ` | `<states-player>`。すぐ次の Mermaid は GitHub 向けとして消す |
| ` ```mermaid ` | 上のどれの直後でもなければ、コードのまま |

その後、[ページの枠に入れる](flows/build.json#step-14)ときに、ページが使う図の JSON を HTML に [埋め込む](flows/glossary.json#carried-files)。

## 一時フォルダと入れ替え

サイトは outDir に直接書かず、隣の `.docs-build-XXXX/site` に全部書いてから入れ替える（[ステップ 6](flows/build.json#step-6)、[ステップ 19](flows/build.json#step-19)）。詳しくは [一時フォルダと入れ替え](flows/glossary.json#staged-swap)。

:::caution
どこで失敗しても、前回成功した outDir が残る。「失敗したのに古いサイトが出ている」ときは、ターミナルの `×` の行を見る。
:::

## 出力の制約

書いたファイルの一覧を [checkOutput](../../../../../packages/diagram-docs/src/check.mjs) が確かめる（[ステップ 17](flows/build.json#step-17)）。

| 決まり | 値 |
|---|---|
| ファイル数 | 100 まで |
| 直下 | `index.html` があること |
| 階層 | 10 段まで |
| 名前 | 英数字と `_` `-` `.` 空白だけ |
| 種類 | html css js json webmanifest woff woff2 jpeg jpg png gif webp svg ico mp4 webm mp3 wav |

`build` は違反で止まり、`dev` は表示だけして書き出す（[ステップ 18](flows/build.json#step-18)）。
