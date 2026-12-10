<h1><img src="docs/brand/logo.svg" alt="diagram-player" width="236"></h1>

[![npm](https://img.shields.io/npm/v/@kodansha/diagram-player)](https://www.npmjs.com/package/@kodansha/diagram-player)

JSON からシステムの仕組みを説明する図を描く Web Components。単独の HTML や既存の資料サイトに埋め込める。[diagram-docs](../diagram-docs/README.md) と組み合わせると、Markdown から資料サイトを作れる。

- `<flow-player>`：構成図の上で処理の流れを再生し、リクエストやレスポンスを開いて読む
- `<decision-player>`：判定規則と具体例から、どの規則で結果が決まるかを見る
- `<states-player>`：状態の移り変わりを、シナリオに沿って再生する

流れの図は、同じ構成図の JSON（通常 `system.json`）を複数の流れで共有できる。判定・状態の図はそれぞれの JSON に定義し、`system.json` は使わない。用語集は 3 種類の図で共有できる。

## 使い方

npm からインストールする。

```bash
pnpm add -D @kodansha/diagram-player
```

パッケージの `dist/diagram-player.js` をサイトから配信し、ページで読み込む。次の例は `/diagram-player.js` に配置した場合。

```html
<script type="module" src="/diagram-player.js"></script>

<flow-player src="flows/reservation.json flows/seat-race.json"></flow-player>
<decision-player src="flows/admission.json"></decision-player>
<states-player src="flows/reservation-states.json"></states-player>
```

### flow-player の属性

| 属性 | 説明 |
|---|---|
| `src` | 流れの JSON。空白区切りで複数指定するとタブになる。同じ構成図を指す流れを指定する |
| `flow` | 最初に表示する流れの id |
| `theme` | `auto`（既定、OS 設定）・`light`・`dark`・`document`（ページの `dark` クラスや `data-theme` に追従） |
| `hash-nav` | タブ選択を URL の `#<flow-id>` に反映し、開くときもその値を使う |
| `view` | `architecture`（既定）・`sequence`。閲覧中も構成図とシーケンス図を切り替えられる |
| `glossary-href` | 用語ページへのリンクの接頭辞。例：`glossary/#term-`（末尾に用語 id が付く） |
| `show-all` | 流れで使わない列・ノードも表示する。既定ではその流れで使う列・行だけを表示 |
| `hide` | 隠す部分を空白区切りで指定する。`now`（いまのステップ）・`steps`（このフローの流れ）・`gloss`（この図に出てくる仕組み）・`legend`（凡例）。例：`hide="steps gloss legend"`。知らない名前は警告を出して無視する |
| `fit` | 構成図が枠に収まらないときの最初の見え方。`follow`（既定）は読める大きさのまま、ステップが進むたびにいま動いているところへ横にスクロールする。`all` は図全体を枠の幅に縮めて収める。閲覧中も「全体／追う」で切り替えられる |

判定・状態の図は `src` にそれぞれ 1 つの JSON を指定する。`theme` は `auto`・`light`・`dark`、`glossary-href` は流れの図と同様に指定できる。

## サンプル

架空のイベント申込サービス「セキトリ」を [単独 HTML](../../examples/sekitori/player.html) と [資料サイトの Markdown](../../examples/sekitori/docs/dev/README.md) で用意している。同時申込・キャンセル待ち・通知の再試行を、流れ・判定・状態の図で追える。ローカルでの起動は [開発ガイド](docs/development.md) を参照。

## JSON の定義

構成図・流れ・判定・状態・用語集の書き方は [JSON 仕様](docs/spec.md) を参照。各 JSON に `specVersion: 1` を指定し、`$schema` でエディタの補完を利用できる。

## 検証

```bash
pnpm exec diagram-player validate docs/flows
```

JSON Schema への適合と参照の整合性（未知のノード・用語、ノードの配置重複、規則と例、遷移とシナリオなど）を検証する。エラー時は終了コード 1。`--json` で機械向けに出力する。

実際のコードと図の内容が一致するかは、利用側のテストやレビューで確かめる。

## 詳細ガイド

- [組み込みと表示設定](docs/integration.md)：操作・自動再生、JSON の埋め込み、JS API、CSS 変数
- [開発](docs/development.md)：内部構成とテスト、操作対象の登録規約

## ライセンス

[MIT](LICENSE) © 2026 KODANSHAtech LLC.
