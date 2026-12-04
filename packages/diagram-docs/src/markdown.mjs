// Markdown → HTML for one page of the site. The source stays GitHub Markdown, so the same file reads on
// GitHub and in the site; the site adds a few things on top:
// - front matter (kind, summary, checked, flow, terms, code) for the page header
// - ":::kind title" … ":::" blocks for callouts (rule / why / caution / measured / note)
// - links to the glossary become term chips, links to code become code chips
// - ```flow blocks become a flow player, ```decision blocks a decision ladder, ```states blocks a state machine; ```mermaid blocks stay code (the site does not draw them)
import { posix } from 'node:path';
import MarkdownIt from 'markdown-it';

/**
 * GitHub's heading anchors: lower-case, drop punctuation (keep letters, numbers, marks, "-", "_" and
 * spaces), spaces become "-". Japanese text stays as is, so links like `publishing.md#予約` keep working.
 */
export function slugify(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').replace(/\s/g, '-');
}

/**
 * A small front matter: `key: value`, `key: [a, b]`, or a key followed by `- item` lines. Enough for page
 * metadata without a YAML dependency. GitHub shows it as a table at the top of the file.
 */
export function parseFrontMatter(source) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!m) return { meta: {}, body: source };
  const meta = {};
  let list = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && list) { list.push(item[1].trim()); continue; }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, raw] = kv;
    const v = raw.trim();
    if (v === '') { list = meta[key] = []; continue; }
    list = null;
    meta[key] = /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean) : v;
  }
  return { meta, body: source.slice(m[0].length) };
}

/**
 * Where a link written in a source file points: a page of the site, the flows page, a glossary term, a step of a
 * flow (flows/<file>.json#step-<n>, played by the player on the page), or GitHub.
 */
export function classifyHref(href, { from, pages, flowsDir, repoUrl, branch = 'main', flowIds, root = '' }) {
  if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('//')) return { href, kind: 'plain' };
  const [path, hash = ''] = href.split('#');
  const anchor = hash ? `#${hash}` : '';
  const target = posix.normalize(posix.join(posix.dirname(from), decodeURI(path)));
  const page = pages.get(target);
  if (page) return { href: root + page + anchor, kind: 'page' };
  if (flowsDir && target.replace(/\/$/, '') === flowsDir) return { href: root + 'flows/' + anchor, kind: 'page' };
  if (flowsDir && target === `${flowsDir}/glossary.json` && hash) return { href: `${root}glossary/#term-${hash}`, kind: 'term', term: decodeURIComponent(hash) };
  const stepOf = /^step-(\d+)$/.exec(hash);
  if (stepOf && flowsDir && flowIds && target.startsWith(`${flowsDir}/`)) {
    const file = target.slice(flowsDir.length + 1);
    const id = [...flowIds].find(([, f]) => f === file)?.[0];
    // Without a player of that flow on the page, the link still goes somewhere sensible: the flows page.
    if (id) return { href: `${root}flows/#${id}`, kind: 'step', flow: id, file, step: Number(stepOf[1]) };
  }
  // Without a repository to point at, the link is left as written.
  if (!repoUrl) return { href, kind: 'code' };
  const dir = path.endsWith('/');
  return { href: `${repoUrl}/${dir ? 'tree' : 'blob'}/${branch}/${encodeURI(target.replace(/\/$/, ''))}${anchor}`, kind: 'code' };
}

export const rewriteHref = (href, ctx) => classifyHref(href, ctx).href;

/**
 * Where a page's links go, as the page renders them: inline, reference-style (`[a][k]` with `[k]: x`) and `<x>`
 * destinations alike, without the front matter.
 */
export function linkHrefs(source) {
  const md = new MarkdownIt({ html: true });
  const hrefs = [];
  const walk = tokens => {
    for (const t of tokens) {
      if (t.type === 'link_open') hrefs.push(t.attrGet('href'));
      if (t.children) walk(t.children);
    }
  };
  walk(md.parse(parseFrontMatter(source).body, {}));
  return hrefs;
}

/**
 * HTML in the Markdown is shown as text, as before, except a few tags GitHub also renders and the docs use:
 * <details>/<summary> for answers to fold away, <br>, <kbd>, <sup>, <sub>. Comments are dropped, as on GitHub.
 * A bare <placeholder> in prose (`<domainId>`) stays visible text.
 */
