# 組み込みと表示設定

基本の読み込み例と属性は [README](../README.md#使い方) を参照。

## 操作と自動再生

`<flow-player>` は次のように動作する。

- サイドパネルのカードは ⌄ ボタンで折り畳める。状態はブラウザの `localStorage` に保存する。
- タブで流れを切り替えると、プレーヤーを画面の上端までスクロールし、`flowchange` イベントを発火する。
- Space・←・→・I・Esc のキー操作は、フォーカス中のプレーヤーだけに作用する。
- 図が画面に入ると、選択中の流れを一度自動再生し、最後のステップで止まる。一時停止やステップの選択で待機中の自動再生を解除する。スクロールで出入りしても再開しないが、別の流れを選ぶとその流れの自動再生を準備する。
- 動きを減らす OS 設定では移動の効果を抑えるが、ステップは進める。
- 「使わない部分も表示」で全体の配置に切り替えられる。使用部分と全体の配置が同じ場合と、シーケンス図ではチェックボックスを表示しない。

## 既存のページに図だけを置く

ブログの本文のように幅の狭い場所では、サイドパネルが図の下に回り、カードと凡例が縦に長く並ぶ。`hide` 属性で要らない部分を隠せる。

```html
<flow-player src="flows/login.json" hide="steps gloss legend"></flow-player>
```

- 名前は `now`（いまのステップ）・`steps`（このフローの流れ）・`gloss`（この図に出てくる仕組み）・`legend`（凡例）。図と操作バーは隠せない。
- `now`・`steps`・`gloss` をすべて隠すと、サイドパネルの列もなくなり、図が幅いっぱいに広がる。
- 属性はあとから変えても反映する。知らない名前はコンソールに警告を出して無視する。

### 構成図を全体で見るか、追いかけて読むか

構成図が枠の幅に収まらないとき、操作バーに「全体／追う」の切り替えが出る。最初の見え方は `fit` 属性で選べる。

```html
<flow-player src="flows/login.json" fit="all"></flow-player>
```

- `follow`（既定）：図は読める大きさのまま。ステップが進むたびに、いま動いているところへ横にスクロールする。
- `all`：図全体を枠の幅に収める。自動のスクロールはしない。狭い幅では文字が読めないほど小さくなるので、どんな構成で、いまどこが光っているかを見るための表示と割り切る。文字は「追う」に戻して読む。
- 切り替えると、図が 0.4 秒かけて伸び縮みする。そのあいだ、いまのステップを枠の真ん中に保つので、いまの位置へ寄っていく（そこから引いていく）ように見える。動きを減らす OS 設定では一瞬で切り替える。
- 「追う」に戻すと、いまのステップが枠の真ん中に来る。
- 図がもともと枠に収まるときと、シーケンス図では切り替えを表示しない。シーケンス図はいつも追いかける。
- 「使わない部分も表示」（使わない列・ノードも並べる）とは別のもので、組み合わせて使える。
- 属性はあとから変えても反映する。`all`・`follow` 以外の値はコンソールに警告を出して `follow` として扱う。

## JSON を HTML に埋め込む

各 JSON の通信を省く場合は、プレーヤーが参照するパスをキーにして、同じページの `<script type="application/json" data-flow-files>` に定義を埋め込む。キーはページを基準に解決する。埋め込みに無いファイルは通常どおり取得する。3 種類のプレーヤーすべてがこの仕組みを使える。

```html
<script type="application/json" data-flow-files>
{
  "flows/login.json": {
    "specVersion": 1, "system": "system.json", "id": "login", "title": "ログイン",
    "steps": [{ "from": "browser", "to": "api", "type": "request", "label": "POST /login" }]
  },
  "flows/system.json": {
    "specVersion": 1, "name": "ログインの構成",
    "layers": [{ "id": "client", "label": "クライアント" }, { "id": "server", "label": "サーバー" }],
    "nodes": [
      { "id": "browser", "label": "ブラウザ", "layer": "client", "row": 0 },
      { "id": "api", "label": "API", "layer": "server", "row": 0 }
    ]
  }
}
</script>
```

構成図の画像アイコンも `data:` URL にできる。diagram-docs はビルド時にこの埋め込みを行う。

## JavaScript API

カスタム要素を使わず、React などのホストから描画する場合は、`mount` と `fromBundle` を利用できる。

```js
import { mount, fromBundle } from '@kodansha/diagram-player';
```

`mount` の第 3 引数 `MountOptions` は、要素の属性と同じ指定を受け取る（`flow`・`theme`・`view`・`showAll`・`glossaryHref`・`hide` など）。`hide` は `['steps', 'gloss', 'legend']` のような配列で渡し、描画後は返り値の `setHide()` で変えられる。

型定義（`.d.ts`）を同梱している。図の JSON の型（`SystemSpec`・`FlowSpec`・`DecisionSpec`・`StatesSpec`・`GlossarySpec`）も同じ場所から import できる。`flow-player`・`decision-player`・`states-player` は `HTMLElementTagNameMap` に登録されているため、`document.querySelector('flow-player')` は `FlowPlayerElement` 型になる。

```ts
import type { FlowSpec, SystemSpec } from '@kodansha/diagram-player';
```

DOM を使わない `@kodansha/diagram-player/node` にも型がある。こちらは `migrate`・`validateSystem`・`validateFlow` などの検証用の関数と図の JSON の型だけを出し、`mount`・`fromBundle`・`loadFlows` やカスタム要素は含まない。

## CSS 変数

以下は `<flow-player>` の表示設定。フォントはページから継承する。

| 変数 | 用途・既定値 |
|---|---|
| `--fp-<name>` | ライトテーマの色 |
| `--fp-dark-<name>` | ダークテーマの色 |
| `--fp-font` / `--fp-mono` | 通常のフォント / 等幅フォント |
| `--fp-max-height` | 図の最大高さ。既定は `calc(100vh - 160px)` |
| `--fp-drawer-top` | 用語解説パネルの画面上端からの距離。既定は `16px` |
| `--fp-scroll-top` | タブを押して流れを切り替えたとき、図の上に空ける余白。図の上端を画面の上端からこの距離に合わせてスクロールする。既定は `8px` |

色の `<name>`：`bg lane line fg muted request response async internal error shadow`。色を省略すると組み込みの値を使う。固定ヘッダーがあるページでは、`--fp-max-height`・`--fp-drawer-top`・`--fp-scroll-top` を調整して重なりを避ける。

```css
flow-player {
  --fp-request: #0B6BCB;
  --fp-font: "Noto Sans JP", sans-serif;
}
```

画面幅でヘッダーの高さが変わるページでは、メディアクエリで値を切り替える。値はタブを押したときに読むので、画面幅が変わったあとも次のタブ操作から新しい値で止まる。

```css
/* PC のヘッダーは 96px、スマホは 88px */
flow-player { --fp-scroll-top: 96px; --fp-drawer-top: 112px; }
@media (max-width: 767px) {
  flow-player { --fp-scroll-top: 88px; --fp-drawer-top: 104px; }
}
```

ヘッダーの高さをページ側で変数にしているなら、それを参照すると切り替えを 1 か所にまとめられる。

```css
flow-player {
  --fp-scroll-top: var(--header-h);
  --fp-drawer-top: calc(var(--header-h) + 16px);
}
```
