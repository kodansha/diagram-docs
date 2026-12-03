---
kind: はじめに
nav: diagram-docs について
summary: このサイトは、Markdown と JSON から diagram-docs で書き出したもの。何ができて、どう始めて、どのファイルがどのページになったかをまとめる。
---

# diagram-docs について

## このサイトの正体

ここに並ぶページは、架空のイベント申込サービス「つどい」の開発資料です。diagram-docs で、Markdown と図の JSON から書き出しています。各ページのいちばん下にある「このページの元」から、そのページの Markdown を GitHub で開けます。

diagram-docs は 2 つのパッケージでできています。

| パッケージ | 役割 |
|---|---|
| `@kodansha/diagram-player` | 図の Web Component（`<flow-player>`・`<decision-player>`・`<states-player>`）、JSON の schema、`diagram-player validate` |
| `@kodansha/diagram-docs` | Markdown から資料サイトを作る CLI（`dev`・`build`）と、コーディングエージェント向けの skill |

## できること

| やりたいこと | 書き方 | このデモで見る場所 |
|---|---|---|
| 構成図の上で、処理を一歩ずつ再生する。矢印から HTTP・SQL を開く | 流れの JSON と ` ```flow ` | [トップ](README.md)、[最後の1席](reservation.md) |
| 同じ流れをシーケンス図で見る | ` ```flow sequence ` | [ログイン](login.md)、[AWS 構成の詳細](aws-architecture.md#応答が途中で途切れたら) |
| 「上から順に見て、最初に当てはまったもので決まる」判定を比べる | `kind: "decision"` の JSON と ` ```decision ` | [受付の判定](admission.md) |
| 状態の移り変わりを、筋書きで再生する | `kind: "states"` の JSON と ` ```states ` | [キャンセル待ち](waitlist.md#同じ案内から違う結末へ) |
| 図のノードから用語の解説を開く | `glossary.json` | 図のノードを押す。一覧は用語集のページ |
| 関係するページをまとめ、メニューで開け閉めする | フォルダに `README.md` と下のページを置く | メニューの「全体の構成」の横のボタン（下に[申込APIの中](architecture/transaction.md)） |
| 本文から特定のステップへ飛ぶ | `[5](flows/reservation.json#step-5)` のようなリンク | [最後の1席](reservation.md)の本文の番号 |
| GitHub で元の Markdown を読む人にも、図の形を見せる | ` ```states ` の直後に ` ```mermaid ` を置く。サイトでは描かず、GitHub では Mermaid の図になる | [キャンセル待ち](waitlist.md)の元の Markdown |

メニュー・検索・注記（`:::rule` など）も付きます。メニューの「すべての流れを再生」と「用語集」は、図の JSON から自動で作られるページです。元の Markdown は GitHub でもそのまま読めます。

## 5 分で始める

**1. 入れる**

```bash
pnpm add -D @kodansha/diagram-docs @kodansha/diagram-player
```

**2. 設定を置く**（リポジトリのルートに `diagram-docs.config.mjs`）

```js
export default {
  title: '開発者向け資料',
  sourceDir: 'docs/dev',
  flowsDir: 'docs/dev/flows',
  outDir: 'docs-site',
};
```

**3. 構成図と流れを JSON で書く**（`docs/dev/flows/`）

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

**4. Markdown に埋め込む**（`docs/dev/README.md`）

````md
# 一覧の取得

```flow
hello
```
````

**5. 見る・書き出す**

```bash
pnpm exec diagram-docs dev    # http://localhost:4400/ でプレビュー。保存すると作り直す
pnpm exec diagram-docs build  # outDir に静的なファイルを書き出す
```

書き出したフォルダは、そのまま静的ホスティングに置けます。このサイトは GitHub Pages で配信しています。

## JSON を手で書かずに始める

`@kodansha/diagram-docs` には、Claude Code や Codex に資料と図の書き方を教える skill が入っています。パッケージを入れたあと、次のコマンドで skill を同期すると、「この API の申込処理を流れの図にして」のように頼めます。

```bash
npx skills experimental_sync -a claude-code -a codex -y
```

書かれた JSON は `diagram-player validate` で形式と参照を確かめられます。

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
| `examples/tsudoi/docs/dev/*.md` | 各ページ。`README.md` がトップページで、そこからのリンクの順がメニューの順になる |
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
