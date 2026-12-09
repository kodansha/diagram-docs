---
name: diagram-docs
description: リポジトリの開発者向け資料（diagram-docs の Markdown サイトと diagram-player の図）を書く・直す・確かめるときに使う。流れ図（system.json と流れの JSON）、判定の図、状態の図、用語集、front matter、図の埋め込み、diagram-docs build / dev / validate、静的サイトとして配信する形。コードを変えて資料や図とずれるときにも使う。
---

# diagram-docs で資料と図を書く

このリポジトリには `@kodansha/diagram-docs`（資料サイトを作る CLI）が入っている。図は、その依存の `@kodansha/diagram-player`（JSON から描く図）で描く。
Markdown は GitHub でもそのまま読め、サイトでは図が動く。出力は静的ホスティングで配信できる。

## 最初に読むもの

diagram-player の資料と JSON の決まりは、diagram-docs の中の `player/` に、diagram-docs が使う版のものが入っている（pnpm では `node_modules/@kodansha/diagram-player` が無いことがあるので、そちらは見ない）。図の検証も `diagram-docs validate` で行い、`diagram-player` を別に入れる必要はない。

- 設定：リポジトリの一番上の `diagram-docs.config.mjs`（`sourceDir` が Markdown、`flowsDir` が図の JSON、`outDir` が出力先）
- ページ・ブロック・リンク・注記を書くとき：`node_modules/@kodansha/diagram-docs/docs/writing.md`
- サイトの設定を変えるとき：`node_modules/@kodansha/diagram-docs/docs/configuration.md`
- 図の JSON を書くとき：`node_modules/@kodansha/diagram-docs/player/docs/spec.md`
- プレーヤーの組み込みや表示を調整するとき：`node_modules/@kodansha/diagram-docs/player/docs/integration.md`
- JSON の決まり：`node_modules/@kodansha/diagram-docs/player/schema/*.schema.json`。各ファイルの `"$schema"` に、その JSON からの相対パスでこれを書く
- 既にある資料と図。書き方・言葉づかい・図の粒度は、まず既存に合わせる

## 進め方

1. **コードを読む。** 図と文章は、推測でなくコードに書いてあることから作る。どのファイルのどこかを控えておく（front matter の `code` とリンクに使う）
2. **何で見せるか決める。**
   - 1 回の処理の流れ（誰が誰を呼ぶか）→ 流れ図（`flowsDir` の流れの JSON、` ```flow `）
   - 「上から見て最初に当てはまった規則で決まる」判定 → 判定の図（`kind: "decision"`、` ```decision `）
   - 状態の移り変わり → 状態の図（`kind: "states"`、` ```states `）
     - 説明欄の行（担当・いつ・処理内容・通知・操作ログ、状態の画面・システム・人）は標準の形。そのシステムに無い項目は埋めずに、`fields` で行を足し引きする。担当の言葉などは `labels` で変えられる（spec.md の「状態」）
   - それ以外の小さな図 → 表か箇条書き（` ```mermaid ` はサイトでは描かれず、コードとして出る）
3. **図の JSON を書く。** 流れの図は構成（`system.json`）と流れを定義し、下の「よい流れ図」を守る。判定・状態の図はそれぞれの JSON に規則・状態を定義し、`system.json` は使わない。用語集（`glossary.json`）は必要に応じて追加し、3 種類の図で共有できる
4. **Markdown に埋め込み、文章を書く。** 下の「Markdown の書き方」
5. **確かめる。** 下の「仕上げの確認」を全部通す
6. **コードを変えたら、同じ PR で資料と図も直す。** ずれた図は無いより悪い

## Markdown の書き方

- ページは `sourceDir` の下の `.md`（下のフォルダも読む。URL はフォルダの構成のまま。設定の `exclude` に書いたパスは読まない）。直下の `README.md`（無ければ `index.md`）がトップページで、メニューはそこからのリンク順
- 各フォルダの `README.md` はそのフォルダのトップページで、そこからのリンク順でフォルダのページが並ぶ。`kind` の無いページは、上のフォルダの `README.md` の `kind` の見出しに入る。リンクは GitHub と同じく、そのファイルからの相対パス（`knowledge/meetings/a.md` から用語なら `../../flows/glossary.json#id`）
- 図の JSON と `glossary.json` は `flowsDir` の直下に全部置く（下のフォルダは読まない）
- front matter（どれも任意）。値の後ろに `#` のコメントを書かない（値の一部として読まれ、id が合わずにビルドが止まる）

  ```yaml
  ---
  kind: 仕組み
  nav: 申込
  summary: 1〜2 文の要約
  checked: 2026-11-16（main の abc1234）
  flow: reservation
  code: [src/a.ts, infra/b.ts]
  terms: [seat-lock]
  ---
  ```

  - `kind`：メニューの見出し（設定の `groups` のどれか）
  - `nav`：メニューに出す短い名前（見出しが長いとき）
  - `summary`：ページの頭に出る要約
  - `checked`：コードと突き合わせた日
  - `flow`：ページの頭に置く流れ図の id
  - `code`：関係するコード（リポジトリの一番上から）
  - `terms`：関係する用語集の id

