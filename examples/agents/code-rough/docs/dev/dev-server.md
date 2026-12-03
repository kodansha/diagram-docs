---
kind: 仕組み
nav: dev
summary: 一時フォルダにサイトを書き出して配り、元の資料を保存するたびに別プロセスで作り直して、ブラウザに読み直しを知らせる。
checked: 2026-12-03（main の f45ac38）
flow: dev
code: [packages/diagram-docs/src/dev.mjs]
terms: [staged-swap]
---

# 開発サーバーの仕組み

## 書き出し先

`dev` は outDir に書かない。OS の一時フォルダ（`diagram-docs-dev-<設定ファイルのパスのハッシュ>`）に書く（[ステップ 2](flows/dev.json#step-2)）。

:::why
`build` と同時に動かしても互いの出力を壊さず、リポジトリに無視の設定を足さなくて済む。
:::

## 毎回別プロセスで作り直す

作り直しは `node bin/diagram-docs.mjs build --dev --out <一時フォルダ>` を `spawnSync` で起こす（[ステップ 3](flows/dev.json#step-3)）。同じプロセスで import し直すと、設定やこのパッケージの `src/` を変えても反映されないため。

`--dev` が付くと次の 2 つが変わる。

- ページに `new EventSource("/__reload")` を足す
- 出力の制約の違反でビルドを止めず、表示だけする

作り直しに失敗したときは何も送らず、直前に成功したサイトを出し続ける（[ステップ 5](flows/dev.json#step-5)）。

## 何を見張るか

| 見張るもの | 理由 |
|---|---|
| `sourceDir`・`flowsDir` | 資料と図 |
| このパッケージの `src/`・`assets/` | diagram-docs 自身を直しながら見るため |
| `@kodansha/diagram-player` のフォルダ | プレーヤーを直しながら見るため |
| 設定ファイルのあるフォルダ | エディタが保存のたびにファイルを置き換えるので、ファイルでなくフォルダを見る |

エディタは 1 回の保存で何度も書くので、120 ms 待ってまとめて 1 回作り直す（[ステップ 10](flows/dev.json#step-10)）。

## 配り方

`http://localhost:<port>/` で一時フォルダを配る。末尾に `/` の無いフォルダの URL は `/` 付きへ 302 で送る（[ステップ 6](flows/dev.json#step-6)）。本番の静的ホスティングと同じふるまいにして、相対参照の解決を手元と本番でそろえるため。
