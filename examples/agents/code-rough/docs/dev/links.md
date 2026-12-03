---
kind: 参照
nav: リンクの行き先
summary: Markdown に GitHub 向けの相対パスで書いたリンクを、サイトではどこへ向けるか。上から見て最初に当てはまった規則で決まる。
checked: 2026-12-03（main の f45ac38）
code: [packages/diagram-docs/src/markdown.mjs]
---

# Markdown のリンクの行き先

`classifyHref` が、リンクを書いたファイルからの相対パスとして解決したうえで決める。例を選ぶと、どの規則を通ってどこで決まるかが見える。

```decision
link-kind
```

| # | 当てはまるとき | サイトでは |
|---|---|---|
| 1 | `https:` などのスキーム・`#`・`//` で始まる | そのまま |
| 2 | サイトのページ（.md かフォルダ） | ページの URL（`build.md` → `build/`） |
| 3 | `flowsDir` そのもの | `flows/` |
| 4 | `<flowsDir>/glossary.json#<id>` | `glossary/#term-<id>`、用語のチップ |
| 5 | `<flowsDir>/<流れ>.json#step-<n>` | `flows/#<id>`、同じページの図をそのステップへ動かす |
| 6 | 設定に `repoUrl` が無い | 書いたまま |
| 7 | どれでもない | `<repoUrl>/blob/<branch>/…`（末尾が `/` なら `tree`） |

:::rule
図の例は [test/docs-diagrams.test.mjs](../../packages/diagram-docs/test/docs-diagrams.test.mjs) が本物の `classifyHref` に通して確かめている。規則を変えたら、図の JSON とこの表も同じ PR で直す。
:::

:::note 公開時の注記（人が追記）
このテストは、エージェントが作業したリポジトリでは通っていた。この例のフォルダに置いただけで、import 先の `../src/markdown.mjs` も無いため、ここでは実行していない。
:::