const ALLOWED_TAG = /^<\/?(details|summary|br|kbd|sup|sub)\s*\/?>$|^<details\s+open\s*>$/i;
function allowFewTags(md) {
  const allowed = html => {
    const rest = html.replace(/<!--[\s\S]*?-->/g, '');
    const tags = rest.match(/<[^>]*>/g) ?? [];
    // A tag left unfinished (`<img src=x onerror=…` at the end of a block) would be closed by the page's own
    // markup after it, so any `<` outside a complete allowed tag makes the whole block text.
    return tags.every(t => ALLOWED_TAG.test(t)) && !rest.replace(/<[^>]*>/g, '').includes('<');
  };
  const show = html => {
    const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
    return allowed(noComments) ? noComments : md.utils.escapeHtml(html);
  };
  md.renderer.rules.html_inline = (tokens, idx) => show(tokens[idx].content);
  md.renderer.rules.html_block = (tokens, idx) => {
    const html = tokens[idx].content;
    if (allowed(html)) return html.replace(/<!--[\s\S]*?-->/g, '');
    // Shown as text, the way html: false would have: as a paragraph.
    return `<p>${md.utils.escapeHtml(html.replace(/\n$/, ''))}</p>\n`;
  };
}

export const CALLOUTS = { rule: '決まり', why: 'なぜ', caution: '注意', measured: '実測', note: 'メモ' };

/** ":::kind rest" … ":::" as a block. Content is ordinary Markdown. */
function containers(md) {
  md.block.ruler.before('fence', 'callout', (state, startLine, endLine, silent) => {
    const start = state.bMarks[startLine] + state.tShift[startLine];
    const line = state.src.slice(start, state.eMarks[startLine]);
    const open = /^:::([a-z]+)(?:\s+(.*))?$/.exec(line);
    if (!open || !(open[1] in CALLOUTS)) return false;
    if (silent) return true;
    let next = startLine + 1, depth = 1;
    for (; next < endLine; next++) {
      const t = state.src.slice(state.bMarks[next] + state.tShift[next], state.eMarks[next]);
      if (/^:::[a-z]+/.test(t)) depth++;
      else if (t === ':::' && --depth === 0) break;
    }
    const tokenOpen = state.push('callout_open', 'div', 1);
    tokenOpen.info = open[1];
    tokenOpen.meta = { rest: (open[2] ?? '').trim() };
    tokenOpen.map = [startLine, next];
    const oldParent = state.parentType, oldLimit = state.lineMax;
    state.parentType = 'callout';
    state.lineMax = next;
    state.md.block.tokenize(state, startLine + 1, next);
    state.parentType = oldParent;
    state.lineMax = oldLimit;
    state.push('callout_close', 'div', -1).info = open[1];
    state.line = Math.min(next + 1, endLine);
    return true;
  }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });

  md.renderer.rules.callout_open = (tokens, idx) => {
    const { info } = tokens[idx];
    const { rest } = tokens[idx].meta;
    const title = rest ? md.renderInline(rest) : '';
    return `<aside class="callout callout-${info}"><p class="callout-kind">${CALLOUTS[info]}</p>${title ? `<p class="callout-title">${title}</p>` : ''}\n`;
  };
  md.renderer.rules.callout_close = () => '</aside>\n';
}

/**
 * Render one page. Returns the article HTML, its title (first h1), h2/h3 headings for the table of
 * contents, the front matter and the term ids it links to.
 */
