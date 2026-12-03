// The frame around every page: grouped menu on the left; a header band, the page's flow and the article in
// the middle; the headings on the right.
import { pageHref, siteRoot } from './urls.mjs';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The first word is the product name; the rest describes the site. */
function brandName(title) {
  const [name, ...rest] = title.split(' ');
  return `<span class="brand-name">${esc(name)}</span>${rest.length ? `<span class="brand-sub">${esc(rest.join(' '))}</span>` : ''}`;
}

/**
 * The menu: a list per group. A folder's top page holds the pages of its folder, folded away unless the current page
 * is that page or one of them. Folding needs the script (the page marks <html> with "js" first thing): without it,
 * every page stays in the menu and the toggles are not shown. When a group holds only one folder's top page and its
 * pages, the group's heading is that page's link and toggle. A site without folders gets the same flat lists as before.
 * A heading the config makes foldable (an object in `groups`) gets a toggle over its own pages and the groups under it;
 * it starts as the config says, and open when it holds the current page.
 */
function menu(sections, nav, current, root) {
  const byFile = new Map(nav.map(n => [n.file, n]));
  // The current page and the folder pages above it.
  const openPath = new Set();
  for (let n = byFile.get(current); n; n = n.parent ? byFile.get(n.parent) : null) openPath.add(n.file);
  let branches = 0;
  const link = (n, text = n.title) => `<a href="${root + pageHref(n.file)}"${n.file === current ? ' aria-current="page"' : ''}>${esc(text)}</a>`;
  // The toggle and the list it folds. A colon in the id: heading anchors (slugify) never have one, so
  // `## Side branch 1` cannot take it.
  const fold = (n, label, children, childrenOf, listClass = 'side-children') => {
    const open = openPath.has(n.file);
    const id = `side:branch-${++branches}`;
    return {
      toggle: `<button class="side-toggle" type="button" aria-expanded="${open}" aria-controls="${id}" aria-label="${esc(label)} の下のページ"></button>`,
      list: `<ul class="${listClass}" id="${id}"${open ? '' : ' data-folded'}>${children.map(c => item(c, childrenOf)).join('')}</ul>`,
    };
  };
  const item = (n, childrenOf) => {
    const children = childrenOf.get(n.file) ?? [];
    if (!children.length) return `<li>${link(n)}</li>`;
    const { toggle, list } = fold(n, n.title, children, childrenOf);
    return `<li class="side-branch"><div class="side-row">${link(n)}${toggle}</div>${list}</li>`;
  };
  // One group's pages, with its heading unless `bare` (the pages of a foldable heading sit right under it).
  const group = (g, bare = false) => {
    const items = nav.filter(n => n.group === g);
    if (!items.length) return '';
    const files = new Set(items.map(n => n.file));
    // Children by parent, once per group, in menu order.
    const childrenOf = new Map();
    const roots = [];
    for (const n of items) {
      if (files.has(n.parent)) childrenOf.set(n.parent, [...(childrenOf.get(n.parent) ?? []), n]);
      else roots.push(n);
    }
    // A group that is one folder's top page and its pages: the heading itself goes to that page and folds them.
    if (!bare && roots.length === 1 && roots[0].folderTop) {
      const [n] = roots;
      const children = childrenOf.get(n.file) ?? [];
      // No pages under it yet: the heading is just the link, with nothing to fold.
      if (!children.length) return `<p class="side-group side-row">${link(n, g)}</p>`;
      const { toggle, list } = fold(n, g, children, childrenOf, 'side-children side-group-children');
      return `<p class="side-group side-row">${link(n, g)}${toggle}</p>${list}`;
    }
    const list = `<ul>${roots.map(n => item(n, childrenOf)).join('')}</ul>`;
    return bare ? list : `<p class="side-group">${esc(g)}</p>${list}`;
  };
  const currentGroup = nav.find(n => n.file === current)?.group;
  return sections.map(sec => {
    if (!sec.fold) return group(sec.name);
    const inner = group(sec.name, true) + sec.groups.map(g => group(g)).join('');
    if (!inner) return '';
    const open = sec.open || sec.name === currentGroup || sec.groups.includes(currentGroup);
    const id = `side:branch-${++branches}`;
    return `<p class="side-group side-section side-row"><span class="side-section-name">${esc(sec.name)}</span>`
      + `<button class="side-toggle" type="button" aria-expanded="${open}" aria-controls="${id}" aria-label="${esc(sec.name)} の下のページ"></button></p>`
      + `<div class="side-children side-group-children side-section-children" id="${id}"${open ? '' : ' data-folded'}>${inner}</div>`;
  }).join('');
}

/** Header band: title, one-line summary, and a colophon of when it was checked and where to look in the code.
 * The page's kind is not repeated here: the menu already files the page under it. */
