// Page identities stay as .html paths internally (`guide.html`, `team/index.html`, `team/meetings/kickoff.html`);
// public URLs use directory indexes on any static host. A folder's top page is that folder's index.html.
const isIndex = file => file === 'index.html' || file.endsWith('/index.html');

/** The page's URL from the site root: `./` for the top page, `team/` for a folder's top page, `team/kickoff/`. */
export const pageHref = file => file === 'index.html' ? './' : isIndex(file) ? file.slice(0, -'index.html'.length) : file.replace(/\.html$/, '/');
/** The file the page is written to. */
export const pageFile = file => isIndex(file) ? file : pageHref(file) + 'index.html';
/** From the page back to the site root: `''`, `../`, `../../`, … one step per folder its file sits in. */
export const siteRoot = file => '../'.repeat(pageFile(file).split('/').length - 1);

/** Keep previously shared .html links usable, including flow/heading fragments and queries. */
export function redirectHtml(file) {
  // Written beside the page's folder (`team/kickoff.html` → `team/kickoff/`), so the target is relative to it.
  const href = file.split('/').pop().replace(/\.html$/, '/');
  const escaped = href.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<title>ページを移動しました</title>
<script>const target = new URL(${JSON.stringify(href).replace(/</g, '\\u003c')}, location.href); target.search = location.search; target.hash = location.hash; location.replace(target.href);</script>
</head><body><a href="${escaped}">ページを開く</a></body></html>\n`;
}
