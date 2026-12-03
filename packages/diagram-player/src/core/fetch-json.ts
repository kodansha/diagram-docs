/**
 * Read a JSON file a player needs (a flow, system.json, the glossary, a decision or states file).
 *
 * A page can carry those files inline so the player draws without waiting on the network, which matters where
 * every file is a slow, uncached request (a host that checks access per file):
 *
 *   <script type="application/json" data-flow-files>{ "flows/login.json": { ... }, "flows/system.json": { ... } }</script>
 *
 * Keys are paths resolved against the page's base URL. Such scripts are read when a player first asks, and
 * again for scripts added later (a site that swaps its content in place), so files carried by an earlier page
 * stay at hand. Anything not carried is fetched as usual.
 */
const carried = new Map<string, unknown>();
const read = new WeakSet<Element>();

function collect() {
  if (typeof document === 'undefined') return;
  for (const el of document.querySelectorAll('script[type="application/json"][data-flow-files]')) {
    if (read.has(el)) continue;
    read.add(el);
    try {
      const files = JSON.parse(el.textContent ?? '') as Record<string, unknown>;
      for (const [path, json] of Object.entries(files)) carried.set(new URL(path, document.baseURI).href, json);
    } catch (e) {
      console.warn('[flow-player] data-flow-files の中身を JSON として読めませんでした', e);
    }
  }
}

export async function fetchJSON(url: string): Promise<unknown> {
  collect();
  // A copy, since loading fills in parts of what it reads (icon paths made absolute, older versions migrated).
  if (carried.has(url)) return structuredClone(carried.get(url));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`読み込めませんでした（HTTP ${res.status}）`);
  try { return await res.json(); } catch { throw new Error('JSONとして読めませんでした'); }
}
