---
kind: はじめに
nav: できること
summary: diagram-docs で作れる図と資料サイトの機能。それぞれ、このデモのどこで見られるかを並べる。
---

# diagram-docs でできること

## 2 つのパッケージ

diagram-docs は 2 つのパッケージでできています。このサイトは両方を使い、Markdown と図の JSON から書き出しています。

| パッケージ | 役割 |
|---|---|
| ![](flows/icons/diagram-player.svg)&nbsp;`@kodansha/diagram-player` | 図の Web Component（`<flow-player>`・`<decision-player>`・`<states-player>`）、JSON の schema、`diagram-player validate` |
| ![](flows/icons/diagram-docs.svg)&nbsp;`@kodansha/diagram-docs` | Markdown から資料サイトを作る CLI（`dev`・`build`）と、コーディングエージェント向けの skill |

## 機能と、このデモで見る場所

| やりたいこと | 書き方 | このデモで見る場所 |
|---|---|---|
| 構成図の上で、処理を一歩ずつ再生する。矢印から HTTP・SQL を開く | 流れの JSON と ` ```flow ` | [トップ](README.md)、[最後の1席](reservation.md) |
| 同じ流れをシーケンス図で見る | ` ```flow sequence ` | [ログイン](login.md)、[AWS 構成の詳細](aws-architecture.md#応答が途中で途切れたら) |
| 「上から順に見て、最初に当てはまったもので決まる」判定を比べる | `kind: "decision"` の JSON と ` ```decision ` | [受付の判定](admission.md) |
| 状態の移り変わりを、シナリオで再生する | `kind: "states"` の JSON と ` ```states ` | [キャンセル待ち](waitlist.md#同じ案内から違う結末へ) |
| 図のノードから用語の解説を開く | `glossary.json` | 図のノードを押す。一覧は用語集のページ |
| 関係するページをまとめ、メニューで開け閉めする | フォルダに `README.md` と下のページを置く | メニューの「全体の構成」の横のボタン（下に[申込APIの中](architecture/transaction.md)） |
| メニューの見出しを開け閉めし、見出しの下に見出しを入れる | 設定の `groups` に `{ name, open, groups }` を書く | メニューの「はじめに」と「デモ」 |
| 本文から特定のステップへ飛ぶ | `[5](flows/reservation.json#step-5)` のようなリンク | [最後の1席](reservation.md)の本文の番号 |
| GitHub で元の Markdown を読む人にも、図の形を見せる | ` ```states ` の直後に ` ```mermaid ` を置く。サイトでは描かず、GitHub では Mermaid の図になる | [キャンセル待ち](waitlist.md)の元の Markdown |

メニュー・検索・注記（`:::rule` など）も付きます。メニューの「すべての流れを再生」と「用語集」は、図の JSON から自動で作られるページです。各ページのいちばん下の「このページの元」から、そのページの Markdown を GitHub で開けます。

始め方は [Get Started](getting-started.md) にあります。
