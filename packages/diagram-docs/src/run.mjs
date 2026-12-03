// `diagram-docs build`: build the site and check the static-site output limits. `dev` runs this too, with dev (adds the
// reload script) and its own output folder, in a fresh process each time so edits to the config take effect.
import { relative, resolve } from 'node:path';
import { build } from './build.mjs';
import { checkOutput, MAX_FILES } from './check.mjs';

/** @returns {boolean} whether the site was written */
export function runBuild({ site, outDir = site.outDir, dev = false }) {
  let files;
  try {
    files = build({ site, dev, outDir, validateOutput: files => {
      const issues = checkOutput(files);
      if (!issues.length) return;
      // In dev the pages are still written, so the problem can be seen; only a real build fails.
      if (!dev) throw new Error(issues.join('\n× '));
      for (const i of issues) console.error(`× ${i}`);
    } });
  } catch (e) {
    console.error(`× ${e.message}`);
    return false;
  }
  const abs = resolve(site.root, outDir);
  const rel = relative(process.cwd(), abs);
  const shown = !rel ? '.' : rel.startsWith('..') ? abs : rel;
  console.log(`${shown} に ${files.length} ファイルを書き出しました（出力上限 ${MAX_FILES}）`);
  return true;
}
