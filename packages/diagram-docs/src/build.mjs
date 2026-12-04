// Build the site: <sourceDir>/**/*.md → **/index.html, plus flows, glossary, diagrams and assets.
// Everything is written with relative references so the output works at the root or below any hosting prefix.
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glossaryPage } from './glossary-page.mjs';
import { linkHrefs, renderPage } from './markdown.mjs';
import { searchIndex } from './search-index.mjs';
import { pageHtml } from './template.mjs';
import { pageHref, pageFile, siteRoot, redirectHtml } from './urls.mjs';

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/** A file of a package this one depends on, with a hint when it is not there (diagram-player not built yet). */
function packageFile(spec, hint) {
  let file;
  try { file = require.resolve(spec); } catch { /* reported below */ }
  if (!file || !existsSync(file)) throw new Error(`${spec} が見つかりません。${hint}`);
  return file;
}

/** Supported static-site file types. Anything else in the flows folder is left out. */
export const ALLOWED_EXT = new Set(['html', 'css', 'js', 'json', 'webmanifest', 'woff', 'woff2', 'jpeg', 'jpg', 'png', 'gif', 'webp', 'svg', 'ico', 'mp4', 'webm', 'mp3', 'wav']);

const toPosix = p => p.split(/[\\/]/).join('/');

/** Every file under `dir` (relative paths), depth first. */
function walk(dir, base = dir) {
  return readdirSync(dir).flatMap(name => {
    if (name.startsWith('.')) return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p, base) : [toPosix(relative(base, p))];
  });
}

const INDEX_NAMES = ['README.md', 'index.md'];

/**
 * `exclude` patterns, relative to sourceDir: `*` and `?` stay within a folder name, `**` crosses folders, and a
 * trailing "/" means a folder only (`drafts/`, `*\/` for every folder). A pattern names a path from sourceDir, so
 * `notes.md` is only the one at the top; `**\/notes.md` is one in any folder.
 */
