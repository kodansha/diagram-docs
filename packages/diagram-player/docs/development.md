# diagram-player の開発

リポジトリのルートで実行する。依存関係のインストールは [ルート README](https://github.com/kodansha/diagram-docs#開発) を参照。

```bash
corepack pnpm --filter @kodansha/diagram-player test
corepack pnpm --filter @kodansha/diagram-player typecheck
python3 -m http.server
```

ブラウザで `http://localhost:8000/examples/sekitori/player.html` を開く。`test` はビルドと Node.js のテストを実行する。

## 内部構成

| ファイル | 役目 |
|---|---|
| `src/core/` | フレームワークに依存しない配置・描画・検証・移行・読み込み |
| `src/element.ts` | `<flow-player>` の Web Component |
| `src/decision.ts` / `src/states.ts` | 判定・状態の Web Components |
| `src/cli.ts` | 検証 CLI |
| `src/icons/builtin.json` | 組み込みアイコン |

ブランドアイコンは Simple Icons（CC0）を使う。AWS 公式アイコンは同梱せず、[利用側の定義](spec.md#アイコンと色) で指定する。

## 図の操作とページのスクロール

`src/core/render.ts` の独自のクリック対象は `onAction` で登録する。`data-flow-interactive` が付き、資料サイトが `event.composedPath()` から SVG や子要素を含む操作を識別できる。

資料サイトは図の操作中にセクション位置を調整しない。標準のボタン・リンク・フォーム要素は自動で識別する。独自の操作対象をフローのセクションに追加する場合は、同じ属性を付けるか、クリックの既定動作を `preventDefault()` で止める。
