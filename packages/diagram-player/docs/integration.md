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

型定義（`.d.ts`）を同梱している。図の JSON の型（`SystemSpec`・`FlowSpec`・`DecisionSpec`・`StatesSpec`・`GlossarySpec`）も同じ場所から import できる。`flow-player`・`decision-player`・`states-player` は `HTMLElementTagNameMap` に登録されているため、`document.querySelector('flow-player')` は `FlowPlayerElement` 型になる。

```ts
import type { FlowSpec, SystemSpec } from '@kodansha/diagram-player';
```

## CSS 変数

以下は `<flow-player>` の表示設定。フォントはページから継承する。

| 変数 | 用途・既定値 |
|---|---|
| `--fp-<name>` | ライトテーマの色 |
| `--fp-dark-<name>` | ダークテーマの色 |
| `--fp-font` / `--fp-mono` | 通常のフォント / 等幅フォント |
| `--fp-max-height` | 図の最大高さ。既定は `calc(100vh - 160px)` |
| `--fp-drawer-top` | 用語解説パネルの画面上端からの距離。既定は `16px` |

色の `<name>`：`bg lane line fg muted request response async internal error shadow`。色を省略すると組み込みの値を使う。固定ヘッダーがあるページでは、`--fp-max-height` と `--fp-drawer-top` を調整して重なりを避ける。

```css
flow-player {
  --fp-request: #0B6BCB;
  --fp-font: "Noto Sans JP", sans-serif;
}
```
