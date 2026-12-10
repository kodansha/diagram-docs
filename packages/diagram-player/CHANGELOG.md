# @kodansha/diagram-player

## 0.12.1

### Patch Changes

- b073e12: 見本の架空のイベント申込サービスの名前を「つどい」から「セキトリ」に変える。同梱のドキュメントにある見本の名前と場所（examples/sekitori）も合わせる。

## 0.12.0

### Patch Changes

- 415df17: `diagram-docs validate [paths...]` を足した。diagram-docs が依存する diagram-player で図の JSON を検証する（既定は設定の `flowsDir`、`--json` も使える）。diagram-player の資料とスキーマを `player/` に同梱し、依存の版を固定したので、`pnpm add -D @kodansha/diagram-docs` だけで資料のビルドから図の検証までできる。

## 0.11.0

### Minor Changes

- bea9239: states-player の説明欄と凡例の言葉を見直した（担当・システム・処理内容・通知など）。states の JSON に任意の `fields` を書くと、説明欄に出す行・順番・見出しを決められ、独自の項目も足せる。担当の値・凡例・状態の欄の頭の言葉は `labels` で置き換えられる。

## 0.10.0

### Minor Changes

- d09c136: flow-player に CSS 変数 `--fp-scroll-top` を足す。タブを押して流れを切り替えたときのスクロールで、図の上に空ける余白を指定できる。固定ヘッダーがあるページでは、ヘッダーの高さに合わせると図の上端がヘッダーに隠れない。指定しなければこれまでどおり `8px`。

## 0.9.0

### Minor Changes

- 947f06c: flow-player の構成図に「全体／追う」の切り替えと `fit` 属性を足す。`fit="all"` は幅に収まらない構成図を枠の幅に縮めて全体を見せ、既定の `follow` は読める大きさのまま、ステップが進むたびにいま動いているところへ横にスクロールする（これまで横スクロールの追従はシーケンス図だけだった）。切り替えると、いまのステップを真ん中に保ったまま図が伸び縮みする（動きを減らす設定では一瞬で切り替える）。図が枠に収まるときとシーケンス図では切り替えを出さない。

## 0.8.0

### Minor Changes

- 3e15772: 型定義（`.d.ts`）を同梱する。`strict` な TypeScript で import しても TS7016 が出なくなる。
  
  - `@kodansha/diagram-player`（ブラウザ向け）：JS API（`mount`・`fromBundle`・`loadFlows`・`validate*`・`migrate` など）、カスタム要素のクラス、図の JSON の型（`SystemSpec`・`FlowSpec`・`DecisionSpec`・`StatesSpec`・`GlossarySpec` など）。`flow-player`・`decision-player`・`states-player` は `HTMLElementTagNameMap` に登録され、`document.createElement('flow-player')` などが各要素の型になる
  - `@kodansha/diagram-player/node`（DOM を使わない Node 向け）：`migrate`・`SpecVersionError`・`validateBundle`・`validateFlow`・`validateGlossary`・`validateSystem`・`validateTermRefs`・`BUILTIN_ICON_NAMES`・`G`・`Layout` と図の JSON の型。描画（`mount` など）や読み込み（`fromBundle`・`loadFlows`）、カスタム要素は含まない（`validateDecision`・`validateStates` もブラウザ向けのエントリーだけにある）
- 4ee837a: `<flow-player>` に `hide` 属性を足す。`hide="steps gloss legend"` のように、サイドパネルのカード（`now`・`steps`・`gloss`）と凡例（`legend`）を空白区切りで指定して隠せる。カードをすべて隠すと図が幅いっぱいに広がる。JavaScript API では `mount` の `hide` オプションと `Controller.setHide()` で同じ指定ができる

## 0.7.0

### Patch Changes

- fc52ba5: diagram-docs と diagram-player の正式ロゴをパッケージに同梱し、README とデモに掲載する。
- 7e815fa: 状態の図の「筋書き」を「シナリオ」にそろえる。状態の図のボタンの見出しは「シナリオを選ぶ」になる。README・仕様・skill の言い方も同じにした。

## 0.6.2

### Patch Changes

- 8e2cb8e: 通信内容のタブ名で、決まった名前のないキー（`input`・`task` など）の先頭を大文字にし、`Headers`・`Body` と見た目をそろえる。

## 0.6.1

### Patch Changes

- a0369b8: 図の上に出る通信の吹き出しを読みやすくする。塗りを種類の色の薄い面と枠線に変え、文字を本文の色・13px の本文フォントにした。経由・ステータスコード・`{…}` だけ等幅フォントで出す。吹き出しは動く点を追わず線の中ほどに止まり、ノードに重なるときはその上へ（上に余地がなければ下へ）逃げる。

## 0.3.2

### Patch Changes

- d83ef89: 図のノードなどから用語を切り替えた際、解説の本文を短くフェード・スライドさせる。連続した選択では最新の用語を表示し、視差効果を減らす設定ではアニメーションを省く。
- d73eb13: 公開用の見本を、架空のイベント申込サービス「つどい」に統一する。同時申込・キャンセル待ち・期限切れ・通知再試行を、流れ・判定・状態の図と用語集で説明する。資料と同梱ガイドの特定システム・配信サービスへの依存を取り除き、既存の出力制約と配布設定は維持する。

## 0.3.1

### Patch Changes

- e44ca51: 横長のシーケンス図で再生中の矢印の先端を追従し、到着先が見切れないようにする。高さの上限で縮小された図のスクロール幅を描画幅に揃え、右端の余分な空白を解消する。ビューポートの高さだけを変えた場合もサイズと完了済みステップの表示位置を再計算する。
- 4731612: README を基本的な使い方中心に整理し、詳細仕様・組み込み・開発手順をガイドに分離する。図の仕様を含むガイドを配布し、同梱 skill の参照先を更新する。system.json は流れの図で使い、判定・状態の図では使わないことを明記する。

## 0.3.0

### Patch Changes

- 2b6d2c2: 「使わない部分も表示」は表示を切り替えてもレイアウトが変わらないフローでは非表示にする。図が画面に入るとフローを最後まで自動再生し、停止・手動のステップ選択後は画面に再び入っても勝手に再開しない。
- 2b6d2c2: フローの位置合わせを説明欄・操作欄の余白を含むセクション全体に広げる。標準の操作要素と player の独自操作対象（SVG のノード・線・吹き出し、折りたたみ見出し）では位置合わせを発火させず、既存の操作を優先する。

  図の右側にある説明カードの開閉に、高さ・フェード・矢印のアニメーションを追加する。動きを減らす設定では即座に切り替える。

  再生・ステップ移動で「現在のステップ」の内容が更新される際に、短いフェードとスライドを追加する。連続操作では直前のアニメーションを取り消して最新の内容を表示し、折りたたみ中・動きを減らす設定では省略する。

## 0.2.0

### Patch Changes

- 5cc2b5f: `ajv` を 8.20.0 に上げ、脆弱性を直す。

## 0.1.0

### Minor Changes

- 12d494f: 最初のパッケージリリース。
