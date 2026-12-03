# diagram-docs

Markdown と [diagram-player](../diagram-player/README.md) の図から、静的な資料サイトを作る CLI。元の Markdown は GitHub でも読め、サイトは静的ホスティングで配信できる形で書き出す。

## 使い方

### インストール

現在の配布先である GitHub Packages（`@kodansha` スコープ）から入れる。リポジトリの `.npmrc` にレジストリを設定する。

```ini
@kodansha:registry=https://npm.pkg.github.com
```

認証設定はホームの `~/.npmrc` に一度だけ追加し、`read:packages` のあるトークンを `NODE_AUTH_TOKEN` に設定する。

```bash
echo '//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}' >> ~/.npmrc
```

GitHub Actions では、`actions/setup-node` の `registry-url: https://npm.pkg.github.com` と `scope: '@kodansha'` で認証設定を生成する。

```bash
pnpm add -D @kodansha/diagram-docs @kodansha/diagram-player
```

`diagram-player` も直接の開発依存に入れる。pnpm で schema・検証コマンド・同梱ドキュメントを利用側から参照するために必要。

### 設定と実行

リポジトリのルートに `diagram-docs.config.mjs` を置く。パスは設定ファイルのあるフォルダからの相対パス。

```js
export default {
  title: '開発者向け資料',
  sourceDir: 'docs/dev',
  outDir: 'docs-site',
  flowsDir: 'docs/dev/flows', // 図を使わない場合は省略
  repoUrl: 'https://github.com/your-org/your-repo',
};
```

```bash
pnpm exec diagram-docs dev   # http://localhost:4400/ でプレビュー。保存すると再生成
pnpm exec diagram-docs build # outDir に書き出し、出力の制約を検証
```

生成に失敗した場合は、前回成功した出力を残す。設定の一覧と既定値は [設定ガイド](docs/configuration.md) を参照。

### コーディングエージェント向けの skill

Claude Code や Codex に資料と図の書き方を渡す skill を同梱している。[skills CLI](https://github.com/vercel-labs/skills) で、インストールしたパッケージから同期する。

```bash
npx skills experimental_sync -a claude-code -a codex -y
```

自動同期や skill 単体の導入は [skill の設定](docs/agent-setup.md) を参照。

## ガイド

- [Markdown の書き方](docs/writing.md)：図の埋め込み、front matter、リンク、注記
- [図の JSON 仕様](../diagram-player/docs/spec.md)：流れ・判定・状態・用語集
- [開発](docs/development.md)：内部構成とテスト

## 出力の制約

`build` は、100 ファイル以内、ファイル名が英数字と `_` `-` `.` 空白のみ、階層が 10 段以内であること、および許可されたファイル形式（HTML・CSS・JS・JSON・画像など）であることを検証する。制約から外れるとビルドは失敗する。

## ライセンス

[MIT](LICENSE) © 2026 KODANSHAtech LLC.
