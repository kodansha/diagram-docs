#!/bin/sh
# エージェントが作った資料（examples/agents/*）を、デモの下 dist/examples/<名前>/ に書き出し、図を検証する。
# デモ本体の build は dist を丸ごと入れ替えるので、必ずその後に実行する。
set -eu
for config in examples/agents/*/diagram-docs.config.mjs; do
  node packages/diagram-docs/bin/diagram-docs.mjs build --config "$config"
done
for flows in examples/agents/code-rough/docs/dev/flows examples/agents/code-scoped/docs/flows examples/agents/notes/docs/flows; do
  node packages/diagram-player/dist/cli.js validate "$flows"
done
