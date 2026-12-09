---
"@kodansha/diagram-docs": minor
"@kodansha/diagram-player": patch
---

`diagram-docs validate [paths...]` を足した。diagram-docs が依存する diagram-player で図の JSON を検証する（既定は設定の `flowsDir`、`--json` も使える）。diagram-player の資料とスキーマを `player/` に同梱し、依存の版を固定したので、`pnpm add -D @kodansha/diagram-docs` だけで資料のビルドから図の検証までできる。
