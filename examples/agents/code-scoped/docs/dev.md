---
kind: 流れ
nav: dev で保存したとき
summary: diagram-docs dev が動いている間に Markdown を保存してから、ブラウザが新しいページを表示するまで。
checked: 2026-12-03（main の f45ac38）
flow: dev-save
code: [packages/diagram-docs/src/dev.mjs, packages/diagram-docs/src/run.mjs, packages/diagram-docs/src/template.mjs]
terms: [live-reload, staged-swap]
---

# dev で保存したときの流れ

`diagram-docs dev` は、起動したときに 1 回 build し、`http://localhost:4400/` でサイトを出す。そのあと元のファイルを見張り、保存されるたびに作り直してブラウザを読み直させる。上の図は、その 1 回分を再生する。

## 見張っているもの

| もの | なぜ |
|---|---|
| `sourceDir`（Markdown） | ページの元 |
| `flowsDir`（図の JSON） | 図と用語集の元 |
| `packages/diagram-docs/src`・`assets` | パッケージ自身を直しているときも、すぐ結果を見られるように |
| diagram-player のフォルダ | プレーヤーを作り直したとき |
| 設定ファイルのあるフォルダ | 設定ファイルが置き換えられて保存されても気づけるように、ファイルでなくフォルダを見て名前で判断する |

## 流れ

1. [変更が通知される](flows/dev-save.json#step-2)と、[120 ms 待ってまとめる](flows/dev-save.json#step-3)。1 回の保存で何度も書くエディタがあるため
2. [別プロセスで build --dev](flows/dev-save.json#step-4) を実行する。このあとは [build の流れ](build.md) と同じ順で、設定の読み込みから入れ替えまでが動く
3. 子プロセスが [終了コードと出力](flows/dev-save.json#step-10) を返す。0 のときだけ [reload を送る](flows/dev-save.json#step-11)
4. ブラウザが [ページを読み直し](flows/dev-save.json#step-12)、dev が書き出し先から [200 で返す](flows/dev-save.json#step-14)

:::why 毎回プロセスを起動し直す
同じプロセスで `build()` を呼ぶと、一度読んだ `src/*.mjs` は ESM のキャッシュに残り、直しても反映されない。設定ファイルも、ほかのファイルから import しているものは読み直されない。毎回 `node bin/diagram-docs.mjs build` を起動すれば、必ず今のコードと設定で作られる。
:::

## build との違い

| | build | dev |
|---|---|---|
| 書き出し先 | 設定の `outDir` | OS の一時フォルダの `diagram-docs-dev-<hash>`（`--out` で渡す） |
| ページの最後 | 何も足さない | `new EventSource("/__reload")` のスクリプト（[保存したら読み直す](flows/glossary.json#live-reload)） |
| 出力の制約に当たったとき | 止まる（exit 1） | 表示して続ける |
| 失敗したとき | outDir は前のまま | 前に成功したサイトを出し続け、ブラウザは読み直さない |

書き出し先がリポジトリの外なので、dev を動かしたまま `diagram-docs build` を実行しても互いの出力を壊さない。`<hash>` は設定ファイルのパスの sha1 の先頭 8 桁で、リポジトリごとに分かれる。

:::caution ブラウザが読み直されないとき
作り直しに失敗している。ターミナルに出た `×` で始まる行が理由（知らない id、無いステップ番号、ページの重なりなど）。直して保存し直せば、また作り直される。
:::
