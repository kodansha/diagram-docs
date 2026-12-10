# @kodansha/diagram-docs

## 0.12.1

### Patch Changes

- b073e12: 見本の架空のイベント申込サービスの名前を「つどい」から「セキトリ」に変える。同梱のドキュメントにある見本の名前と場所（examples/sekitori）も合わせる。
- Updated dependencies [b073e12]
  - @kodansha/diagram-player@0.12.1

## 0.12.0

### Minor Changes

- 415df17: `diagram-docs validate [paths...]` を足した。diagram-docs が依存する diagram-player で図の JSON を検証する（既定は設定の `flowsDir`、`--json` も使える）。diagram-player の資料とスキーマを `player/` に同梱し、依存の版を固定したので、`pnpm add -D @kodansha/diagram-docs` だけで資料のビルドから図の検証までできる。

### Patch Changes

- Updated dependencies [415df17]
  - @kodansha/diagram-player@0.12.0

## 0.11.0

### Patch Changes

- 19a0975: 同梱の skill に、状態の図の説明欄は `fields` で行を足し引きし、言葉は `labels` で変えられることを足した。
- Updated dependencies [bea9239]
  - @kodansha/diagram-player@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [d09c136]
  - @kodansha/diagram-player@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [947f06c]
  - @kodansha/diagram-player@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [3e15772]
- Updated dependencies [4ee837a]
  - @kodansha/diagram-player@0.8.0

## 0.7.0

### Minor Changes

- f48c8db: メニューの見出しを開け閉めできるようにする。設定の `groups` に `{ name, open, groups }` を書くと、その見出しにボタンが付き、下に別の見出しを入れられる

### Patch Changes

- ce338db: 書き方ガイドと skill の「地図」を「構成図」にそろえる
- fc52ba5: diagram-docs と diagram-player の正式ロゴをパッケージに同梱し、README とデモに掲載する。
- 7e815fa: 状態の図の「筋書き」を「シナリオ」にそろえる。状態の図のボタンの見出しは「シナリオを選ぶ」になる。README・仕様・skill の言い方も同じにした。
- Updated dependencies [fc52ba5]
- Updated dependencies [7e815fa]
  - @kodansha/diagram-player@0.7.0

## 0.6.0

### Minor Changes

- 6448d64: ヘッダーに検索窓を付ける。全ページの本文を見出しごとに探し、選ぶとその見出しへ飛ぶ（`/` か Ctrl/⌘+K で検索窓に移る）。索引はビルド時に `assets/search.json` として書き出すため、出力のファイル数が 1 つ増える。JavaScript が動かない環境では検索窓を出さない。

## 0.5.0

### Minor Changes

- 934395c: メニューの見出しの下が、フォルダのトップページ 1 つとその下のページだけのときは、見出しそのものをそのトップページへのリンクにし、横のボタンで開け閉めできるようにする。見出しとトップページの項目（「一覧」など）が二重に並ばない。見出しの下にほかの項目もあるときと、フォルダを使っていないサイトのメニューは変わらない。

## 0.4.0

### Minor Changes

- 490b08d: 0.2 までの URL（`xxx.html`）から `xxx/` への移動用 HTML を、既定では書かない。ページ 1 つにつき 1 ファイル減り、ページの多いサイトでは出力のファイル数がほぼ半分になる。

  **動きが変わる点**：`xxx.html` の URL は開けなくなる。そのころの URL を共有していて生かしたいときは、設定に `htmlRedirects: true` を書く。

- 07b8309: メニューで、フォルダのページをそのフォルダのトップページ（`README.md` / `index.md`）の下に一段下げて入れ、開け閉めできるようにする。今見ているページがそのフォルダの中にあれば開いている。フォルダを使っていないサイトのメニューは変わらない。
- 490b08d: `sourceDir` の下のフォルダの Markdown もページにする。URL はフォルダの構成をそのまま反映し（`knowledge/meetings/kickoff.md` → `knowledge/meetings/kickoff/`）、各フォルダの `README.md`（無ければ `index.md`）はそのフォルダのトップページになる。`kind` の無いページは、上のフォルダの `README.md` の `kind` の見出しに入る。`flowsDir` と出力先が `sourceDir` の中にあっても、ページとしては読まない。

  ページにしないものは、設定の `exclude` にパターンで書く（`drafts/`、`adr/**`、`**/_*.md` など）。

  **動きが変わる点**：これまで読まなかった `sourceDir` の下のフォルダの `.md` もページになる。今までどおり直下だけにするには `exclude: ['*/']` を書く。

