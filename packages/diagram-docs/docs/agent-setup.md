# skill の設定

基本の同期コマンドは [README](../README.md#コーディングエージェント向けの-skill) を参照。パッケージの `skills/diagram-docs/SKILL.md` を、利用側の `.agents/skills/` と `.claude/skills/` につなぐ。リンク先は `node_modules` 内なので、パッケージの更新で skill も新しくなる。

## 依存のインストール後に自動同期する

skills CLI を開発依存に追加する。`npx` で一度実行するだけでは、`prepare` から利用できない。

```bash
pnpm add -D skills
```

`package.json` の既存の scripts に `prepare` を追加する。既に `prepare` があれば、その処理に同期コマンドを組み込む。

```json
{
  "scripts": {
    "prepare": "skills experimental_sync -y"
  }
}
```

同期時に `skills-lock.json` ができる。`.agents/skills/diagram-docs` と `.claude/skills/diagram-docs` は `node_modules` を指すリンクなので、git の管理対象から外す。

## skill だけを導入する

リポジトリから直接導入できる。private リポジトリのため、git または gh の認証が必要。

```bash
npx skills add kodansha/diagram-docs --skill diagram-docs
```

資料のビルドや図の検証には、別途パッケージのインストールが必要。
