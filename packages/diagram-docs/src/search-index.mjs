// assets/search.json: the text of every page, cut at its h2/h3 headings, for the search box in the header.
// One file for the whole site, read by site.js the first time the box is used (not carried in every page).
import { pageHref } from './urls.mjs';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const escAttr = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Readable text of an HTML fragment: no tags, scripts or players (their content is not text of the page). */
export function htmlText(html) {
  return html
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ')
    // The table after a decision diagram is for readers on GitHub; the site hides it behind the diagram.
    .replace(/<div class="[^"]*\bdecision-fallback\b[^"]*">[\s\S]*?<\/table>\s*<\/div>/gi, ' ')
    .replace(/<(flow|decision|states)-player\b[\s\S]*?<\/\1-player>/gi, ' ')
    .replace(/<button\b[\s\S]*?<\/button>/gi, ' ')
    // Tags inside a line leave no gap (「<a>画面配信</a>。」); others part the words they stood between.
    .replace(/<\/?(?:a|abbr|b|bdi|bdo|code|del|em|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      try { return String.fromCodePoint(n); } catch { return m; }
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sections of a page: what comes before its first heading, then one per h2/h3 of `headings` (the table of contents).
 * A heading whose anchor is not in the HTML stays with the section before it.
 */
function sections(page) {
  const cuts = [];
  for (const h of page.headings ?? []) {
    const at = page.html.indexOf(`id="${escAttr(h.slug)}"`);
    if (at < 0) continue;
    // Cut at the start of the element that carries the anchor, so its own text belongs to its section.
    const start = page.html.lastIndexOf('<', at);
    if (cuts.length && start <= cuts.at(-1).start) continue;
    cuts.push({ start, heading: h });
  }
  const out = [];
  // The page's title (its h1) is searched as the title; not again as text.
  let head = htmlText(page.html.slice(0, cuts[0]?.start ?? page.html.length));
  if (page.title && head.startsWith(page.title)) head = head.slice(page.title.length).trim();
  const lead = [page.meta?.summary, head].filter(Boolean).join(' ');
  out.push({ h: '', a: '', x: lead });
  cuts.forEach((c, i) => {
    const text = htmlText(page.html.slice(c.start, cuts[i + 1]?.start ?? page.html.length));
    // The heading's own words open the section's text; keep only what follows them.
    const x = text.startsWith(c.heading.text) ? text.slice(c.heading.text.length).trim() : text;
    out.push({ h: c.heading.text, a: c.heading.slug, x });
  });
  return out;
}

/**
 * @param {{ file: string, title: string, group: string, html: string, headings?: {text: string, slug: string}[], meta?: object }[]} pages
 *   in menu order
 * @returns {string} JSON: { pages: [{ t: title, n?: menu name, u: URL from the site root, g: menu group, s: [{ h: heading, a: anchor, x: text }] }] }
 */
export function searchIndex(pages) {
  return JSON.stringify({
    pages: pages.map(p => ({
      t: p.title,
      // The menu's shorter name, when it has one: people search for what they see in the menu.
      ...(p.meta?.nav && p.meta.nav !== p.title ? { n: p.meta.nav } : {}),
      u: pageHref(p.file),
      g: p.group,
      s: sections(p).filter((s, i) => i === 0 || s.h || s.x),
    })),
  });
}
