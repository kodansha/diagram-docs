---
"@kodansha/diagram-player": minor
---

型定義（`.d.ts`）を同梱する。`@kodansha/diagram-player` と `@kodansha/diagram-player/node` の両方で、JS API（`mount`・`fromBundle`・`loadFlows`・`validate*` など）、図の JSON の型（`SystemSpec`・`FlowSpec`・`DecisionSpec`・`StatesSpec`・`GlossarySpec` など）を使える。`flow-player`・`decision-player`・`states-player` は `HTMLElementTagNameMap` に登録され、`document.createElement('flow-player')` などが各要素の型になる。`strict` な TypeScript で TS7016 が出なくなる
