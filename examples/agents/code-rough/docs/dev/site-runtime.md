---
kind: 仕組み
nav: サイト
summary: 書き出したサイトにサーバー側の処理は無い。用語の吹き出し・検索・ページ移動は assets/site.js が、図は diagram-player がブラウザで行う。
checked: 2026-12-03（main の f45ac38）
flow: browse
code: [packages/diagram-docs/assets/site.js, packages/diagram-docs/src/template.mjs]
terms: [carried-files]
---

# サイトの中で動くもの

## ページが持って来るもの

各ページの HTML は、そのページで使う図の JSON と用語集を中に持っている（[埋め込まれた図の定義](flows/glossary.json#carried-files)）。図のあるページだけが `assets/diagram-player.js` を読む（[ステップ 2](flows/browse.json#step-2)）。

## 必要になってから読むもの

| 読むもの | いつ |
|---|---|
| `assets/search.json` | 検索窓に初めて触れたとき（[ステップ 5](flows/browse.json#step-5)） |
| `flows/glossary.json` | 用語のチップに乗ったのに、ページに用語集が埋め込まれていないときだけ（[ステップ 4](flows/browse.json#step-4)） |
| ほかのページの HTML | リンクに乗る・触れる・フォーカスしたとき（[ステップ 7](flows/browse.json#step-7)） |

## ページを移る

サイト内のリンクを押すと、読み込み直さずに `<main>` だけを差し替える（[ステップ 8](flows/browse.json#step-8)）。

- メニュー・ヘッダーはそのまま。差し替える前に、残る要素のリンクを絶対 URL にしておく（`pushState` で基準の URL が変わるため）
- 新しいページに要る script だけ足す
- 戻る・進むでは、そのとき覚えたスクロール位置へ戻す。図は描き終わると高さが変わるので、読み手が自分でスクロールするまで（最長 2 秒）位置を保つ

:::note
`DOMParser` や `fetch` が無い、`history` に書けない、取ってきたものが HTML でない、といったときは普通のページ移動になる。
:::
