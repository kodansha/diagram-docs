// `diagram-docs validate`: check the diagram JSON with the diagram-player this package depends on, the same one
// `build` puts on the site, so the schema it checks against matches the player readers get. Users then need to
// install diagram-docs only: pnpm does not link the commands of a dependency's dependencies into node_modules/.bin.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

const require = createRequire(import.meta.url);

/** The diagram-player CLI next to the module `build` resolves (its exports do not list the CLI itself). */
export function playerCli() {
  let node;
  try { node = require.resolve('@kodansha/diagram-player/node'); } catch { /* reported below */ }
  const cli = node && join(dirname(node), 'cli.js');
  if (!cli || !existsSync(cli)) {
    throw new Error('diagram-player の validate が見つかりません。diagram-docs の依存を入れ直してください（このリポジトリでは先に corepack pnpm --filter @kodansha/diagram-player build）');
  }
  return cli;
}

/**
 * The paths to check: those given, or the config's flowsDir (shown relative to cwd, as the player reports files).
 * @param {string[]} paths
 * @param {() => Promise<import('./config.mjs').SiteConfig>} loadSite  read only when no path is given
 */
export async function validateTargets(paths, loadSite, cwd = process.cwd()) {
  if (paths.length) return paths;
  const config = await loadSite();
  if (!config.flowsDir) throw new Error('設定に flowsDir がありません。検証する図のフォルダを渡してください（diagram-docs validate <flowsDir>）');
  return [relative(cwd, resolve(config.root, config.flowsDir)) || '.'];
}

/** Run diagram-player validate; its output goes straight to this process's. @returns {number} exit code */
export function runValidate(targets, { json = false } = {}) {
  const r = spawnSync(process.execPath, [playerCli(), 'validate', ...targets, ...(json ? ['--json'] : [])], { stdio: 'inherit' });
  if (r.error) throw r.error;
  return r.status ?? 1;
}
