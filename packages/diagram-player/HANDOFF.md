# 開発メモ（diagram-player）

使い方は [README](README.md)、構造と操作対象の登録規約は [開発ガイド](docs/development.md) を参照。

## 目的と構成

システムの通信・判断・状態を、人が行き来して理解するための図の部品。図はJSONで管理し、Web Componentsとして既存サイトにも埋め込める。

- `system.json` は流れの図で共有する構成図。判定と状態はそれぞれ独立したJSONを使う。
- Shadow DOMで埋め込み先のCSSと分離し、フォントとテーマはホストから指定できる。
- 全ファイルに `specVersion: 1` を書く。形式を変更する場合は移行処理も用意する。
- スキーマと参照の整合性はCLIとブラウザで検証する。業務ロジックや実装との一致は利用側で確かめる。
- サーバーでimportされても例外を出さない。SSRの回帰テストを維持する。

## 共通サンプル

リポジトリの `examples/sekitori` に、架空のイベント申込サービス「セキトリ」を置く。サイト・単独HTML・テスト・READMEの画像と動画が同じJSONを使う。見せる要素とその理由は `docs/sample-design.md` を参照。

パッケージのディレクトリで次を実行できる。

```bash
npm test
npm run typecheck
npm run validate:example
```

単独HTMLは、リポジトリのルートで `python3 -m http.server 8766` を実行して `http://localhost:8766/examples/sekitori/player.html` から開く。先にこのパッケージをビルドする。

## 制約と配布

- ノード配置は `layer` と `row` で指定する。自動配置は行わない。
- ノードを避けて経路を引くが、線同士の重なりをすべて解消するわけではない。
- 列・行を詰める表示と全体の配置（`show-all`）を切り替えられる。これとは別に、幅に収まらない構成図を枠の幅に縮める表示（`fit="all"`）と、読める大きさでステップを追う表示（既定）も切り替えられる。異なる構成図の流れを一つのプレーヤーに混ぜない。
- `dist/` はGitに含めない。配布パッケージにはビルド結果を含める。
- npm に `@kodansha` スコープで公開する。リリースは changesets と GitHub Actions の Trusted Publishing（OIDC）で行う。

過去の手動検証の記録を現在の保証として使わず、変更に応じて型チェック・CLI・ブラウザを確認する。