export function renderPage(source, { from, pages, flowsDir, repoUrl, branch, flowIds, decisionIds = new Map(), statesIds = new Map(), flowSteps = new Map(), assetPaths = new Map(), root = '' }) {
  const { meta, body } = parseFrontMatter(source);
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false });
  allowFewTags(md);
  containers(md);
  const headings = [];
  const used = new Map();
  const terms = new Set();
  let title = '';

  md.core.ruler.push('anchors', state => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type !== 'heading_open') continue;
      const text = tokens[i + 1].children.filter(c => c.type === 'text' || c.type === 'code_inline').map(c => c.content).join('');
      let slug = slugify(text);
      const n = used.get(slug) ?? 0;
      used.set(slug, n + 1);
      if (n) slug = `${slug}-${n}`;
      t.attrSet('id', slug);
      const level = Number(t.tag.slice(1));
      if (level === 1 && !title) { title = text; t.attrJoin('class', 'page-title'); }
      if (level === 2 || level === 3) headings.push({ level, text, slug });
    }
  });

  const link = md.renderer.rules.link_open ?? ((tokens, idx, opts, env, self) => self.renderToken(tokens, idx, opts));
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const t = tokens[idx];
    const c = classifyHref(t.attrGet('href'), { from, pages, flowsDir, repoUrl, branch, flowIds, root });
    t.attrSet('href', c.href);
    if (c.kind === 'step') {
      const count = flowSteps.get(c.flow);
      if (count !== undefined && (c.step < 1 || c.step > count)) throw new Error(`${from}: ${c.file} にステップ ${c.step} はありません（1〜${count}）`);
      t.attrJoin('class', 'step-link');
      t.attrSet('data-flow', c.flow);
      t.attrSet('data-src', `${root}flows/${c.file}`);
      t.attrSet('data-step', String(c.step));
      t.attrSet('title', `図のステップ ${c.step} を見る`);
    }
    if (c.kind === 'term') { t.attrJoin('class', 'term'); t.attrSet('data-term', c.term); terms.add(c.term); }
    if (c.kind === 'code') t.attrJoin('class', 'code-ref');
    if (/^https?:/.test(c.href)) { t.attrSet('target', '_blank'); t.attrSet('rel', 'noopener'); }
    return link(tokens, idx, opts, env, self);
  };

  // Markdown paths are relative to the source file. Copied images may live at a different depth in the site.
  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, opts, env, self) => {
    const t = tokens[idx];
    const src = t.attrGet('src');
    if (src && !/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(src)) {
      const output = assetPaths.get(posix.join(encodeURI(posix.dirname(from)), src));
      if (output) t.attrSet('src', root + output);
    }
    return image(tokens, idx, opts, env, self);
  };

  const fence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
    const t = tokens[idx];
    const lang = t.info.trim().split(/\s+/)[0];
    // A Mermaid diagram right after a ```states or ```decision block is the same diagram for readers on GitHub.
    // Any other Mermaid block falls through and shows as code.
    if (lang === 'mermaid' && t.meta?.fallback) return '';
    if (lang === 'states') {
      const id = t.content.trim();
      if (!statesIds.has(id)) throw new Error(`${from}: states のブロックに知らない id があります: ${id || '（空）'}（ある id: ${[...statesIds.keys()].join(', ')}）`);
      const next = tokens[idx + 1];
      if (next?.type === 'fence' && next.info.trim().split(/\s+/)[0] === 'mermaid') next.meta = { ...(next.meta ?? {}), fallback: true };
      return `<div class="flow-embed decision-embed"><states-player src="${root}flows/${statesIds.get(id)}" theme="auto" glossary-href="${root}glossary/#term-"></states-player></div>\n`;
    }
    if (lang === 'flow') {
      const ids = t.content.split(/\s+/).filter(Boolean);
      const unknown = ids.filter(id => !flowIds.has(id));
      if (!ids.length || unknown.length) {
        throw new Error(`${from}: flow のブロックに知らないフロー id があります: ${unknown.join(', ') || '（空）'}（ある id: ${[...flowIds].join(', ')}）`);
      }
      // ```flow sequence opens in the sequence view (for flows that go back and forth between a few parties).
      const view = t.info.trim().split(/\s+/).includes('sequence') ? ' view="sequence"' : '';
      return `<div class="flow-embed flow-frame"><button class="flow-focus" type="button" aria-pressed="false">図だけを大きく見る</button><flow-player src="${ids.map(id => `${root}flows/${flowIds.get(id)}`).join(' ')}" theme="auto"${view} glossary-href="${root}glossary/#term-"></flow-player></div>\n`;
    }
    if (lang === 'decision') {
      const id = t.content.trim();
      if (!decisionIds.has(id)) throw new Error(`${from}: decision のブロックに知らない id があります: ${id || '（空）'}（ある id: ${[...decisionIds.keys()].join(', ')}）`);
      // A table right after the block is the same rules for readers on GitHub; on the site the diagram replaces it.
      // So is a Mermaid diagram right after it.
      const next = tokens[idx + 1];
      if (next?.type === 'table_open' || (next?.type === 'fence' && next.info.trim().split(/\s+/)[0] === 'mermaid')) next.meta = { ...(next.meta ?? {}), fallback: true };
      return `<div class="flow-embed decision-embed"><decision-player src="${root}flows/${decisionIds.get(id)}" theme="auto" glossary-href="${root}glossary/#term-"></decision-player></div>\n`;
    }
    return fence(tokens, idx, opts, env, self);
  };

  // Tables can be wider than the article; let them scroll on their own.
  md.renderer.rules.table_open = (tokens, idx) => `<div class="table-wrap${tokens[idx].meta?.fallback ? ' decision-fallback' : ''}"><table>\n`;
  md.renderer.rules.table_close = () => '</table></div>\n';

  const html = md.render(body);
  return { html, title, headings, meta, terms: [...terms] };
}