### Patch Changes

- 89a643b: ページの出力と、そのままコピーするファイル（`flowsDir` の図の JSON やアイコン、`assets/` のファイル）がファイルとフォルダで同じ名前になるとき、ファイルシステムのエラーではなく、重なる 2 つの元を出してビルドの最初に止める。

## 0.3.2

### Patch Changes

- d73eb13: 公開用の見本を、架空のイベント申込サービス「つどい」に統一する。同時申込・キャンセル待ち・期限切れ・通知再試行を、流れ・判定・状態の図と用語集で説明する。資料と同梱ガイドの特定システム・配信サービスへの依存を取り除き、既存の出力制約と配布設定は維持する。
- Updated dependencies [d83ef89]
- Updated dependencies [d73eb13]
  - @kodansha/diagram-player@0.3.2

## 0.3.1

### Patch Changes

- 4731612: README を基本的な使い方中心に整理し、詳細仕様・組み込み・開発手順をガイドに分離する。図の仕様を含むガイドを配布し、同梱 skill の参照先を更新する。system.json は流れの図で使い、判定・状態の図では使わないことを明記する。
- Updated dependencies [e44ca51]
- Updated dependencies [4731612]
  - @kodansha/diagram-player@0.3.1

## 0.3.0

### Minor Changes

- 96156e0: 資料の URL を `flows.html` などから `flows/` などのディレクトリ形式に変更。directory index 配信に対応し、旧 `.html` URL はクエリとフラグメントを維持して新 URL に移動する。ページ間の遷移、図・用語集・アセットの相対参照と開発サーバーも新形式に対応。

### Patch Changes

- 2b6d2c2: フローの位置合わせを説明欄・操作欄の余白を含むセクション全体に広げる。標準の操作要素と player の独自操作対象（SVG のノード・線・吹き出し、折りたたみ見出し）では位置合わせを発火させず、既存の操作を優先する。

  図の右側にある説明カードの開閉に、高さ・フェード・矢印のアニメーションを追加する。動きを減らす設定では即座に切り替える。

  再生・ステップ移動で「現在のステップ」の内容が更新される際に、短いフェードとスライドを追加する。連続操作では直前のアニメーションを取り消して最新の内容を表示し、折りたたみ中・動きを減らす設定では省略する。

- aebc969: 人が読む書き方の案内（`docs/writing.md`）をパッケージに入れる。skill にも、1 つの ` ```flow ` には同じ地図の流れだけを並べること、` ```decision ` のすぐ次の表もサイトで消えることなどを足す。
- Updated dependencies [2b6d2c2]
- Updated dependencies [2b6d2c2]
  - @kodansha/diagram-player@0.3.0

## 0.2.0

### Minor Changes

- 992ca2b: コーディングエージェント向けの skill（skills/diagram-docs/SKILL.md）をパッケージに入れる。`npx skills experimental_sync` で、使う側のリポジトリの .agents/skills と .claude/skills につながる。
- 5cc2b5f: サイトで Mermaid の図を描くのをやめ、`mermaid` の依存を外す（mermaid に含まれる KaTeX などの脆弱性ごと無くすため）。` ```mermaid ` のブロックはサイトではコードとして見える。` ```decision ` / ` ```states ` の直後に置いた GitHub 向けの Mermaid は、これまでどおりサイトでは消える。あわせて `markdown-it` を 14.3.3 に上げ、脆弱性を直す。

### Patch Changes

- Updated dependencies [5cc2b5f]
  - @kodansha/diagram-player@0.2.0

## 0.1.0

### Minor Changes

- 12d494f: 最初のパッケージリリース。

### Patch Changes

- Updated dependencies [12d494f]
  - @kodansha/diagram-player@0.1.0
