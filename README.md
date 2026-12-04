<h1><img src="packages/diagram-docs/docs/brand/logo.svg" alt="diagram-docs" width="280"></h1>

[![npm: @kodansha/diagram-docs](https://img.shields.io/npm/v/@kodansha/diagram-docs?label=%40kodansha%2Fdiagram-docs)](https://www.npmjs.com/package/@kodansha/diagram-docs) [![npm: @kodansha/diagram-player](https://img.shields.io/npm/v/@kodansha/diagram-player?label=%40kodansha%2Fdiagram-player)](https://www.npmjs.com/package/@kodansha/diagram-player) [![CI](https://github.com/kodansha/diagram-docs/actions/workflows/ci.yml/badge.svg)](https://github.com/kodansha/diagram-docs/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**AWS の構成図を再生して、矢印を押すと通信の中身まで読める。** diagram-docs は、Markdown と JSON から、読む人が操作できる技術資料を作る。

[![diagram-docsの紹介動画。システムの動きを、図の上で追える。](docs/readme/demo-poster.png)](docs/readme/demo.mp4)

**[ブラウザで触れるデモ](https://kodansha.github.io/diagram-docs/)** ／ [デモ動画（ナレーション・BGM・字幕付き）](docs/readme/demo.mp4) ／ [デモの見どころ](examples/tsudoi/docs/dev/README.md)

静的な構成図は、システムの全体像やサービスのつながりを共有するのに向いている。diagram-docs は、その図を読んだ人が「どの順番で動く？」「この矢印で何が流れる？」「失敗したらどこへ進む？」と気になったとき、図の上で答えを探せるようにする。

| 知りたいこと | 図の上でできること |
|---|---|
| どこに何があり、どの順番で動く？ | 公式アイコンと入れ子の枠で AWS の構成を見渡し、同じ図で処理を一歩ずつ再生する |
| 矢印の先に何が渡る？ | 矢印を押して HTTP・SQL・JSON を開き、同じ流れをシーケンス図に切り替える |
| このサービスは何を担当している？ | ノードから用語の解説を開き、仕組み・この構成での使い方・設定の落とし穴を読む |
| 入力やタイミングが違うとどうなる？ | 入力例を替えて判定が止まる規則を比べ、別のシナリオで状態の変化を再生する |

[デモサイト](https://kodansha.github.io/diagram-docs/) で、すぐに試せる。手元では開発手順の `corepack pnpm docs:dev` で開ける。

## できること

### 構成図と通信の再生 — `<flow-player>`

CloudFront と S3 による画面配信、VPC 内の申込処理、定期起動する通知タスクとログを、一枚の構成図からたどれる。VPC やサブネットは入れ子の枠で分け、AWS のサービスは公式 SVG で見分けられる。図のノードや境界には独自の SVG も使える。[AWS 構成図サンプル](examples/tsudoi/docs/dev/aws-architecture.md)

<img src="docs/readme/aws-architecture.png" alt="AWS公式アイコンで画面配信、VPC内の申込処理、メール配信、定期起動とログを描いた構成図" width="900">

### 判定の図 — `<decision-player>`

「上から順に見て、最初に当てはまったもので決まる」判定（リクエストの振り分け、権限など）を梯子の形で描く。例を選ぶと、通り過ぎた規則・決まった規則・見られることのない規則が分かれて見える。

<img src="docs/readme/decision-player.png" alt="イベント申込の判定。「満席でも申込済み」を選ぶと、満席判定より先に自分の申込を返す規則で止まる" width="720">

### 状態の図 — `<states-player>`

状態の移り変わりを描き、シナリオ（遷移の並び）を再生する。一歩ごとに、その時点の画面・自動処理・人がやることが出る。

<img src="docs/readme/states-player.png" alt="キャンセル待ちから案内中・参加確定・当日の受付へ。返事が間に合わないと案内期限切れになる" width="720">

### 用語の解説 — 図から開く用語集

申込 API のノードを押すと、ECS と Fargate の分担、API と通知ワーカーそれぞれの役割、ネットワーク設定の注意点まで、図の横で読める。見出し・箇条書き・注意欄で整理され、詳しく確かめたいときは AWS の出典へ進める。

<img src="docs/readme/glossary-drawer.png" alt="AWS構成図の横にECS on Fargateの解説を開いた画面。役割の分担、構成での使い方、注意点、出典が見出しで整理されている" width="900">

### 資料サイト — `diagram-docs`

Markdown に図のブロックを置き、用語集・メニュー・注記を備えた静的サイトを作る。元の Markdown は GitHub でも読め、サイトは静的ホスティングで配信できる形で書き出す。

<img src="docs/readme/docs-site.png" alt="架空のイベント申込サービス「つどい」の資料。左にメニュー、中央にすべての流れを再生する図、右にいまのステップの説明" width="720">

図は JSON で管理し、変更を差分でレビューできる。`diagram-player validate` は JSON の形式やノード・用語などの参照の整合性を検証する。実際のコードと図の内容が一致するかは、利用側のテストやレビューで確かめる。

## 使い始める

| パッケージ | 中身 |
|---|---|
| <img src="packages/diagram-player/docs/brand/mark.svg" width="22" height="22" alt="">&nbsp;[@kodansha/diagram-player](packages/diagram-player/README.md) | 図の Web Component、JSON の schema、`diagram-player validate` |
| <img src="packages/diagram-docs/docs/brand/mark.svg" width="22" height="22" alt="">&nbsp;[@kodansha/diagram-docs](packages/diagram-docs/README.md) | 資料サイトを作る CLI（`build` / `dev`）とコーディングエージェント向けの skill |

どちらも npm に出している。資料サイトを作るなら両方を入れる。使い方は [diagram-docs の README](packages/diagram-docs/README.md#使い方) にある。

```bash
pnpm add -D @kodansha/diagram-docs @kodansha/diagram-player
```

Markdown への図の埋め込みは [書き方ガイド](packages/diagram-docs/docs/writing.md)、図の JSON は [diagram-player の仕様](packages/diagram-player/docs/spec.md) を参照。Claude Code や Codex で資料と図を作るための [skill](packages/diagram-docs/README.md#コーディングエージェント向けの-skill) も同梱している。

## 開発

```bash
corepack pnpm install
corepack pnpm test         # 両方のパッケージのテスト
corepack pnpm build        # diagram-player を作り、見本の資料（examples/tsudoi）を書き出す
corepack pnpm docs:dev     # 見本の資料を http://localhost:4400/ で開く
corepack pnpm test:browser # ブラウザの回帰テスト（インストール済みの Chrome を使う）
```

`examples/tsudoi` は独立して作った架空のイベント申込サービス。最後の 1 席への同時申込、キャンセル待ちの取り置きと期限切れ、通知失敗からの回復を題材に、3 種類の図と用語集を試せる。申込サービスの実装は含まない。サンプルの狙いは [設計メモ](docs/sample-design.md) にある。

README の画像・動画を更新するときは [再生成手順](docs/readme/README.md) を参照。

## リリース

[changesets](https://github.com/changesets/changesets) を使う。

1. パッケージを変える PR で `corepack pnpm changeset` を流し、変更の説明を足す
2. main に入ると、Release のワークフローが「Version Packages」の PR を作る
3. その PR をマージすると、版の上がったパッケージが npm に出る

2 つのパッケージは同じ版で上げる（`.changeset/config.json` の `linked`）。

npm への公開は Trusted Publishing（OIDC）で行い、トークンは使わない。npmjs.com の各パッケージの設定で、このリポジトリの `release.yml` を信頼している。

## ライセンス

[MIT](LICENSE) © 2026 KODANSHAtech LLC.
