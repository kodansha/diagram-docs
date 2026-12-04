---
"@kodansha/diagram-player": minor
---

`<flow-player>` に `hide` 属性を足す。`hide="steps gloss legend"` のように、サイドパネルのカード（`now`・`steps`・`gloss`）と凡例（`legend`）を空白区切りで指定して隠せる。カードをすべて隠すと図が幅いっぱいに広がる。JavaScript API では `mount` の `hide` オプションと `Controller.setHide()` で同じ指定ができる