function hero(page, site, root) {
  const m = page.meta ?? {};
  const facts = [];
  if (m.checked) facts.push(`<div class="fact"><dt>確かめた日</dt><dd>${esc(m.checked)}</dd></div>`);
  const code = (m.code ?? []).map(p =>
    site.repoUrl
      ? `<a class="code-ref" href="${site.repoUrl}/blob/${site.branch}/${encodeURI(p)}" target="_blank" rel="noopener">${esc(p.split('/').pop())}</a>`
      : `<code class="code-ref">${esc(p.split('/').pop())}</code>`).join('');
  const terms = (m.terms ?? []).map(t => `<a class="term chip" href="${root}glossary/#term-${esc(t)}" data-term="${esc(t)}"></a>`).join('');
  if (code) facts.push(`<div class="fact"><dt>コード</dt><dd>${code}</dd></div>`);
  if (terms) facts.push(`<div class="fact"><dt>仕組み</dt><dd>${terms}</dd></div>`);
  return `<header class="hero">
  <h1>${esc(page.title)}</h1>
  ${m.summary ? `<p class="lead">${esc(m.summary)}</p>` : ''}
  ${facts.length ? `<dl class="facts">${facts.join('')}</dl>` : ''}
</header>`;
}

export function pageHtml({ site, page, nav, article, headings, sourceUrl, usesFlows, dev, flowSrc, flowFiles, logo }) {
  const root = siteRoot(page.file);
  const href = file => root + pageHref(file);
  if (logo) logo = root + logo;
  const toc = headings.length
    ? `<nav class="toc" aria-label="このページの見出し"><p>このページ</p><ul>${headings.map(h =>
      `<li class="l${h.level}"><a href="#${encodeURIComponent(h.slug)}">${esc(h.text)}</a></li>`).join('')}</ul></nav>`
    : '';
  const i = nav.findIndex(n => n.file === page.file);
  const prev = nav[i - 1], next = nav[i + 1];
  // An arrow says which way each goes; the words stay for screen readers.
  const arrow = d => `<svg class="pager-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const pager = `<nav class="pager" aria-label="前後のページ">${prev ? `<a class="prev" href="${href(prev.file)}" aria-label="前へ: ${esc(prev.title)}">${arrow('M15 18l-6-6 6-6')}<span>${esc(prev.title)}</span></a>` : '<span></span>'}${next ? `<a class="next" href="${href(next.file)}" aria-label="次へ: ${esc(next.title)}"><span>${esc(next.title)}</span>${arrow('M9 18l6-6-6-6')}</a>` : ''}</nav>`;
  const mainFlow = flowSrc
    ? `<section class="main-flow flow-frame" aria-label="この流れを再生する"><button class="flow-focus" type="button" aria-pressed="false">図だけを大きく見る</button><flow-player id="page-flow" src="${flowSrc}" theme="auto" glossary-href="${root}glossary/#term-"></flow-player></section>`
    : '';
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
${nav.some(n => n.parent) || site.menu?.some(sec => sec.fold) ? '<script>document.documentElement.classList.add("js")</script>\n' : ''}<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${page.title === site.title ? esc(site.title) : `${esc(page.title)} | ${esc(site.title)}`}</title>
${logo ? `<link rel="icon"${logo.endsWith('.svg') ? ' type="image/svg+xml"' : ''} href="${logo}">\n` : ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+JP:wght@400;500;600&display=swap">
<link rel="stylesheet" href="${root}assets/site.css">
${site.brandColors ? `<style>:root{${site.brandColors.map((c, i) => `--brand-${i + 1}:${c}`).join(';')}}</style>\n` : ''}${usesFlows || flowSrc ? `<script type="module" src="${root}assets/diagram-player.js"></script>\n` : ''}<script src="${root}assets/site.js" defer></script>
</head>
<body class="${[flowSrc && 'has-main-flow', page.meta?.summary && page.source && 'has-summary'].filter(Boolean).join(' ')}">
<header class="top">
  <a class="brand" href="${root || './'}">${logo ? `<img class="brand-mark" src="${logo}" alt="" width="28" height="28">` : ''}${brandName(site.title)}</a>
  <div class="search" role="search" hidden>
    <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
    <input class="search-input" type="search" placeholder="資料を検索" aria-label="資料を検索" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="search:results">
    <kbd class="search-key" aria-hidden="true">/</kbd>
    <div class="search-panel" hidden><p class="search-status" role="status"></p><ul id="search:results" class="search-results" role="listbox" aria-label="検索結果"></ul></div>
  </div>
  <button class="menu-btn" type="button" aria-label="メニュー" aria-expanded="false"><span></span><span></span><span></span></button>
</header>
<div class="layout">
  <nav class="side" aria-label="ページ">${menu(site.menu ?? site.groups.map(name => ({ name, fold: false, open: true, groups: [] })), nav, page.file, root)}</nav>
  <main>
    ${hero(page, site, root)}
    ${flowFiles ? `<script type="application/json" data-flow-files>${flowFiles}</script>` : ''}
    ${mainFlow}
    <div class="body-row">
      <article class="doc">
${article}
      </article>
      ${toc}
    </div>
    ${pager}
    ${sourceUrl ? `<footer class="source">このページの元: <a href="${sourceUrl}" target="_blank" rel="noopener">${esc(page.source)}</a>（GitHub）</footer>` : ''}
  </main>
</div>
${dev ? '<script>new EventSource("/__reload").onmessage = () => location.reload();</script>\n' : ''}</body>
</html>
`;
}
