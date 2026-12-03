// diagram-docs.config.mjs: what a repository's site is built from. Every path in it is relative to `root`, which is
// the folder the config file is in unless the config says otherwise. Keep it the repository root: links from the
// pages to code are made from paths relative to it.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CONFIG_NAMES = ['diagram-docs.config.mjs', 'diagram-docs.config.js'];

/** Menu groups when the config names none. A page's group comes from `kind` in its front matter. */
export const DEFAULT_GROUPS = ['はじめに', '流れ', '仕組み', '参照', '資料'];

/**
 * @typedef {object} SiteConfig
 * @property {string} title            Site title. "Name rest of title": the first word is drawn as the brand.
 * @property {string} sourceDir        Markdown pages. README.md becomes index.html and its links set the menu order.
 * @property {string[]} exclude        Paths under sourceDir that are not pages (`drafts/`, `adr/**`). Every folder below
 *                                     sourceDir is read otherwise. Default: none.
 * @property {boolean} htmlRedirects   Also write `x.html`, moving to `x/`, for links shared before directory URLs. Each
 *                                     one counts toward the file limit. Default: false.
 * @property {string} outDir           Where the built site goes.
 * @property {string} [flowsDir]       diagram-player files (system.json, glossary.json, flows, icons). Optional.
 * @property {string[]} [flowOrder]    Tab order on flows/ (flow ids). Flows not listed follow in file-name order.
 * @property {string} [repoUrl]        Links to files outside the site (code, other docs) go here, e.g. https://github.com/org/repo.
 * @property {string} [branch]         Branch those links point at. Default: main.
 * @property {string} [logo]           Image for the header and the browser tab (svg, png, …). Default: none.
 * @property {string[]} [brandColors]  1–3 CSS colors for the site's name (a gradient when more than one) and the menu button.
 *                                     Default: the link color.
 * @property {Array<string|MenuSection>} [groups]  Menu groups in order. The first holds the top page; the last takes pages
 *                                     without a known kind. An object makes a heading the reader can fold (see MenuSection).
 * @property {{ title?: string, summary?: string, group?: string }} [flowsPage]  The page that plays every flow on the main map.
 * @property {number} [devPort]        Port for `diagram-docs dev`. Default: 4400.
 * @property {string} root             Folder the other paths are relative to: the repository root, so links to code
 *                                     line up with the repository. Default: the config file's folder. Relative to it.
 */

/**
 * A heading the reader can fold. Without `groups`, it holds its own pages (`kind: name`). With `groups`, it holds its own
 * pages first, then those groups under it, each with its heading. `open` (default true) is how it starts; a heading
 * holding the current page always starts open.
 * @typedef {{ name: string, open?: boolean, groups?: string[] }} MenuSection
 */

/**
 * The menu's headings from `groups`, and the groups pages are filed under (`kind`), in menu order.
 * @returns {{ menu: { name: string, fold: boolean, open: boolean, groups: string[] }[], groups: string[] }}
 */
function menuGroups(entries, file) {
  const menu = entries.map(e => {
    if (typeof e === 'string' && e) return { name: e, fold: false, open: true, groups: [] };
    const bad = !e || typeof e !== 'object' || typeof e.name !== 'string' || !e.name
      || (e.groups != null && !(Array.isArray(e.groups) && e.groups.every(g => typeof g === 'string' && g)))
      || (e.open != null && typeof e.open !== 'boolean');
    if (bad) throw new Error(`${file}: groups には見出しの名前か、{ name: '見出し', open: true, groups: ['下の見出し'] } を並べてください`);
    return { name: e.name, fold: true, open: e.open ?? true, groups: [...(e.groups ?? [])] };
  });
  const groups = menu.flatMap(m => [m.name, ...m.groups]);
  const twice = groups.find((g, i) => groups.indexOf(g) !== i);
  if (twice) throw new Error(`${file}: groups に「${twice}」が 2 回あります`);
  return { menu, groups };
}

/** Find the config: the given file, or the first config file in `cwd` or a folder above it. */
export function findConfig(cwd = process.cwd(), file) {
  if (file) {
    const p = resolve(cwd, file);
    if (!existsSync(p)) throw new Error(`${file} がありません`);
    return p;
  }
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    for (const name of CONFIG_NAMES) if (existsSync(join(dir, name))) return join(dir, name);
    if (dirname(dir) === dir) throw new Error(`${CONFIG_NAMES[0]} が見つかりません（${cwd} とその上のフォルダ）`);
  }
}

/** @returns {Promise<SiteConfig>} */
export async function loadConfig(file) {
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  return normalizeConfig(mod.default ?? mod, dirname(file), file);
}

/** Defaults and checks, so the rest of the generator can rely on every field. */
export function normalizeConfig(raw, root, file = 'config') {
  const missing = ['title', 'sourceDir', 'outDir'].filter(k => typeof raw?.[k] !== 'string' || !raw[k]);
  if (missing.length) throw new Error(`${file}: ${missing.join(', ')} を書いてください`);
  const { menu, groups } = menuGroups(raw.groups?.length ? raw.groups : DEFAULT_GROUPS, file);
  const flowsGroup = raw.flowsPage?.group ?? (groups.includes('流れ') ? '流れ' : groups[0]);
  if (!groups.includes(flowsGroup)) throw new Error(`${file}: flowsPage.group "${flowsGroup}" が groups にありません`);
  const brandColors = raw.brandColors == null ? null : [].concat(raw.brandColors);
  if (brandColors && (!brandColors.length || brandColors.length > 3 || !brandColors.every(c => typeof c === 'string' && /^[#\w(),.%\s-]+$/.test(c)))) {
    throw new Error(`${file}: brandColors は CSS の色を 1〜3 個並べてください（例: ['#0EA5E9', '#0D9488']）`);
  }
  const exclude = raw.exclude == null ? [] : [].concat(raw.exclude);
  if (!exclude.every(p => typeof p === 'string' && p.trim())) {
    throw new Error(`${file}: exclude は sourceDir からのパスのパターンを並べてください（例: ['drafts/', 'adr/**']）`);
  }
  return {
    ...raw,
    // Always three, so the gradient has its stops: one color is a solid fill, two end on the second.
    brandColors: brandColors && [0, 1, 2].map(i => brandColors[Math.min(i, brandColors.length - 1)].trim()),
    root: resolve(root, raw.root ?? '.'),
    groups,
    menu,
    flowOrder: raw.flowOrder ?? [],
    repoUrl: raw.repoUrl?.replace(/\/$/, '') ?? null,
    branch: raw.branch ?? 'main',
    flowsPage: {
      title: raw.flowsPage?.title ?? 'すべての流れを再生',
      summary: raw.flowsPage?.summary ?? '主な流れを、構成図かシーケンス図の上で 1 ステップずつ再生する。線や吹き出しを押すと通信の中身が、ノードを押すと使っている仕組みの解説が開く。',
      group: flowsGroup,
    },
    devPort: raw.devPort ?? 4400,
    exclude,
    htmlRedirects: raw.htmlRedirects === true,
  };
}