export function excludeMatcher(patterns) {
  const toRegExp = glob => new RegExp(`^${glob.replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g, t =>
    ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[t] ?? `\\${t}`)}$`);
  const rules = patterns.map(p => {
    const dirOnly = p.endsWith('/');
    return { dirOnly, re: toRegExp(posix.normalize(p.replace(/^\.?\//, '')).replace(/\/$/, '')) };
  });
  return (path, isDir) => rules.some(r => (isDir || !r.dirOnly) && r.re.test(path));
}

/**
 * The Markdown pages under `dir` (paths relative to it), in every folder below it. Skipped: folders whose name
 * starts with "." and node_modules, `skip` (the flows and output folders, when they sit inside), and what `excluded`
 * matches. Files whose name starts with "." are still pages, as they were before folders were read.
 */
function markdownFiles(dir, { skip, excluded }, base = dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    const rel = toPosix(relative(base, p));
    const entry = lstatSync(p);
    // A link to a folder is not followed: it could reach Markdown outside sourceDir, the flows folder, or loop.
    // A link to a .md file is read, as before; a link to nothing is left alone rather than stopping the build.
    if (entry.isSymbolicLink()) {
      if (!name.endsWith('.md') || excluded(rel, false)) return [];
      try { return statSync(p).isFile() ? [rel] : []; } catch { return []; }
    }
    if (entry.isDirectory()) {
      if (name.startsWith('.') || name === 'node_modules' || skip.includes(resolve(p)) || excluded(rel, true)) return [];
      return markdownFiles(p, { skip, excluded }, base);
    }
    return name.endsWith('.md') && !excluded(rel, false) ? [rel] : [];
  });
}

/** Each folder's top page (README.md as GitHub shows a folder, else index.md), by folder ('' for the top). */
function folderIndexes(files, sourceDir) {
  const byDir = new Map();
  for (const f of files) {
    const name = posix.basename(f);
    if (!INDEX_NAMES.includes(name)) continue;
    const dir = posix.dirname(f) === '.' ? '' : posix.dirname(f);
    if (byDir.has(dir)) {
      throw new Error(`${posix.join(sourceDir, dir)}: README.md と index.md がどちらも index.html になります。どちらかの名前を変えてください`);
    }
    byDir.set(dir, f);
  }
  return byDir;
}

/**
 * Page order: the top page (README.md, or index.md), then the pages in the order it links to them. A link to a
 * folder's top page (or to the folder itself, as on GitHub) brings that folder's pages along, in the order that page
 * links to them. Then any page no top page mentions, by path. Without a top page, by path.
 * `indexOf(folder)` is that folder's top page, if it has one.
 */
function pageOrder(landing, files, isIndex, readSource, indexOf) {
  if (!landing) return [...files].sort();
  const order = [];
  const visit = f => {
    if (order.includes(f)) return;
    order.push(f);
    if (!isIndex(f)) return;
    for (const href of linkHrefs(readSource(f))) {
      const raw = href.split('#')[0];
      // Links elsewhere (https:, mailto:, //host) are not pages; a broken %-escape is not one either.
      if (!raw || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(raw)) continue;
      let path;
      try { path = decodeURI(raw); } catch { continue; }
      const target = posix.normalize(posix.join(posix.dirname(f), path)).replace(/\/$/, '');
      if (target.endsWith('.md') && files.includes(target)) visit(target);
      else if (indexOf(target === '.' ? '' : target)) visit(indexOf(target === '.' ? '' : target));
    }
  };
  visit(landing);
  return [...order, ...files.filter(f => !order.includes(f)).sort()];
}

/**
 * @param {{ site: import('./config.mjs').SiteConfig, dev?: boolean, outDir?: string, validateOutput?: (files: string[]) => void }} opts
 *   outDir is relative to site.root, or absolute.
 * @returns {string[]} the files written, relative to outDir
 */
export function build({ site, dev = false, outDir = site.outDir, validateOutput }) {
  const out = resolve(site.root, outDir);
  mkdirSync(dirname(out), { recursive: true });
  // Stage beside the output so rename stays on the same filesystem. A failed render, copy or
  // output check leaves the last successful site available to the development server.
  const work = mkdtempSync(join(dirname(out), '.docs-build-'));
  const staged = join(work, 'site');
  const previous = join(work, 'previous');
  try {
    const written = writeSite({ site, dev, out: staged, finalOut: out });
    validateOutput?.(written);
    if (existsSync(out)) renameSync(out, previous);
    try {
      renameSync(staged, out);
    } catch (e) {
      if (existsSync(previous)) renameSync(previous, out);
      throw e;
    }
    return written;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function writeSite({ site, dev, out, finalOut }) {
  mkdirSync(join(out, 'assets'), { recursive: true });
  const written = [];
  const write = (rel, content) => {
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    writeFileSync(join(out, rel), content);
    written.push(rel);
  };
  const copy = (from, rel) => {
    if (!existsSync(from)) throw new Error(`${from} がありません`);
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    cpSync(from, join(out, rel));
    written.push(rel);
  };

  const root = site.root;
  const read = p => readFileSync(join(root, p), 'utf8');
  const flowsDir = site.flowsDir ? posix.normalize(site.flowsDir).replace(/\/$/, '') : null;
  if (flowsDir && !existsSync(join(root, flowsDir))) throw new Error(`flowsDir の ${flowsDir} がありません`);

  // Flows: every JSON with steps is a flow; its id is what a ```flow block names.
  const flowFiles = flowsDir ? walk(join(root, flowsDir)) : [];
  const flowIds = new Map();
  const decisionIds = new Map(); // ```decision blocks: JSON with kind "decision"
  const statesIds = new Map(); // ```states blocks: JSON with kind "states"
  const flowDocs = [];
  for (const f of flowFiles.filter(f => f.endsWith('.json') && !f.includes('/'))) {
    const doc = JSON.parse(read(posix.join(flowsDir, f)));
    if (Array.isArray(doc.steps) && typeof doc.id === 'string') { flowIds.set(doc.id, f); flowDocs.push(doc); }
    else if (doc.kind === 'decision' && typeof doc.id === 'string') decisionIds.set(doc.id, f);
    else if (doc.kind === 'states' && typeof doc.id === 'string') statesIds.set(doc.id, f);
  }

  const flowSteps = new Map(flowDocs.map(d => [d.id, d.steps.length])); // links to a step are checked against these

  // Glossary ids, so a page can't point at a term that doesn't exist.
  const glossaryPath = flowsDir && posix.join(flowsDir, 'glossary.json');
  const hasGlossary = !!glossaryPath && existsSync(join(root, glossaryPath));
  const termIds = hasGlossary ? new Set(JSON.parse(read(glossaryPath)).terms.map(t => t.id)) : new Set();

  // Pages. The first group holds the top page; a page whose kind is not a group goes to the last.
  const { groups } = site;
  if (!existsSync(join(root, site.sourceDir))) throw new Error(`sourceDir の ${site.sourceDir} がありません`);
  // Folders below sourceDir are pages too, except the flows and output folders when they sit inside it and `exclude`.
  // Both the configured outDir and where this build writes (dev and --out write elsewhere).
  const skip = [flowsDir && resolve(root, flowsDir), resolve(root, site.outDir), finalOut].filter(Boolean);
  const mdFiles = markdownFiles(join(root, site.sourceDir), { skip, excluded: excludeMatcher(site.exclude) }).sort();
  // A folder's top page becomes its index.html: README.md (as GitHub shows a folder), else index.md.
  const indexes = folderIndexes(mdFiles, site.sourceDir);
  const indexFiles = new Set(indexes.values());
  const landing = indexes.get('') ?? null;
  const fileOf = f => (indexFiles.has(f) ? posix.join(posix.dirname(f), 'index.html') : f.replace(/\.md$/, '.html'));
  // `team.md` and `team/README.md` would both be team/index.html; `glossary/README.md` would be the generated glossary.
  const byOutput = new Map();
  const generated = [
    flowDocs.some(d => posix.normalize(d.system ?? '') === 'system.json') && ['flows/index.html', '「すべての流れを再生」のページ'],
    hasGlossary && ['glossary/index.html', '用語集のページ'],
  ].filter(Boolean);
  for (const f of mdFiles) {
    const clash = generated.find(([out]) => out === pageFile(fileOf(f)));
    if (clash) throw new Error(`${posix.join(site.sourceDir, f)} は ${clash[0]} になり、自動で作る${clash[1]}と重なります。名前を変えてください`);
  }
  for (const f of mdFiles) {
    const out = pageFile(fileOf(f));
    if (byOutput.has(out)) throw new Error(`${posix.join(site.sourceDir, byOutput.get(out))} と ${posix.join(site.sourceDir, f)} がどちらも ${out} になります。どちらかの名前を変えてください`);
    byOutput.set(out, f);
  }
  // A file can't also be a folder: with htmlRedirects, `a.md` writes the redirect a.html, so `a.html/b.md` has nowhere to go.
  const outputs = new Map(); // written file → where it comes from
  for (const f of mdFiles) {
    const from = posix.join(site.sourceDir, f);
    outputs.set(pageFile(fileOf(f)), from);
    if (site.htmlRedirects && pageFile(fileOf(f)) !== fileOf(f)) outputs.set(fileOf(f), from);
  }
  for (const [out, label] of generated) {
    outputs.set(out, `自動で作る${label}`);
    if (site.htmlRedirects) outputs.set(out.replace(/\/index\.html$/, '.html'), `自動で作る${label}`);
  }
  // Copied as they are: the flows folder (flows/glossary.json, …) and the site's own assets.
  const assetPaths = new Map();
  for (const f of flowFiles) {
    const ext = f.split('.').pop().toLowerCase();
    if (!ALLOWED_EXT.has(ext) || ext === 'html') continue;
    const source = posix.join(flowsDir, f);
    const output = `flows/${f}`;
    outputs.set(output, source);
    assetPaths.set(encodeURI(source), encodeURI(output));
  }
  for (const out of ['assets/site.css', 'assets/site.js', 'assets/search.json', flowFiles.length && 'assets/diagram-player.js', logoFile(site)]) {
    if (out) outputs.set(out, 'diagram-docs が書き出すファイル');
  }
  for (const [out, from] of outputs) {
    const parts = out.split('/');
    for (let i = 1; i < parts.length; i++) {
      const folder = parts.slice(0, i).join('/');
      if (outputs.has(folder)) throw new Error(`${from} の ${out} と、${outputs.get(folder)} の ${folder} が重なります（ファイルとフォルダに同じ名前は使えない）。どちらかの名前を変えてください`);
    }
  }
  const order = pageOrder(landing, mdFiles, f => indexFiles.has(f), f => read(posix.join(site.sourceDir, f)), dir => indexes.get(dir));
  const pages = new Map(order.map(f => [posix.join(site.sourceDir, f), pageHref(fileOf(f))]));
  // A link to a folder (`../`, `knowledge/`) goes to its top page, as GitHub shows the folder's README.
  for (const [dir, f] of indexes) {
    const folder = posix.join(site.sourceDir, dir);
    for (const key of [folder, `${folder}/`]) if (!pages.has(key)) pages.set(key, pageHref(fileOf(f)));
  }
  const ctx = { pages, flowsDir, repoUrl: site.repoUrl, branch: site.branch, flowIds, decisionIds, statesIds, flowSteps, assetPaths };
  const rendered = order.map(f => {
    const source = posix.join(site.sourceDir, f);
    const r = renderPage(read(source), { ...ctx, from: source, root: siteRoot(fileOf(f)) });
    const unknownTerms = [...(r.meta.terms ?? []), ...r.terms].filter(t => !termIds.has(t));
    if (unknownTerms.length) throw new Error(`${source}: 用語集に無い用語です: ${unknownTerms.join(', ')}`);
    if (r.meta.flow && !flowIds.has(r.meta.flow)) throw new Error(`${source}: flow "${r.meta.flow}" はありません（ある id: ${[...flowIds.keys()].join(', ')}）`);
    return { file: fileOf(f), source, title: r.title || f, ...r };
  });
  // A page's group is its own kind, else the kind of the nearest folder above it whose top page names one (not the
  // site's top page), else the last group. So a folder of meeting notes can be filed once, in its README.
  const kindOf = new Map(rendered.map((p, i) => [order[i], p.meta.kind]));
  const inheritedKind = f => {
    for (let dir = posix.dirname(f); dir !== '.'; dir = posix.dirname(dir)) {
      const index = indexes.get(dir);
      if (index && index !== f && kindOf.get(index)) return kindOf.get(index);
    }
    return undefined;
  };
  rendered.forEach((p, i) => {
    const f = order[i];
    const kind = p.meta.kind ?? inheritedKind(f);
    p.group = f === landing ? groups[0] : groups.includes(kind) ? kind : groups.at(-1);
  });
  // No README: the top page lists the pages, so the site still opens on something.
  if (!landing) rendered.unshift(indexPage(site, rendered));
  // The flows page and the glossary are about the system map (system.json). Flows on other maps (the code,
  // the deploy pipeline, the table) are played only where a page embeds them: one player takes one map.
  const mainFlows = flowDocs.filter(d => posix.normalize(d.system ?? '') === 'system.json');
  const mainIds = new Set(mainFlows.map(d => d.id));
  const listed = site.flowOrder.filter(id => mainIds.has(id));
  const orderedFlows = [...listed, ...[...mainIds].filter(id => !listed.includes(id))].map(id => flowIds.get(id));
  const extra = [];
  // The flows page, when there are flows on the main map.
  if (orderedFlows.length) extra.push({
    file: 'flows.html', source: null, title: site.flowsPage.title, headings: [], group: site.flowsPage.group,
    meta: { kind: site.flowsPage.group, summary: site.flowsPage.summary },
    html: `<div class="flow-embed flow-frame wide"><button class="flow-focus" type="button" aria-pressed="false">図だけを大きく見る</button><flow-player src="${orderedFlows.map(f => `../flows/${f}`).join(' ')}" theme="auto" hash-nav glossary-href="../glossary/#term-"></flow-player></div>`,
  });
  // The glossary gets its own page when there is one.
  const systemPath = flowsDir && posix.join(flowsDir, 'system.json');
  if (hasGlossary) {
    extra.push(glossaryPage({
      system: existsSync(join(root, systemPath)) ? JSON.parse(read(systemPath)) : { nodes: [] }, flows: mainFlows,
      glossaryFile: join(root, glossaryPath),
      builtinIconsFile: packageFile('@kodansha/diagram-player/icons/builtin.json', 'diagram-player の依存を入れ直してください'),
      group: groups.includes('参照') ? '参照' : groups.at(-1),
    }));
  }

  // Menu: grouped in the order of `groups`, keeping README's order inside each group.
  const all = groups.flatMap(g => [rendered[0], ...extra, ...rendered.slice(1)].filter(p => p.group === g));
  // A page sits under the top page of the nearest folder above it (not the site's top page), when both are under the
  // same menu group: the menu nests it there and folds it away.
  const mdOf = new Map(order.map(f => [fileOf(f), f]));
  const groupOf = new Map(all.map(p => [p.file, p.group]));
  const parentOf = file => {
    const f = mdOf.get(file);
    if (!f) return null;
    for (let dir = posix.dirname(f); dir !== '.'; dir = posix.dirname(dir)) {
      const index = indexes.get(dir);
      if (index && index !== f) return groupOf.get(fileOf(index)) === groupOf.get(file) ? fileOf(index) : null;
    }
    return null;
  };
  // A folder's top page (not the site's): the menu can make it the group's heading, with or without pages under it yet.
  const isFolderTop = file => indexFiles.has(mdOf.get(file)) && mdOf.get(file) !== landing;
  const nav = all.map(p => ({ file: p.file, title: p.meta?.nav ?? p.title, group: p.group, parent: parentOf(p.file), folderTop: isFolderTop(p.file) }));

  // What each page's players and term chips read, carried in the page itself. This avoids serial requests
  // for the flow, system and glossary on hosts with per-file authentication or limited caching.
  const flowsFile = rel => {
    const p = posix.join(flowsDir, rel);
    return existsSync(join(root, p)) ? JSON.parse(read(p)) : null;
  };
  const withInlineIcons = (system, rel) => {
    const icons = Object.fromEntries(Object.entries(system.icons ?? {}).map(([id, def]) => {
      if (typeof def?.src !== 'string' || /^[a-z]+:/i.test(def.src)) return [id, def];
      const file = posix.join(flowsDir, posix.dirname(rel), def.src);
      const type = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' }[file.split('.').pop().toLowerCase()];
      if (!type || !existsSync(join(root, file))) return [id, def];
      const bytes = readFileSync(join(root, file));
      // SVG stays text (a quarter smaller than base64): only the characters a URL can't hold are escaped.
      const src = type === 'image/svg+xml'
        ? `data:${type},${bytes.toString('utf8').replace(/\s+/g, ' ').trim().replace(/[%#<>"\n]/g, encodeURIComponent)}`
        : `data:${type};base64,${bytes.toString('base64')}`;
      return [id, { ...def, src }];
    }));
    return system.icons ? { ...system, icons } : system;
  };
  const carriedFiles = (html, flowSrc, hasTerms, root) => {
    const files = {};
    const add = rel => {
      const key = `${root}flows/${rel}`;
      if (key in files) return null;
      const doc = flowsFile(rel);
      if (!doc) return null;
      files[key] = doc;
      return doc;
    };
    const addWithRefs = rel => {
      const doc = add(rel);
      if (!doc) return;
      if (typeof doc.glossary === 'string') add(posix.join(posix.dirname(rel), doc.glossary));
      if (typeof doc.system === 'string') {
        const sysRel = posix.join(posix.dirname(rel), doc.system);
        const sys = add(sysRel);
        if (sys) {
          files[`${root}flows/${sysRel}`] = withInlineIcons(sys, sysRel);
          if (typeof sys.glossary === 'string') add(posix.join(posix.dirname(sysRel), sys.glossary));
        }
      }
    };
    const srcs = [...html.matchAll(/<(?:flow|decision|states)-player\b[^>]*\ssrc="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    const prefix = `${root}flows/`;
    if (flowsDir) for (const src of [...(flowSrc ? [flowSrc] : []), ...srcs]) if (src.startsWith(prefix)) addWithRefs(src.slice(prefix.length));
    if (hasTerms && hasGlossary) add('glossary.json');
    return Object.keys(files).length ? JSON.stringify(files).replace(/</g, '\\u003c') : null;
  };

  for (const p of all) {
    const root = siteRoot(p.file);
    const flowSrc = p.meta?.flow ? `${root}flows/${flowIds.get(p.meta.flow)}` : null;
    write(pageFile(p.file), pageHtml({
      site, page: p, nav, article: p.html, headings: p.headings,
      sourceUrl: p.source && site.repoUrl ? `${site.repoUrl}/blob/${site.branch}/${encodeURI(p.source)}` : null,
      usesFlows: p.html.includes('<flow-player') || p.html.includes('<decision-player') || p.html.includes('<states-player'), dev,
      flowSrc, logo: logoFile(site),
      flowFiles: carriedFiles(p.html, flowSrc, p.html.includes('data-term=') || (p.meta?.terms ?? []).length > 0, root),
    }));
    // With htmlRedirects, the `x.html` URLs from before directory URLs (0.2) move on to `x/`. A folder's index.html
    // is the page itself and never had another URL.
    if (site.htmlRedirects && pageFile(p.file) !== p.file) write(p.file, redirectHtml(p.file));
  }

  // Flow definitions and their icons, as they are in the repository (system.json points at ./icons/...).
  for (const f of flowFiles) {
    const ext = f.split('.').pop().toLowerCase();
    if (!ALLOWED_EXT.has(ext) || ext === 'html') continue;
    copy(join(root, flowsDir, f), `flows/${f}`);
  }

  // Assets
  copy(join(PKG, 'assets', 'site.css'), 'assets/site.css');
  copy(join(PKG, 'assets', 'site.js'), 'assets/site.js');
  // The search box's index: every page's text, read the first time the box is used.
  write('assets/search.json', searchIndex(all));
  if (site.logo) copy(join(root, site.logo), logoFile(site));
  const usesPlayers = flowFiles.length > 0;
  if (usesPlayers) {
    const player = packageFile('@kodansha/diagram-player', '先に diagram-player をビルドしてください（corepack pnpm --filter @kodansha/diagram-player build）');
    copy(player, 'assets/diagram-player.js');
  }
  return written;
}

/** Where the logo goes in the site: assets/logo.<its extension>. */
export const logoFile = site => (site.logo ? `assets/logo${extname(site.logo).toLowerCase() || '.svg'}` : null);

/** The top page when the source folder has no README: the site's title and every page, by menu group. */
function indexPage(site, pages) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const list = site.groups.map(g => {
    const items = pages.filter(p => p.group === g);
    return items.length ? `<h2 id="${esc(g)}">${esc(g)}</h2>\n<ul>${items.map(p => `<li><a href="${pageHref(p.file)}">${esc(p.meta?.nav ?? p.title)}</a></li>`).join('')}</ul>\n` : '';
  }).join('');
  return {
    file: 'index.html', source: null, title: site.title, group: site.groups[0], meta: {},
    headings: site.groups.filter(g => pages.some(p => p.group === g)).map(g => ({ level: 2, text: g, slug: g })),
    html: `<h1 class="page-title">${esc(site.title)}</h1>\n${list}`, terms: [],
  };
}