- 図の埋め込み：` ```flow ` の中に流れの id（複数ならタブになる。` ```flow sequence ` でシーケンス図から開く）、` ```decision ` / ` ```states ` の中に id。知らない id はビルドが止まる
- 1 つの ` ```flow ` には、同じ構成図（同じ `system`）を指す流れだけを並べる。1 つのプレーヤーは 1 つの構成図しか持てず、混ぜるとサイトの図がエラーになる（ビルドは止まらないので、`dev` で見て確かめる）。`flows/` と用語集の「出てくる流れ」に入るのは `system.json` を指す流れだけ
- GitHub 向けの代わり：` ```decision ` のすぐ次の表か Mermaid、` ```states ` のすぐ次の Mermaid は、サイトでは消えて図だけが残り、GitHub ではそのまま見える。` ```states ` の次の表と、間に文章を挟んだものは消えない
- 囲み：`:::rule 題` / `:::why` / `:::caution` / `:::measured` / `:::note` … `:::`（どれも題を付けられる）。決まり・理由・注意・実測・補足に使う。GitHub では文字のまま見える
- リンク：ほかのページは `xxx.md`（`xxx/` になる）、ステップは `flows/reservation.json#step-3`（同じページの図がそのステップを見せる。図が無ければ `flows/` へ行く。無いステップはビルドが止まる）、用語は `flows/glossary.json#seat-lock`、コードは相対パスで書けば GitHub に向く
- HTML は `<details>` `<summary>` `<br>` `<kbd>` `<sup>` `<sub>` だけ通る。ほかは文字として出る

## よい流れ図

- **1 本に 1 つのシナリオ。** 「最後の1席に申し込む」「案内を承諾する」のように、始まりと終わりがはっきりした 1 回の処理。全体の案内は別に 1 本（全体をひと回り）作ってよい
- **構成（system.json）は主な流れで 1 つを共有する。** そこに載らないもの（コードの中、デプロイ、テーブルの中）は、別の構成図（例: `system-code.json`）を作って流れにしてよい。ただしその流れは `flows/` に出ず、埋め込んだページでだけ見られる。ノードは実在するもの（サービス・関数・テーブル・外部 API・人）。`layer` と `row` で置き、AWS などの囲みは `groups`（入れ子は `parent`）。同じマスに 2 つ置かない
- **ステップ**
  - `label` は短い動詞句（「残席を読み直す」）
  - `type`：`request` / `response` / `async`（キューやイベント）/ `internal`（`from` と `to` が同じ。関数の中の処理）
  - `via`：`http` `aws-api` `in-function` `external-api` `dns` `event` `manual`。応答には普通付けない
  - `note`：そのステップで何が起き、**なぜそうなっているか**。コードを読まないと分からない理由を書く。読者がつまずく所を先回りする
  - `data`：実際に流れる中身。`start` が 1 行目（`GET /api/x` や `200 OK`）、ほかのキー（`headers` `body` `sql` `params` `rows` など）がタブになる。値は本物らしく、秘密は `<token>` のように伏せる
  - `terms`：そのステップで出てくる用語集の id
- **用語集**：流れが頼っているサービスや考え方を、初めての人向けに。`title`、1 文の `summary`、`about`（何か）、`here`（このシステムでどう使うか）、`pitfalls`（つまずき所）。出典の `links` と、確かめた日 `checked`
- 判定の図・状態の図は、例やシナリオが本当のコードと合うことを、使う側のテストで確かめる（図の JSON を読むテストを書く）

## 仕上げの確認

```bash
npx diagram-docs validate                # 設定の flowsDir の図の JSON（エラーは 1 で終わる。--json もある）
npx diagram-docs build                   # サイトを書き出し、リンク切れ・知らない id・出力の制約を確かめる
npx diagram-docs dev                     # http://localhost:4400/ で開いて目で見る
```

- `package.json` に `docs:build` などの scripts があれば、それを使う
- `dev` で、書いたページを開き、図を最後のステップまで再生し、用語のポップアップとステップへのリンクを押して確かめる
- 報告では、確かめたことと確かめていないこと（目で見ていない図など）を分けて書く

## 静的サイトとして配信する

`build` の出力（`outDir`）を、利用先の静的ホスティングへ配置する。ホストはディレクトリの `index.html` を配信できる必要がある。相対参照のため、ルートでもサブディレクトリでも動く。ファイル数などの出力制約は `build` が確かめる。公開・アップロードは、その宛先と公開範囲について利用者から依頼を受けた場合に行う。
