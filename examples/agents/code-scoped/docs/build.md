---
kind: 流れ
nav: build の流れ
summary: diagram-docs build を実行してから exit するまで。設定を読み、ページを集めて描き、作業フォルダに書き、出力の制約を確かめてから outDir と入れ替える。
checked: 2026-12-03（main の f45ac38）
flow: build
code: [packages/diagram-docs/bin/diagram-docs.mjs, packages/diagram-docs/src/config.mjs, packages/diagram-docs/src/run.mjs, packages/diagram-docs/src/build.mjs, packages/diagram-docs/src/markdown.mjs, packages/diagram-docs/src/template.mjs, packages/diagram-docs/src/check.mjs]
terms: [staged-swap, carried-files, output-limits]
---

# diagram-docs build の流れ

上の図は 1 回の `diagram-docs build` を最初から最後まで再生する。ここでは段階ごとに、どの関数が何を決めているかをまとめる。番号のリンクを押すと、図がそのステップに移る。

## 1. 設定を読む

- [設定ファイルを探す](flows/build.json#step-2)：`--config` が無ければ、今のフォルダから上へ `diagram-docs.config.mjs`（次に `.js`）を探す（`findConfig`）
- [import する](flows/build.json#step-4)：URL に `?t=<時刻>` を付けて、ESM のキャッシュを避ける（`loadConfig`）
- [既定値を埋める](flows/build.json#step-6)：必須の `title`・`sourceDir`・`outDir` を確かめ、ほかの項目の既定値を埋め、`root` を絶対パスにする（`normalizeConfig`）

:::why 既定値は normalizeConfig でだけ決める
`build.mjs` 以降は、設定のどの項目も埋まっている前提で書かれている。既定値を変えるときは `normalizeConfig` だけを直す。
:::

## 2. 入力を集める

`build()` は、まず [作業フォルダを作る](flows/build.json#step-10)。以降の書き込みは全部そこへ行き、[作業フォルダと入れ替え](flows/glossary.json#staged-swap) で最後にまとめて outDir になる。

1. [図の JSON を読み分ける](flows/build.json#step-11)：`flowsDir` の直下の `.json` を、流れ（`steps` がある）・判定（`kind: "decision"`）・状態（`kind: "states"`）に分け、id の表を作る。`glossary.json` からは用語 id の一覧を作る
2. [Markdown を集める](flows/build.json#step-12)：`sourceDir` の下を全部たどる。「.」で始まるフォルダ、`node_modules`、`flowsDir`・`outDir`、`exclude` は飛ばす
3. [出力先の重なりを確かめる](flows/build.json#step-13)：同じ HTML になる 2 つの Markdown、自動のページ（`flows/`・`glossary/`）との重なり、ファイルとフォルダの同名を、**書き始める前に**見つけて止める
4. [ページの順を決める](flows/build.json#step-14)：トップの `README.md` からのリンク順。これがメニューと前後のページの順になる

## 3. ページを描く

ページごとに [renderPage](flows/build.json#step-15) を呼ぶ。`markdown.mjs` は [リンクと図のブロックを変える](flows/build.json#step-16)。

| 書いたもの | 変わる先 |
|---|---|
| `xxx.md`、フォルダ | そのページの URL（`xxx/`） |
| `flows/glossary.json#id` | 用語のチップ（`glossary/#term-id`） |
| `flows/xxx.json#step-3` | 図のステップへのリンク（無い番号ならビルドが止まる） |
| それ以外の相対パス | コードへのリンク（`repoUrl` があれば GitHub、無ければ書いたまま） |
| ` ```flow ` / ` ```decision ` / ` ```states ` | `<flow-player>` などの要素（知らない id ならビルドが止まる） |

返ってきた結果から、`build.mjs` は用語と front matter の `flow` が実在するかを確かめ、[メニューと自動ページを組む](flows/build.json#step-18)。そのあと [pageHtml](flows/build.json#step-19) で枠を付けて、[ページを書く](flows/build.json#step-21)。

:::note ページに図のデータを入れる
`pageHtml` に渡す `flowFiles` は、そのページの図が読む JSON をまとめたもの（[ページに入れる図のデータ](flows/glossary.json#carried-files)）。プレーヤーが JSON を順に取りに行かずに済む。
:::

## 4. 写す

[プレーヤーの場所を引き](flows/build.json#step-22)、[図の JSON と assets を写す](flows/build.json#step-23)。検索用の `assets/search.json` もここで書く。

## 5. 確かめて入れ替える

1. `build.mjs` が書いたファイルの一覧を [validateOutput に渡す](flows/build.json#step-24)
2. `run.mjs` が [checkOutput](flows/build.json#step-25) で [出力の制約](flows/glossary.json#output-limits) を確かめる。問題があれば例外を投げる
3. 問題が無ければ [outDir と入れ替える](flows/build.json#step-28)。作業フォルダは成功しても失敗しても消える
4. `run.mjs` が [件数を出して終わる](flows/build.json#step-30)

:::caution 失敗したとき
どの段階の例外も `runBuild` が受け取り、`× 理由` を出して exit 1 で終わる。outDir は入れ替える前の状態のまま残る。
:::

## ビルドが止まる主な理由

| 理由 | どこで |
|---|---|
| 設定ファイルが無い、`title`・`sourceDir`・`outDir` が無い | `config.mjs` |
| `sourceDir`・`flowsDir` が無い | `build.mjs` の `writeSite` |
| 同じ HTML になるページ、自動のページとの重なり | `build.mjs` の `writeSite` |
| 知らない流れ・判定・状態の id、無いステップ番号 | `markdown.mjs` の `renderPage` |
| 用語集に無い用語、無い `flow` | `build.mjs` の `writeSite` |
| diagram-player が見つからない | `build.mjs` の `packageFile` |
| ファイル数・名前・深さ・拡張子 | `check.mjs`（dev では止めない） |
