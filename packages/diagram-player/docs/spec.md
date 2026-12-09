# 図の JSON 仕様

## ファイル構成

```text
docs/flows/
├─ system.json          構成図（列・ノード）。同じ構成図を使う流れで共有
├─ login.json           流れ
├─ checkout.json        流れ
├─ viewer-request.json  判定（kind: decision）
├─ domain-states.json   状態（kind: states）
└─ glossary.json        用語集（任意）
```

`system.json` は流れの図で使う。判定・状態の図は構成図を参照せず、それぞれの JSON に規則・状態を定義する。用語集は、構成図・判定・状態の各 JSON の `glossary` から参照し、同じファイルを共有できる。

すべての JSON に `specVersion: 1` を指定する。プレーヤーは読み込み時に形式のバージョンを処理する。

| 定義 | スキーマ |
|---|---|
| 構成図 | [system.schema.json](../schema/system.schema.json) |
| 流れ | [flow.schema.json](../schema/flow.schema.json) |
| 判定 | [decision.schema.json](../schema/decision.schema.json) |
| 状態 | [states.schema.json](../schema/states.schema.json) |
| 用語集 | [glossary.schema.json](../schema/glossary.schema.json) |

各ファイルの `$schema` に対応するスキーマへのパスを書くと、エディタで補完できる。パッケージは `node_modules/@kodansha/diagram-player/schema/` にスキーマを同梱している。diagram-docs だけを入れた場合は、diagram-docs が使う版のスキーマが `node_modules/@kodansha/diagram-docs/player/schema/` にある。

## 構成図と流れ

構成図には `name`・`layers`（列）・`nodes`（ノード）を定義する。ノードの `layer` に列の id、`row` に行を指定する。同じマスに 2 つのノードは置けない。

流れは `id`・`title`・`system`・`steps` を持つ。`system` は**流れの JSON ファイルからの相対パス**。1 つの `<flow-player>` に指定する流れは、同じ構成図を参照するものにそろえる。

### ステップ

| キー | 内容 |
|---|---|
| `from` / `to` | 構成図のノード id |
| `type` | `request`・`response`・`async`・`internal`。`internal` は `from` と `to` を同じにする |
| `label` | 図に表示する短い処理名 |
| `note` | 処理の説明 |
| `data` | 通信内容。`start` がリクエスト行やステータス行、ほかのキーがタブになる |
| `via` | 通り道の札。任意の文字列を表示できる |
| `terms` | 用語集の id の配列 |

`data` では `headers`・`body`・`sql`・`params`・`rows`・`command`・`reply`・`code`・`result`・`job`・`event` に応じて表示を整える。それ以外のキーもタブになり、値を JSON として表示する。タブ名はキーのままで、先頭が英小文字なら大文字にする（`input` → `Input`）。

`via` の既知の値は `http`（HTTP）・`aws-api`（AWS API）・`in-function`（関数内）・`external-api`（外部 API）・`dns`（DNS）・`event`（イベント）・`manual`（人の作業）。応答には通常付けない。線の色は `type` で決まる。

### アイコンと色

組み込みアイコン：`stripe nextdotjs hono postgresql redis browser worker mail user server`。汎用の形：`cdn bucket database function key network clock chat lock code tag cloud`。

独自のアイコンは構成図の `icons` に追加する。

- `path`：24×24 の SVG パス。任意の `hex` でブランドの色を指定できる。
- `src`：画像ファイル。構成図の JSON からの相対パス、または `data:` URL。画像は色付きのタイルを足さず、そのまま表示する。

ノードの `color` は `#` なしの 16 進数で、汎用アイコンの色を指定できる。列にも `icon` と `color` を指定できる。AWS 公式アイコンは同梱していないため、利用側で画像を用意して `icons` に追加する。

### グループ

`groups` に `id`・`label` と、任意の `icon`・`color`・`style`・`parent` を定義する。ノードの `group` に id を指定すると、そのノードを囲む枠ができる。`parent` で枠を入れ子にでき、2 段なら既定の余白に収まる。

`style` は `solid`（既定）・`dashed`・`dotted`。`color` は枠の色で、黒に近い色はテーマの文字色に置き換えて暗い背景でも読めるようにする。

グループを使うと列の背景と見出しは描かず、`layer` と `row` は配置だけに使う。シーケンス図では同じグループの参加者を隣接させ、上にグループ名と幅を示す線を表示する。

## 判定

`kind: "decision"` の JSON に入力（`inputs`）・規則（`rules`）・具体例（`cases`）を定義する。上から順に見て最初に一致する規則で決まり、例を選ぶと通過・決定・未評価の規則が分かれる。規則を押すと理由を確認できる。

検証では例が参照する規則の存在や、規則と例の結果の種類が一致するかを確認する。

