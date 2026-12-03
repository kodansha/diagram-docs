// Behaviours of the site: the menu on narrow screens, term popovers, flows, the current heading in the table of
// contents, and moving between pages without reloading.
//
// Every page is still a complete static HTML file (direct links, no-JS reading and search keep working). When a
// link to another page of the site is followed, this script fetches that page and swaps only <main>: the header and
// the menu stay (with the menu's scroll position), and the swap is animated with a view transition. Anything it
// cannot do that way falls back to an ordinary page load.
(() => {
  // The script always lives under assets/, even when opened on a child page or below /view/.../.
  const siteBase = new URL('../', document.currentScript.src);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = () => (reduceMotion() ? 'auto' : 'smooth');

  // ---- Once per window: things outside <main> ----

  // Menu (narrow screens)
  const menuBtn = $('.menu-btn');
  menuBtn?.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  // The menu's scroll position survives ordinary page loads too (the swap below keeps the element itself).
  const side = $('.side');
  // A folder's pages fold away under its top page; the toggle opens and closes them.
  const setBranch = (btn, open) => {
    btn.setAttribute('aria-expanded', String(open));
    const list = document.getElementById(btn.getAttribute('aria-controls'));
    list?.toggleAttribute('data-folded', !open);
  };
  side?.addEventListener('click', e => {
    // A foldable heading's name toggles it too: it is not a link.
    const btn = e.target.closest('.side-toggle') ?? e.target.closest('.side-section')?.querySelector('.side-toggle');
    if (btn) setBranch(btn, btn.getAttribute('aria-expanded') !== 'true');
  });
  /** Open the folders above the current page; leave the rest as the reader left them. */
  const openCurrentBranch = () => {
    const current = side?.querySelector('a[aria-current="page"]');
    if (!current) return;
    // The current page's own folder (it is a folder's top page, or a group heading that goes to one) …
    const own = current.closest('.side-row')?.querySelector('.side-toggle');
    if (own) setBranch(own, true);
    // … and every folded list it sits in, by the toggle that controls it.
    for (let list = current.closest('.side-children'); list; list = list.parentElement?.closest('.side-children')) {
      const btn = side.querySelector(`.side-toggle[aria-controls="${CSS.escape(list.id)}"]`);
      if (btn) setBranch(btn, true);
    }
  };
  try {
    const y = Number(sessionStorage.getItem('side-scroll'));
    if (side && y) side.scrollTop = y;
    addEventListener('pagehide', () => { if (side) sessionStorage.setItem('side-scroll', String(side.scrollTop)); });
  } catch { /* storage blocked: the menu starts at the top */ }

  // Term popover: one element, and the glossary read once, for every page shown in this window.
  let glossary = null;
  // Pages carry the glossary with their diagrams (see the build); fetch it only where a page does not.
  const carriedGlossary = () => {
    for (const el of $$('script[type="application/json"][data-flow-files]')) {
      try {
        const entry = Object.entries(JSON.parse(el.textContent)).find(([path]) =>
          new URL(path, document.baseURI).href === new URL('flows/glossary.json', siteBase).href);
        if (entry) return entry[1];
      } catch { /* fetch it instead */ }
    }
    return null;
  };
  const loadTerms = () => (glossary ??= Promise.resolve(carriedGlossary() ?? fetch(new URL('flows/glossary.json', siteBase)).then(r => r.json()))
    .then(g => new Map(g.terms.map(t => [t.id, t])))
    .catch(() => { glossary = null; return null; }));
  const pop = document.createElement('div');
  pop.className = 'term-pop';
  pop.setAttribute('role', 'tooltip');
  pop.hidden = true;
  document.body.append(pop);
  let popFor = null;
  const hidePop = () => { pop.hidden = true; popFor = null; };
  pop.addEventListener('mouseleave', hidePop);

  // Search box: assets/search.json holds every page's text by heading; it is read the first time the box is used.
  // Words separated by spaces must all appear; full-width and half-width letters and case are not told apart.
  // Shown only with the script (without it the box could do nothing).
  const search = $('.search');
  if (search) {
    const input = $('.search-input', search);
    const panel = $('.search-panel', search);
    const status = $('.search-status', search);
    const list = $('.search-results', search);
    // A character and the marks after it (a half-width ﾞ ﾟ or a combining mark) at a time, so ｶﾞ folds to ガ as カ+ﾞ
    // does in the whole string, and a place in the folded text still leads back to the text as shown ("…" folds to
    // "..."). from[i] / to[i]: where the shown characters behind folded position i start and end.
    const CLUSTER = /[\s\S][\u3099\u309A\uFF9E\uFF9F\p{M}]*/gu;
    const foldMap = s => {
      let f = '';
      const from = [], to = [];
      for (const m of s.matchAll(CLUSTER)) {
        const c = m[0].normalize('NFKC').toLowerCase();
        for (let k = 0; k < c.length; k++) { from.push(m.index); to.push(m.index + m[0].length); }
        f += c;
      }
      return { f, from, to };
    };
    const fold = s => foldMap(s).f;
    let index = null;
    const loadIndex = () => (index ??= fetch(new URL('assets/search.json', siteBase), { credentials: 'same-origin' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(d => d.pages.flatMap(p => p.s.map(s => ({
        page: p.t, group: p.g, heading: s.h, text: s.x,
        href: new URL(p.u + (s.a ? `#${encodeURIComponent(s.a)}` : ''), siteBase).href,
        fPage: fold(p.n ? `${p.t} ${p.n}` : p.t), fHeading: fold(s.h), fText: fold(s.x),
      }))))
      .catch(() => { index = null; return null; }));
    let active = -1;
    const items = () => $$('.search-results a', search);
    /** Select result `i` (0, 1, …), or none with -1. */
    const setActive = i => {
      const all = items();
      active = i >= 0 && i < all.length ? i : -1;
      all.forEach((a, j) => a.setAttribute('aria-selected', String(j === active)));
      if (active >= 0) { input.setAttribute('aria-activedescendant', all[active].id); all[active].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const open = on => {
      panel.hidden = !on;
      input.setAttribute('aria-expanded', String(on));
      if (!on) setActive(-1);
    };
    let typing = 0;
    let seqSearch = 0;
    /** The reader is done with the results: a search still waiting (typed while the index loads) must not reopen them. */
    const close = () => {
      clearTimeout(typing);
      seqSearch++;
      open(false);
    };
    /** Text with each of `words` marked, as DOM nodes (never as HTML). */
    const marked = (text, words) => {
      const { f, from, to } = foldMap(text);
      const hits = [];
      for (const w of words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + w.length)) hits.push([from[i], to[i + w.length - 1]]);
      hits.sort((x, y) => x[0] - y[0]);
      const out = [];
      let pos = 0;
      for (const [start, end] of hits) {
        if (start < pos) continue;
        if (start > pos) out.push(text.slice(pos, start));
        const m = document.createElement('mark'); m.textContent = text.slice(start, end); out.push(m);
        pos = end;
      }
      if (pos < text.length) out.push(text.slice(pos));
      return out;
    };
    /** Some words around the first match in the text. */
    const snippet = (r, words) => {
      const { f, from } = foldMap(r.text);
      const first = Math.min(...words.map(w => f.indexOf(w)).filter(i => i >= 0));
      const start = Number.isFinite(first) ? Math.max(0, from[first] - 30) : 0;
      const len = Number.isFinite(first) ? 110 : 90;
      return (start ? '…' : '') + r.text.slice(start, start + len) + (start + len < r.text.length ? '…' : '');
    };
    const LIMIT = 30;
    const run = async () => {
      const n = ++seqSearch;
      const words = [...new Set(fold(input.value).split(/\s+/).filter(Boolean))];
      if (!words.length) { list.replaceChildren(); status.textContent = ''; open(false); return; }
      const records = await loadIndex();
      if (n !== seqSearch) return;
      open(true);
      if (!records) { list.replaceChildren(); status.textContent = '検索の索引を読み込めませんでした'; return; }
      const scored = [];
      records.forEach((r, order) => {
        let score = 0;
        for (const w of words) {
          const s = (r.fPage.includes(w) ? 8 : 0) + (r.fHeading.includes(w) ? 4 : 0) + (r.fText.includes(w) ? 1 : 0);
          if (!s) return;
          score += s;
        }
        scored.push({ r, score, order });
      });
      scored.sort((a, b) => b.score - a.score || a.order - b.order);
      const shown = scored.slice(0, LIMIT);
      status.textContent = scored.length
        ? (scored.length > LIMIT ? `${scored.length} 件（上位 ${LIMIT} 件を表示）` : `${scored.length} 件`)
        : '見つかりませんでした';
      list.replaceChildren(...shown.map(({ r }, i) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        // A colon in the ids (here and search:results): heading anchors (slugify) never have one.
        a.href = r.href; a.id = `search:result-${i}`; a.setAttribute('role', 'option'); a.setAttribute('aria-selected', 'false');
        const where = document.createElement('span'); where.className = 'search-where';
        where.append(...marked(r.page, words));
        if (r.heading) { const h = document.createElement('span'); h.className = 'search-heading'; h.append(...marked(r.heading, words)); where.append(h); }
        const g = document.createElement('span'); g.className = 'search-group'; g.textContent = r.group;
        a.append(where, g);
        if (r.text) { const p = document.createElement('span'); p.className = 'search-snippet'; p.append(...marked(snippet(r, words), words)); a.append(p); }
        li.append(a);
        return li;
      }));
      setActive(shown.length ? 0 : -1);
    };
    input.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(run, 80); });
    // Back in the box with words still in it: search them again, starting from the top result.
    input.addEventListener('focus', () => { loadIndex(); if (input.value.trim()) run(); });
    input.addEventListener('keydown', e => {
      if (e.isComposing) return; // Enter that confirms Japanese input is not a choice
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (panel.hidden) return;
        e.preventDefault();
        const n = items().length;
        // Round from the last to the first and back; up from no selection goes to the last.
        if (n) setActive(((active < 0 && e.key === 'ArrowUp' ? 0 : active) + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
      } else if (e.key === 'Enter') {
        const a = items()[active];
        if (a && !panel.hidden) { e.preventDefault(); a.click(); }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (!panel.hidden) close();
        else { input.value = ''; input.blur(); }
      }
    });
    // A chosen result: the page-moving click handler below takes it; the box closes and gives the page back the keys.
    list.addEventListener('click', e => {
      if (!e.target.closest('a')) return;
      close();
      input.blur();
    });
    list.addEventListener('mousedown', e => e.preventDefault()); // keep focus in the box while clicking a result
    document.addEventListener('pointerdown', e => { if (!search.contains(e.target)) close(); });
    input.addEventListener('blur', () => setTimeout(() => { if (!search.contains(document.activeElement)) close(); }, 0));
    // "/" (or Ctrl/⌘+K) goes to the box from anywhere that is not itself taking text.
    document.addEventListener('keydown', e => {
      const typingHere = e.composedPath().some(n => n instanceof Element && (n.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])')));
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typingHere;
      const k = (e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
      if (!slash && !k) return;
      if (document.body.classList.contains('flow-focused')) return; // the enlarged diagram keeps the keys
      e.preventDefault();
      input.focus();
      input.select();
    });
    search.hidden = false;
  }

  const topBar = () => $('.top')?.getBoundingClientRect().height ?? 0;
  const scrollUnderTopBar = el => {
    const off = el.getBoundingClientRect().top - topBar() - 12;
    if (Math.abs(off) > 8) scrollBy({ top: off, behavior: smooth() });
  };

  // ---- Per page: everything inside <main>. `signal` aborts when the page is swapped out. ----
  function initPage(signal) {
    // Terms: chips and links to the glossary show its summary in a popover.
    const termEls = $$('main .term[data-term]');
    if (termEls.length) loadTerms().then(terms => {
      if (!terms || signal.aborted) return;
      const show = el => {
        const t = terms.get(el.dataset.term);
        if (!t) return;
        popFor = el;
        pop.replaceChildren();
        const h = document.createElement('p'); h.className = 'term-pop-title'; h.textContent = t.title;
        if (t.subtitle) { const s = document.createElement('small'); s.textContent = t.subtitle; h.append(s); }
        const p = document.createElement('p'); p.textContent = t.summary;
        const more = document.createElement('a'); more.className = 'term-pop-more'; more.href = new URL(`glossary/#term-${t.id}`, siteBase).href; more.textContent = '用語集で読む';
        pop.append(h, p, more);
        pop.hidden = false;
        const r = el.getBoundingClientRect();
        const w = Math.min(340, innerWidth - 24);
        pop.style.width = `${w}px`;
        pop.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, r.left + scrollX))}px`;
        pop.style.top = `${r.bottom + scrollY + 8}px`;
      };
      for (const el of termEls) {
        const t = terms.get(el.dataset.term);
        if (t && !el.textContent.trim()) el.textContent = t.title;
        el.addEventListener('mouseenter', () => show(el), { signal });
        el.addEventListener('mouseleave', () => setTimeout(() => { if (!pop.matches(':hover')) hidePop(); }, 150), { signal });
        el.addEventListener('focus', () => show(el), { signal });
        el.addEventListener('blur', hidePop, { signal });
        el.addEventListener('click', e => {
          // Keyboard activation follows the glossary link, as do clicks that open another tab/window.
          if (e.detail === 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          popFor === el ? hidePop() : show(el);
        }, { signal });
      }
    });

    // Flows: clicking a section's non-interactive area scrolls it to sit just under the top bar, so it fits the window
    // without hunting for the right position; "図だけを大きく見る" puts it over the whole window, menu and all.
    for (const frame of $$('main .flow-frame')) {
      const btn = $('.flow-focus', frame);
      const player = $('flow-player', frame);
      const outside = new Set();
      let holder = null;
      const setFocus = (on, { restore = true } = {}) => {
        // While the frame is lifted over the window, a box of its size keeps its place in the text, so the page
        // behind does not jump up (it shows around the frame as it grows and shrinks).
        if (on && !holder) {
          const cs = getComputedStyle(frame);
          holder = document.createElement('div');
          holder.className = 'flow-frame-holder';
          holder.style.height = `${frame.offsetHeight}px`;
          holder.style.margin = `${cs.marginTop} 0 ${cs.marginBottom}`;
          frame.before(holder);
        } else if (!on && holder) {
          holder.remove();
          holder = null;
        }
        // Inert every sibling along the path to the body, leaving this frame's ancestors active.
        // Keep pre-existing inert attributes intact when returning to the document.
        if (on) {
          for (let node = frame; node !== document.body; node = node.parentElement) {
            for (const sibling of node.parentElement.children) {
              if (sibling === node || sibling.hasAttribute('inert')) continue;
              sibling.setAttribute('inert', '');
              outside.add(sibling);
            }
          }
          frame.setAttribute('role', 'dialog');
          frame.setAttribute('aria-modal', 'true');
          frame.setAttribute('aria-label', '流れの図');
        } else {
          for (const el of outside) el.removeAttribute('inert');
          outside.clear();
          frame.removeAttribute('role');
          frame.removeAttribute('aria-modal');
          frame.removeAttribute('aria-label');
        }
        frame.classList.toggle('focused', on);
        document.body.classList.toggle('flow-focused', on);
        btn.setAttribute('aria-pressed', String(on));
        if (on) {
          // A clear way back: an × with the words, and the key that does the same.
          const x = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          x.setAttribute('viewBox', '0 0 16 16'); x.setAttribute('aria-hidden', 'true'); x.classList.add('flow-focus-x');
          x.innerHTML = '<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>';
          const k = document.createElement('kbd'); k.textContent = 'Esc';
          btn.replaceChildren(x, '元に戻す', k);
        } else btn.textContent = '図だけを大きく見る';
        if (!restore) return;
        if (on) {
          // The player takes its keys (← → Space I) only while it has focus; give it focus so they work at once.
          player.setAttribute('data-pointer', '');
          player.focus({ preventScroll: true });
        } else {
          frame.scrollIntoView({ block: 'start' });
          btn.focus({ preventScroll: true });
        }
      };
      // Entering and leaving the enlarged view: the diagram grows from where it sits on the page to the whole window
      // (and back), as a view transition of the frame alone.
      const toggleFocus = on => {
        if (!document.startViewTransition || reduceMotion()) { setFocus(on); return; }
        let done = false;
        const update = () => { if (!done) { done = true; setFocus(on); } };
        frame.style.viewTransitionName = 'flow-focus';
        // Only the frame moves. The page behind it changes too (the scrollbar comes and goes, the frame leaves the
        // flow of the text), but that must not play the page-change animation: it would flicker under the header.
        document.documentElement.classList.add('vt-flow-focus');
        const t = document.startViewTransition(update);
        for (const p of [t.ready, t.updateCallbackDone]) p.catch(() => {});
        t.finished.catch(() => {}).finally(() => {
          frame.style.viewTransitionName = '';
          document.documentElement.classList.remove('vt-flow-focus');
        });
        setTimeout(update, 400); // no frames being drawn: change without the animation (as for page swaps)
      };
      // Leaving the page from the enlarged view (a glossary link in its panel) must not leave the menu inert.
      signal.addEventListener('abort', () => { if (frame.classList.contains('focused')) setFocus(false, { restore: false }); });
      btn.addEventListener('click', () => toggleFocus(!frame.classList.contains('focused')), { signal });
      frame.addEventListener('click', e => {
        if (frame.classList.contains('focused')) return;
        // Look through the player's shadow root, including ancestors of text/icons. Custom player actions
        // (SVG nodes/lines, fold headers) opt out at their click registration with data-flow-interactive.
        const path = e.composedPath();
        const inside = path.slice(0, path.indexOf(frame));
        const interactive = 'a, button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [contenteditable]:not([contenteditable="false"]), [data-flow-interactive]';
        if (inside.some(n => n instanceof Element && n.matches(interactive))) return;
        // Let the rest of the event's handlers cancel it too, without cancelling their own actions.
        setTimeout(() => {
          if (e.defaultPrevented || signal.aborted || !frame.isConnected || frame.classList.contains('focused')) return;
          scrollUnderTopBar(frame);
        }, 0);
      }, { signal });
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !frame.classList.contains('focused')) return;
        // Esc first closes what the player has open (communication details, a term's explanation); then it leaves.
        if (player.shadowRoot?.querySelector('.fp-insp:not([hidden]), .fp-drawer:not([hidden])')) return;
        toggleFocus(false);
      }, { capture: true, signal }); // capture: look before the player's own Esc closes its panel
    }

    // Links to a step ("6" in the text): scroll the flow on this page to sit under the top bar and show that step.
    // Without a player of that flow on the page, the link goes to the flows page instead.
    for (const a of $$('main a.step-link')) {
      a.addEventListener('click', e => {
        const player = $$('flow-player').find(p => (p.getAttribute('src') ?? '').split(/\s+/).includes(a.dataset.src));
        if (!player || typeof player.step !== 'function') return;
        e.preventDefault();
        scrollUnderTopBar(player.closest('.flow-frame') ?? player);
        player.step(Number(a.dataset.step), a.dataset.flow);
        // Keys (← → Space) go on from there; no focus ring around the whole player for a click.
        player.setAttribute('data-pointer', '');
        player.focus({ preventScroll: true });
      }, { signal });
    }

    // Decision and state diagrams: a click anywhere on the section scrolls it to sit just under the top bar.
    // Not a click on something that does its own thing (a step, a scenario, a state, a link), and not when the
    // scroll would push the clicked point off the bottom of the window (a long section clicked near its end).
    const INTERACTIVE = 'a, button, input, select, textarea, summary, label, [role="button"]';
    for (const embed of $$('main .decision-embed')) {
      embed.addEventListener('click', e => {
        const path = e.composedPath();
        const inside = path.slice(0, path.indexOf(embed));
        if (inside.some(n => n instanceof Element && n.matches(INTERACTIVE))) return;
        const off = embed.getBoundingClientRect().top - topBar() - 12;
        if (Math.abs(off) <= 8 || e.clientY - off > innerHeight) return;
        scrollBy({ top: off, behavior: smooth() });
      }, { signal });
    }

    // Table of contents: mark the section being read.
    const links = new Map($$('main .toc a').map(a => [decodeURIComponent(a.hash.slice(1)), a]));
    const heads = $$('main .doc h2[id], main .doc h3[id]').filter(h => links.has(h.id));
    if (heads.length && 'IntersectionObserver' in window) {
      const visible = new Set();
      const mark = () => {
        const first = heads.find(h => visible.has(h)) ?? null;
        for (const a of links.values()) a.removeAttribute('aria-current');
        if (first) links.get(first.id).setAttribute('aria-current', 'true');
      };
      const io = new IntersectionObserver(entries => {
        for (const en of entries) {
          if (en.isIntersecting) visible.add(en.target); else visible.delete(en.target);
        }
        mark();
      }, { rootMargin: '-64px 0px -60% 0px' });
      heads.forEach(h => io.observe(h));
      signal.addEventListener('abort', () => io.disconnect());
    }
  }

  let page = new AbortController();
  initPage(page.signal);

  // ---- Moving between pages without reloading ----
  if (!('DOMParser' in window) || !window.fetch) return;
  try {
    // Each entry remembers where the window was scrolled, so Back returns to the same place.
    history.replaceState({ ...history.state, scroll: scrollY }, '');
    history.scrollRestoration = 'manual';
  } catch { return; } // history not writable here (some sandboxed frames): ordinary page loads only

  // These elements survive page swaps. Freeze their URLs before pushState changes the document base.
  for (const a of $$('.top a[href], .side a[href]')) a.href = a.href;
  for (const img of $$('.top img[src]')) img.src = img.src;
  // Reading script.src after pushState would resolve its relative attribute against the new page.
  const loadedScripts = new Set($$('script[src]').map(s => s.src));
  const docKey = u => { const x = new URL(u); x.hash = ''; return x.href; };
  let shown = docKey(location.href);
  const saveScroll = () => {
    if (docKey(location.href) !== shown) return; // the address already moves on; this place belongs to the page leaving
    try { history.replaceState({ ...history.state, scroll: scrollY }, ''); } catch { /* ignore */ }
  };

  /** The URL of a site page this link goes to, or null for anything the browser should handle itself. */
  const routable = (a, e) => {
    if (!a?.href || a.hasAttribute('download') || (a.target && a.target !== '_self')) return null;
    if (e && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return null;
    const url = new URL(a.href);
    if (url.origin !== location.origin || !url.href.startsWith(siteBase.href)) return null;
    if (!/\.html$|\/$/.test(url.pathname)) return null;
    if (docKey(url) === shown) return null; // a heading on this page: the browser scrolls to it
    return url;
  };

  // Pages are read once per window; hovering or touching a link starts reading it, so the click often finds it ready.
  const pages = new Map();
  const fetchPage = href => {
    const key = docKey(href);
    if (!pages.has(key)) {
      pages.set(key, fetch(key, { credentials: 'same-origin' }).then(r => {
        if (!r.ok || !(r.headers.get('content-type') ?? 'text/html').includes('html')) throw new Error(String(r.status));
        return r.text();
      }).catch(err => { pages.delete(key); throw err; }));
    }
    return pages.get(key);
  };
  const warm = e => {
    const a = e.composedPath().find(n => n instanceof HTMLAnchorElement);
    const url = a && routable(a);
    if (url) fetchPage(url.href).catch(() => { /* the click will load it normally */ });
  };
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('touchstart', warm, { passive: true });
  document.addEventListener('focusin', warm);

  /** Scripts a page needs that this window has not loaded yet (flow-player on the first page with a diagram). */
  const addScripts = (doc, url) => {
    for (const s of doc.querySelectorAll('head script[src]')) {
      const src = new URL(s.getAttribute('src'), url).href;
      if (loadedScripts.has(src)) continue;
      loadedScripts.add(src);
      const el = document.createElement('script');
      if (s.type) el.type = s.type;
      el.src = src;
      document.head.append(el);
    }
  };

  /** Back to where the reader was. Diagrams draw after the swap and make the page taller, so keep the place while
   * <main> settles (without the browser's scroll anchoring, which would follow the content that moved), and let go
   * as soon as the reader scrolls themselves. */
  const restoreScroll = y => {
    const root = document.documentElement;
    const main = $('main');
    root.style.overflowAnchor = 'none';
    scrollTo(0, y);
    const ro = new ResizeObserver(() => { if (Math.abs(scrollY - y) > 1) scrollTo(0, y); });
    const stop = () => {
      ro.disconnect();
      clearTimeout(timer);
      root.style.overflowAnchor = '';
      for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) removeEventListener(t, stop);
    };
    for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(t, stop, { passive: true });
    const timer = setTimeout(stop, 2000);
    if (main) ro.observe(main);
  };

  let seq = 0;
  async function go(url, { push, scroll = null }) {
    const n = ++seq;
    const busy = setTimeout(() => document.body.classList.add('nav-busy'), 150);
    let html;
    try { html = await fetchPage(url.href); } catch {
      // Only fall back to a full load for the page the reader still wants, not one they have since left behind.
      if (n === seq) location.assign(url.href);
      return;
    } finally { clearTimeout(busy); }
    if (n !== seq) return; // another link was followed (or Back/Forward pressed) meanwhile
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const next = doc.querySelector('main');
    if (!next || !doc.querySelector('.layout')) { location.assign(url.href); return; }
    clearTimeout(scrollTimer);
    if (push) {
      try { saveScroll(); history.pushState({ scroll: 0 }, '', url.href); } catch { location.assign(url.href); return; }
    }
    addScripts(doc, url);

    let swapped = false;
    const swap = () => {
      // A swap waiting on its transition is dropped once the reader has gone somewhere else.
      if (swapped || n !== seq) return;
      swapped = true;
      shown = docKey(url.href);
      page.abort();
      hidePop();
      document.title = doc.title;
      document.body.className = doc.body.className; // also closes the menu and leaves the enlarged view
      menuBtn?.setAttribute('aria-expanded', 'false');
      $('main').replaceWith(document.adoptNode(next));
      for (const a of $$('.side a')) {
        if (docKey(a.href) === shown) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      openCurrentBranch();
      const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (scroll != null) restoreScroll(scroll);
      else if (target) target.scrollIntoView();
      else scrollTo(0, 0);
      page = new AbortController();
      initPage(page.signal);
      if (push) {
        // Keyboard and screen-reader users start at the new page's title, not on a link that has gone.
        const h1 = $('main h1');
        if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
      }
    };
    document.body.classList.remove('nav-busy');
    if (document.startViewTransition && !reduceMotion()) {
      const t = document.startViewTransition(swap);
      // A transition cut short by the next click only loses its animation; the swap itself still happens.
      for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => {});
      // The transition calls back on the next rendered frame. Where frames are not being drawn (a window kept in
      // the background), do not leave the new address showing the old page: swap without the animation.
      setTimeout(swap, 400);
    } else swap();
  }

  document.addEventListener('click', e => {
    if (e.defaultPrevented) return; // step links and term chips already did their own thing
    const a = e.composedPath().find(n => n instanceof HTMLAnchorElement);
    if (!a) return;
    const url = routable(a, e);
    if (!url) {
      // A heading on this page makes a new history entry; remember where we were for Back.
      if (a.hash && docKey(a.href) === shown) saveScroll();
      return;
    }
    e.preventDefault();
    go(url, { push: true });
  });

  addEventListener('popstate', e => {
    clearTimeout(scrollTimer);
    seq++; // whatever was still loading is no longer what the reader wants
    const url = new URL(location.href);
    if (docKey(url) === shown) {
      // Back/forward between headings of the same page.
      const y = e.state?.scroll;
      const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (y != null) scrollTo(0, y); else if (target) target.scrollIntoView(); else scrollTo(0, 0);
      return;
    }
    go(url, { push: false, scroll: e.state?.scroll ?? null });
  });
  addEventListener('pagehide', saveScroll);
  // Back and forward change the entry before telling us, so the place is written down as the reader goes, a moment
  // after scrolling stops (few enough writes for the browsers' limits on history updates).
  let scrollTimer = 0;
  addEventListener('scroll', () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(saveScroll, 200); }, { passive: true });
})();
