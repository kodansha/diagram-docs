---
"@kodansha/diagram-player": minor
---

型定義（`.d.ts`）を同梱する。`strict` な TypeScript で import しても TS7016 が出なくなる。

- `@kodansha/diagram-player`（ブラウザ向け）：JS API（`mount`・`fromBundle`・`loadFlows`・`validate*`・`migrate` など）、カスタム要素のクラス、図の JSON の型（`SystemSpec`・`FlowSpec`・`DecisionSpec`・`StatesSpec`・`GlossarySpec` など）。`flow-player`・`decision-player`・`states-player` は `HTMLElementTagNameMap` に登録され、`document.createElement('flow-player')` などが各要素の型になる
- `@kodansha/diagram-player/node`（DOM を使わない Node 向け）：`migrate`・`SpecVersionError`・`validateBundle`・`validateFlow`・`validateGlossary`・`validateSystem`・`validateTermRefs`・`BUILTIN_ICON_NAMES`・`G`・`Layout` と図の JSON の型。描画（`mount` など）や読み込み（`fromBundle`・`loadFlows`）、カスタム要素は含まない（`validateDecision`・`validateStates` もブラウザ向けのエントリーだけにある）
