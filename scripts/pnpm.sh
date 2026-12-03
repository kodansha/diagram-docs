#!/bin/sh
# ルートの npm scripts から pnpm を呼ぶための入口。
# pnpm がグローバルに無く `corepack pnpm ...` で動かしているときも、入れ子の呼び出しが動くようにする。
if command -v pnpm >/dev/null 2>&1; then
  exec pnpm "$@"
fi
exec corepack pnpm "$@"
