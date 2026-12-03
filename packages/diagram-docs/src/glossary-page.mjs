// glossary/: every term of flows/glossary.json on one page, for reading at length.
import { readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const blocks = src => (!src ? [] : Array.isArray(src) ? src : src.split(/\n\s*\n/));

/** Term text (same small Markdown as the player): a paragraph starting with "**見出し**：" becomes a heading. */
function text(md, src) {
  return md.render(blocks(src).map(b => {
    const m = /^\*\*([^*]+)\*\*\s*[：:]\s*([\s\S]*)$/.exec(b);
    return m ? `#### ${m[1]}\n\n${m[2]}` : b;
  }).join('\n\n'));
}

/** Icon for a term, the same way the player picks it: the term's own, else the first node or group pointing at it. */
function tile(term, system, builtin, flowsPrefix) {
  const icons = { ...builtin, ...(system.icons ?? {}) };
  const owner = (term.icon && icons[term.icon] ? term : undefined)
    ?? system.nodes.find(n => n.terms?.includes(term.id) && n.icon && icons[n.icon])
    ?? (system.groups ?? []).find(g => g.terms?.includes(term.id) && g.icon && icons[g.icon]);
  if (!owner) return '';
  const ic = icons[owner.icon];
  if (ic.src) return `<span class="g-tile img"><img src="${esc(flowsPrefix + ic.src.replace(/^\.\//, ''))}" alt=""></span>`;
  const hex = owner.color ?? ic.hex;
  const color = hex ? `#${hex}` : 'currentColor';
  return `<span class="g-tile" style="--tc:${color}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${esc(ic.path)}"${ic.evenodd ? ' fill-rule="evenodd"' : ''}/></svg></span>`;
}

/**
 * @returns a page object for build.mjs: { file, title, group, meta, html, headings }
 */
export function glossaryPage({ system, flows, glossaryFile, builtinIconsFile, group = '参照' }) {
  const glossary = JSON.parse(readFileSync(glossaryFile, 'utf8'));
  const builtin = JSON.parse(readFileSync(builtinIconsFile, 'utf8'));
  const md = new MarkdownIt({ html: false, linkify: true });
  const linkOpen = md.renderer.rules.link_open ?? ((t, i, o, e, s) => s.renderToken(t, i, o));
  md.renderer.rules.link_open = (t, i, o, e, s) => { t[i].attrSet('target', '_blank'); t[i].attrSet('rel', 'noopener'); return linkOpen(t, i, o, e, s); };

  // Which flows a term shows up in: through a step, or a node the flow uses.
  const nodeTerms = new Map(system.nodes.map(n => [n.id, n.terms ?? []]));
  const flowsOf = id => flows.filter(f => f.steps.some(s =>
    (s.terms ?? []).includes(id) || nodeTerms.get(s.from)?.includes(id) || nodeTerms.get(s.to)?.includes(id)));

  const headings = [];
  const entries = glossary.terms.map(t => {
    const slug = `term-${t.id}`;
    headings.push({ level: 2, text: t.title, slug });
    const used = flowsOf(t.id);
    const here = t.here ? `<aside class="callout callout-rule"><p class="callout-kind">${esc(system.name ?? 'このシステム')} では</p>${text(md, t.here)}</aside>` : '';
    const pitfalls = t.pitfalls ? `<aside class="callout callout-caution"><p class="callout-kind">つまずきやすいところ</p>${text(md, t.pitfalls)}</aside>` : '';
    const links = (t.links ?? []).map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a></li>`).join('');
    return `<section class="g-entry" id="${slug}">
  <header class="g-head">${tile(t, system, builtin, '../flows/')}<div><h2>${esc(t.title)}${t.subtitle ? ` <small>${esc(t.subtitle)}</small>` : ''}</h2><p class="g-sum">${esc(t.summary)}</p></div></header>
  ${used.length ? `<p class="g-flows"><span>出てくる流れ</span>${used.map(f => `<a href="../flows/#${esc(f.id)}">${esc(f.title)}</a>`).join('')}</p>` : ''}
  <div class="g-body">
    ${t.about ? `<h4>何か</h4>${text(md, t.about)}` : ''}
    ${t.body ? text(md, t.body) : ''}
    ${here}${pitfalls}
  </div>
  ${links || t.checked ? `<footer class="g-foot">${links ? `<ul>${links}</ul>` : ''}${t.checked ? `<p>出典と突き合わせた日: ${esc(t.checked)}</p>` : ''}</footer>` : ''}
</section>`;
  });

  return {
    file: 'glossary.html', source: null, title: '用語集', group, headings,
    meta: { kind: group, summary: `流れに出てくる AWS の機能や考え方の解説。図のノードや「解説」から開く窓と同じ中身を、1 ページで読めるようにしたもの。` },
    html: `<div class="g-list">${entries.join('\n')}</div>`,
  };
}
