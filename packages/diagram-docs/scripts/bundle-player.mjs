// prepack: copy the diagram-player docs and schemas this package depends on into player/, so a project that installs
// only diagram-docs can read them at node_modules/@kodansha/diagram-docs/player/ (pnpm does not put a dependency's
// dependencies at the top of node_modules). The dependency is pinned to one version, so they match the player that
// `build` and `validate` use. README.md comes too: the docs link to it, and to the schemas, with relative paths.
import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const player = dirname(dirname(require.resolve('@kodansha/diagram-player/schema/flow.schema.json')));
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'player');

rmSync(out, { recursive: true, force: true });
for (const name of ['README.md', 'docs', 'schema']) cpSync(join(player, name), join(out, name), { recursive: true });
console.log(`${player} の README.md・docs・schema を player/ に写しました`);
