---
kind: はじめに
nav: Get Started
summary: パッケージと skill を入れ、Claude Code や Codex に資料と図を書かせて、手元で見るまで。仕組みを知るための最小の手書きの例と、図だけを使う方法も。
---

# Get Started

## コーディングエージェントに書かせる前提

diagram-docs の資料は、基本的に Claude Code や Codex などのコーディングエージェントに書かせる前提で作っています。

図は JSON で書きます。構成図の箱の位置、流れの各ステップ、そこで送る HTTP や SQL の中身まで書くため、流れ 1 つで数百行、資料全体では千行を超えることも珍しくありません。人が手で書くと膨大な時間がかかります。人は材料と目的を渡し、できた図を見て直しを頼む側に回るのが現実的です。

## エージェントに書かせて始める

**1. 入れる**

```bash
pnpm add -D @kodansha/diagram-docs @kodansha/diagram-player
```

**2. skill を入れる**

`@kodansha/diagram-docs` には、エージェントに資料と図の書き方を教える skill が入っています。[skills CLI](https://github.com/vercel-labs/skills) で、入れたパッケージから同期します。

```bash
npx skills experimental_sync -a claude-code -a codex -y
```

**3. 頼む**

エージェントに、材料と目的を渡します。

```text
src/api のコードを読んで、申込を受けてから確認メールを送るまで何がどの順で動くかを、
開発者向けの資料にして。構成図を 1 つと、申込の流れ、メールが失敗したときの流れを入れて。
```

エージェントは設定ファイル・構成図と流れの JSON・Markdown を書き、`diagram-player validate` で形式と参照を確かめます。読み手、範囲（何から何まで）、欲しい図（構成図・流れ・判定・状態）を書いておくと、狙いどおりの資料になりやすくなります。

**4. 見る・書き出す**

```bash
pnpm exec diagram-docs dev    # http://localhost:4400/ でプレビュー。保存すると作り直す
pnpm exec diagram-docs build  # outDir に静的なファイルを書き出す
```

書き出したフォルダは、そのまま静的ホスティングに置けます。このサイトは GitHub Pages で配信しています。

## 仕組みを知る：最小の構成を手で書く

エージェントが書いたものを読んだり直したりするときのために、いちばん小さい形を手で書いてみます。

**1. 設定を置く**（リポジトリのルートに `diagram-docs.config.mjs`）

```js
export default {
  title: '開発者向け資料',
  sourceDir: 'docs/dev',
  flowsDir: 'docs/dev/flows',
  outDir: 'docs-site',
};
```

**2. 構成図と流れを JSON で書く**（`docs/dev/flows/`）

`system.json` に箱を置き、流れの JSON でステップを並べます。

```json
{
  "specVersion": 1,
  "name": "はじめての構成図",
  "layers": [{ "id": "client", "label": "利用者" }, { "id": "server", "label": "サーバー" }],
  "nodes": [
    { "id": "browser", "label": "ブラウザ", "layer": "client", "row": 0, "icon": "browser" },
    { "id": "api", "label": "API", "layer": "server", "row": 0, "icon": "server" }
  ]
}
```

```json
{
  "specVersion": 1,
  "id": "hello",
  "title": "はじめての流れ",
  "system": "system.json",
  "steps": [
    { "from": "browser", "to": "api", "type": "request", "label": "一覧を取得",
      "data": { "start": "GET /api/events" } },
    { "from": "api", "to": "browser", "type": "response", "label": "200 OK",
      "data": { "start": "HTTP/1.1 200 OK", "body": { "events": [] } } }
  ]
}
```

**3. Markdown に埋め込む**（`docs/dev/README.md`）

````md
# 一覧の取得

```flow
hello
```
````

あとは上と同じく `dev` で見られます。

## サイトを作らずに図だけ使う

既存の資料サイトや HTML のページに図だけを足すなら、`@kodansha/diagram-player` だけで足ります。パッケージの `dist/diagram-player.js` を配信し、HTML に要素を置きます。

```html
<script type="module" src="/diagram-player.js"></script>
<flow-player src="flows/reservation.json"></flow-player>
```

## このデモのファイル

| ファイル | 役割 |
|---|---|
| `diagram-docs.config.mjs` | サイトの設定（名前・フォルダ・流れの並び・メニューの見出し） |
| `examples/tsudoi/docs/dev/*.md` | 各ページ。`README.md` がトップページで、そこからのリンクの順がメニューの順になる。front matter の `kind` で、はじめに・デモの下のどの見出しに入るかが決まる |
| `examples/tsudoi/docs/dev/architecture/` | フォルダにまとめたページ。`README.md` が全体の構成、その下に申込APIの中 |
| `examples/tsudoi/docs/dev/flows/system.json` | アプリケーションの構成図。[全体の構成](architecture/README.md)などの流れで使う |
| `examples/tsudoi/docs/dev/flows/system-aws.json` | AWS の構成図。[トップ](README.md)と[AWS 構成の詳細](aws-architecture.md)で使う |
| `examples/tsudoi/docs/dev/flows/*.json` | 流れ・判定・状態の図と、用語集 |
| `.github/workflows/pages.yml` | main への push で書き出し、GitHub Pages に出す |

## もっと詳しく

- [Markdown の書き方](../../../../packages/diagram-docs/docs/writing.md)：図の埋め込み、front matter、ステップへのリンク、注記
- [図の JSON 仕様](../../../../packages/diagram-player/docs/spec.md)：流れ・判定・状態・用語集の書き方
- [設定ガイド](../../../../packages/diagram-docs/docs/configuration.md)：設定の一覧と既定値
- [コーディングエージェント向けの skill](../../../../packages/diagram-docs/docs/agent-setup.md)：Claude Code や Codex に資料と図を書かせる
- [GitHub のリポジトリ](https://github.com/kodansha/diagram-docs) ／ [npm: @kodansha/diagram-docs](https://www.npmjs.com/package/@kodansha/diagram-docs) ／ [npm: @kodansha/diagram-player](https://www.npmjs.com/package/@kodansha/diagram-player)