## 状態

`kind: "states"` の JSON に状態（`states`）・開始（`start`）・遷移（`transitions`）・シナリオ（`scenarios`）を定義する。状態は格子上に配置する。同じ状態へ戻る遷移は輪で描く。

シナリオを再生すると、通った遷移と到着した状態を強調する。遷移には「担当」「いつ」「処理内容」「通知」「操作ログ」、状態には「画面」「システム」「人」の説明を持たせられる。状態・遷移は個別に押して読むこともできる。

### 説明欄の行（`fields`）

説明欄に出す行は、任意の `fields` で決められる。`transition`（遷移の欄）と `state`（状態の欄）のそれぞれに、出す行を順に並べる。書かなかった種類は標準の行を出す。

標準の行は次のとおり。

| 欄 | `key` | 既定の見出し | 値が無いとき |
|---|---|---|---|
| 遷移 | `by` | 担当 | 出さない |
| 遷移 | `when` | いつ | 出さない |
| 遷移 | `does` | 処理内容 | 出さない |
| 遷移 | `notify` | 通知 | なし |
| 遷移 | `log` | 操作ログ | 記録しない |
| 状態 | `screen` | 画面 | 出さない |
| 状態 | `job` | `labels.job` の値（既定はシステム） | 出さない |
| 状態 | `person` | 人 | 出さない |

`fields` に書いた種類は、書いた行だけを書いた順に出す。標準の行を書かなければ、その行は消える。各行には次の項目を書ける。

| 項目 | 内容 |
|---|---|
| `key` | 標準の項目名か、独自の項目のキー（英字で始め、英数字・`-`・`_`） |
| `label` | 見出し。省くと標準の見出し、独自の項目はキーそのもの |
| `empty` | 値が無いときに出す言葉。省くと、値が無い行は出さない |

独自の項目の値は、各遷移・状態の `fields` に書く。配列にすると箇条書きになる。

```json
{
  "kind": "states",
  "fields": {
    "transition": [
      { "key": "by" },
      { "key": "when" },
      { "key": "approver", "label": "承認者" },
      { "key": "notify", "label": "Slack 通知", "empty": "送らない" }
    ]
  },
  "transitions": [
    { "id": "approve", "from": "draft", "to": "ready", "label": "承認する", "by": "person",
      "fields": { "approver": "編集長" } }
  ]
}
```

この例では「処理内容」と「操作ログ」の行が消え、「承認者」の行が増える。

### 行の見出し以外の言葉（`labels`）

担当の値・凡例・状態の欄の頭の言葉は、任意の `labels` で置き換えられる。書いたキーだけが変わる。

| キー | 使う場所 | 既定 |
|---|---|---|
| `job` | `by: "job"` の値・凡例・状態の `job` の既定の見出し | システム |
| `person` | `by: "person"` の値・凡例 | 人（画面・CLI） |
| `current` | 状態の欄の頭（「いまの状態：〇〇」） | いまの状態 |

検証では、`fields` の形、標準の項目名を各遷移・状態の `fields` に書いていないか、`fields` に無いため表示されない値や、どこにも値が無い行が無いかも確かめる。使えないキーは警告にする。

検証では遷移先の存在と、シナリオが遷移どおりにつながっているかを確認する。

## 用語集

`glossary` のパスは、それを参照する JSON ファイルからの相対パス。構成図のノード・グループ・ステップは `terms` で用語 id を指定する。判定・状態で用語を指定できる位置は各スキーマを参照。

用語集の `terms` に次の項目を定義する。

| キー | 内容 |
|---|---|
| `id` | ノードやステップから参照する用語 id |
| `title` / `subtitle` | 用語の名前と任意の補足 |
| `summary` | 1 文の要約 |
| `about` | 何か |
| `body` | 一般的な説明の追加セクション。`**見出し**：` で始まる段落はセクションの見出しになる |
| `here` | このシステムでの使い方。独立した囲みで表示する |
| `pitfalls` | つまずきやすい点。注意として表示する |
| `links` / `checked` | 出典へのリンクと確認日 |

本文は段落で書く。`- ` で始まる行はリストになり、コード・太字・リンクの Markdown 記法を使える。解説の下部に出典と確認日を表示する。

流れの図では、ノードを押すと用語の解説が横に開き、図を見ながら読める。現在の流れの用語一覧やステップからも参照できる。解説には参照元ノードのアイコンを表示する。検証では未知の用語 id を報告する。

## 検証の範囲

[検証コマンド](../README.md#検証) は JSON の形式と定義内の整合性を確認する。実装コードとの一致は検証しないため、判定の例や状態のシナリオも、利用側のテストやレビューで確認する。

壊れた定義は、図の代わりにファイル名や項目名を示すエラーパネルで表示する。
