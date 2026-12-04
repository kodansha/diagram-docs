import builtinIcons from '../icons/builtin.json';
import { fitText, G, Layout, NAME_W, nodeTextX, TECH_W, widthOf } from './geometry.js';
import { esc, formatData, tabLabel } from './highlight.js';
import { CSS } from './styles.js';
import { VIA_LABELS, type Bundle, type FlowSpec, type IconDef, type Issue, type StepSpec, type TermSpec } from './types.js';

export type Theme = 'auto' | 'light' | 'dark';

export interface MountOptions {
  /** id of the flow to show first. Defaults to the first flow. */
  flow?: string;
  theme?: Theme;
  /** Element that receives keyboard shortcuts (Space, ←, →, I, Esc). Defaults to none. */
  keyTarget?: HTMLElement;
  /** Called when the viewer switches flows with the tabs. */
  onFlowChange?: (id: string) => void;
  /** Draw every column and node, not only those the current flow uses. The viewer can flip it with a checkbox. */
  showAll?: boolean;
  /** `architecture` (default) plays the steps on the system diagram; `sequence` draws them as a sequence diagram. */
  view?: View;
  /**
   * Where each term has its own page: this prefix plus the term id (e.g. "glossary.html#term-"). When set,
   * the explanation links there for reading at length.
   */
  glossaryHref?: string;
  /**
   * Parts below or beside the diagram to leave out, by name: `now` (the current step), `steps` (the list of
   * steps), `gloss` (the terms used in the diagram) and `legend`. For embedding just the diagram in a narrow
   * page. Unknown names are ignored with a warning.
   */
  hide?: string[];
  /**
   * How the architecture view is sized when the drawing is wider than the player. `follow` (default) keeps
   * it readable and scrolls sideways to the current step; `all` shrinks it to fit the width, to see the
   * whole map and where the step is. The viewer can switch between them. The sequence view always follows.
   */
  fit?: Fit;
}

/** The names `hide` understands. */
const HIDEABLE = ['now', 'steps', 'gloss', 'legend'] as const;

export type View = 'architecture' | 'sequence';
export type Fit = 'follow' | 'all';

export interface Controller {
  select(flowId: string): void;
  /** Show step `index` (0-based) of the current flow, animated, and stop playing. For links from outside ("see step 6"). */
  showStep(index: number): void;
  setView(view: View): void;
  setFit(fit: Fit): void;
  setTheme(theme: Theme): void;
  /** Replace the parts left out (see `MountOptions.hide`). */
  setHide(names: string[]): void;
  destroy(): void;
}

const KIND: Record<StepSpec['type'], string> = { request: 'リクエスト', response: 'レスポンス', async: '非同期', internal: '内部処理' };
const NS = 'http://www.w3.org/2000/svg';
// Non-native click targets explicitly opt out of the host site's section alignment. Mark the target
// when registering its action so children and SVG elements remain identifiable through composedPath().
function onAction(target: Element, action: (event: Event) => void) {
  target.setAttribute('data-flow-interactive', '');
  target.addEventListener('click', action);
}
const viaText = (s: StepSpec) => s.via ? (VIA_LABELS[s.via] ?? s.via) : '';

/** Glossary text: blocks are paragraphs, or lists when every line starts with "- ". Input is escaped first. */
function inlineMd(t: string) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
type Text = string | string[] | undefined;
const blocksOf = (src: Text) => !src ? [] : Array.isArray(src) ? src : src.split(/\n\s*\n/);
function renderBlock(b: string): string {
  const lines = b.split('\n').filter(l => l.trim());
  if (lines.length && lines.every(l => /^\s*- /.test(l))) return `<ul>${lines.map(l => `<li>${inlineMd(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>`;
  return `<p>${inlineMd(b)}</p>`;
}
/** One titled section of a term. */
const section = (heading: string, inner: string, cls = '') =>
  inner ? `<section class="fp-sec ${cls}"><h4>${esc(heading)}</h4>${inner}</section>` : '';
/**
 * Free text where a paragraph starting with "**Heading**：" opens a section; the blocks after it belong to
 * that section until the next one.
 */
function renderSections(src: Text): string {
  let out = '', head: string | null = null, buf = '';
  const flush = () => { out += head === null ? buf : section(head, buf); buf = ''; };
  for (const b of blocksOf(src)) {
    const m = /^\*\*([^*]+)\*\*\s*[：:]\s*([\s\S]*)$/.exec(b);
    if (m) { flush(); head = m[1]; if (m[2].trim()) buf += renderBlock(m[2]); }
    else buf += renderBlock(b);
  }
  flush();
  return out;
}
const renderMd = (src: Text) => blocksOf(src).map(renderBlock).join('');
let instance = 0;

const TEMPLATE = (uid: string) => `
<div class="fp-tabs" role="tablist" data-r="tabs"></div>
<aside class="fp-drawer" role="dialog" aria-label="用語の解説" hidden data-r="drawer">
  <div class="fp-drawer-head"><span class="fp-drawer-kicker">用語の解説</span>
    <button class="fp-close" type="button" aria-label="閉じる" data-r="drawerClose">×</button></div>
  <div data-r="drawerBody"></div>
</aside>
<div class="fp-main">
  <section class="fp-stage" data-r="stage">
    <div class="fp-canvas" data-r="canvas">
      <svg class="fp-svg" data-r="svg" xmlns="${NS}" role="img">
        <defs><marker id="${uid}-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10 z"/></marker>
          ${['request', 'response', 'async', 'internal', 'muted'].map(k => `<marker id="${uid}-ah-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--_${k})"/></marker>`).join('')}</defs>
        <g data-r="lanes"></g><g data-r="groups"></g><g data-r="seq"></g><g data-r="hist"></g>
        <path class="trail" data-r="trail"/><path class="hit" data-r="trailHit"/>
        <g data-r="nodes"></g>
        <rect class="pulse" rx="14" visibility="hidden" data-r="pulse"/>
        <g class="packet" visibility="hidden" data-r="packet">
          <circle class="pk-halo" r="11"/><circle class="pk-dot" r="5.5" data-r="pkDot"/>
          <rect class="pk-dot" x="-5.5" y="-5.5" width="11" height="11" rx="2" data-r="pkSq"/>
        </g>
        <g class="pill" visibility="hidden" data-r="pill"><title>クリックで通信内容を表示</title><rect rx="6" height="26"/><text></text></g>
      </svg>
    </div>
    <div class="fp-insp" role="dialog" aria-label="通信内容" hidden data-r="insp">
      <div class="fp-insp-head"><span class="fp-count" data-r="inspCount"></span><span class="fp-chip" data-r="inspKind"></span><span class="fp-via" data-r="inspVia"></span>
        <button class="fp-close" type="button" aria-label="閉じる" data-r="inspClose">×</button></div>
      <p class="fp-route" data-r="inspRoute"></p>
      <div class="fp-data" data-r="inspData"></div>
    </div>
    <div class="fp-controls">
      <div class="fp-transport">
        <button class="fp-btn" type="button" aria-label="前のステップ" data-r="prev"><svg viewBox="0 0 16 16"><path d="M3 2h2v12H3zM14 2v12L6 8z"/></svg></button>
        <button class="fp-btn primary" type="button" data-r="play"><svg viewBox="0 0 16 16" data-r="playIco"></svg><span data-r="playTxt"></span></button>
        <button class="fp-btn" type="button" aria-label="次のステップ" data-r="next"><svg viewBox="0 0 16 16"><path d="M11 2h2v12h-2zM2 2v12l8-6z"/></svg></button>
      </div>
      <div class="fp-progress" data-r="progress"></div>
      <label class="fp-opt"><input type="checkbox" data-r="auto">通信内容を表示</label>
      <div class="fp-view" role="group" aria-label="図の種類" data-r="view">
        <button type="button" data-v="architecture">構成図</button><button type="button" data-v="sequence">シーケンス図</button>
      </div>
      <div class="fp-view" role="group" aria-label="構成図の大きさ" data-r="fit">
        <button type="button" data-f="all" title="図全体を枠の幅に収める">全体</button><button type="button" data-f="follow" title="読める大きさで、いまのステップを追う">追う</button>
      </div>
      <label class="fp-opt" data-r="allOpt"><input type="checkbox" data-r="all">使わない部分も表示</label>
      <label class="fp-opt">速度 <select data-r="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>
    </div>
    <div class="fp-legend" data-r="legend">
      <span><i style="background:var(--_request)"></i>リクエスト</span>
      <span><i style="background:var(--_response)"></i>レスポンス</span>
      <span><i style="background:var(--_async)"></i>非同期（キュー）</span>
      <span><i style="background:var(--_internal)"></i>内部処理</span>
      <span><i class="ln-next"></i>これから通る線</span>
      <span>線や吹き出しをクリックで通信内容</span>
      <span><span class="fp-kbd">Space</span> 再生/停止 <span class="fp-kbd">←</span><span class="fp-kbd">→</span> 移動 <span class="fp-kbd">I</span> 通信内容</span>
    </div>
  </section>
  <aside class="fp-panel" data-r="panel">
    <div class="fp-card" aria-live="polite" data-r="now" data-fold="now">
      <div class="fp-now-head fp-card-h"><span class="fp-count" data-r="nowCount"></span><span class="fp-chip" data-r="nowKind"></span><span class="fp-via" data-r="nowVia"></span><button class="fp-fold" type="button"><svg viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg></button></div>
      <p class="fp-label" data-r="nowLabel"></p>
      <p class="fp-route" data-r="nowRoute"></p>
      <p class="fp-note" data-r="nowNote"></p>
      <div class="fp-terms" data-r="nowTerms" hidden></div>
      <div class="fp-data" data-r="nowData"></div>
    </div>
    <div class="fp-card" data-r="stepsCard" data-fold="steps"><div class="fp-card-h"><span class="fp-card-t">このフローの流れ</span><button class="fp-fold" type="button"><svg viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg></button></div><p class="fp-summary" data-r="summary"></p><ol class="fp-steps" data-r="steps"></ol></div>
    <div class="fp-card fp-gloss" data-r="gloss" data-fold="gloss" hidden>
      <div class="fp-card-h"><span class="fp-card-t">この図に出てくる仕組み</span><button class="fp-fold" type="button"><svg viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg></button></div>
      <div class="fp-gloss-list" data-r="glossNow"></div>
      <details class="fp-gloss-more" data-r="glossMoreBox"><summary>ほかのフローに出てくる用語</summary><div class="fp-gloss-list" data-r="glossMore"></div></details>
    </div>
  </aside>
</div>`;

function shell(root: ShadowRoot | HTMLElement, theme: Theme) {
  root.replaceChildren();
  const style = document.createElement('style');
  style.textContent = CSS;
  const fp = document.createElement('div');
  fp.className = 'fp';
  fp.dataset.theme = theme;
  root.append(style, fp);
  return fp;
}

/** Show validation problems instead of a broken diagram. */
export function renderIssues(root: ShadowRoot | HTMLElement, issues: Issue[], theme: Theme = 'auto') {
  const fp = shell(root, theme);
  const errors = issues.filter(i => i.level === 'error');
  fp.innerHTML = `<div class="fp-error" role="alert">
    <h3>flow-player: 定義にエラーが ${errors.length} 件あるため描画できません</h3>
    <ul>${errors.map(i => `<li>${esc(i.message)}<br><code>${esc(i.file)}${i.path ? ' › ' + esc(i.path) : ''}</code></li>`).join('')}</ul>
  </div>`;
}

export function renderLoading(root: ShadowRoot | HTMLElement, theme: Theme = 'auto') {
  shell(root, theme).innerHTML = '<div class="fp-loading">読み込み中…</div>';
}

/** Draw a bundle into `root` (a shadow root or any element). The bundle must already be validated. */
export function mount(root: ShadowRoot | HTMLElement, bundle: Bundle, opts: MountOptions = {}): Controller {
  const uid = `fp${++instance}`;
  const fp = shell(root, opts.theme ?? 'auto');
  fp.innerHTML = TEMPLATE(uid);
  const r: Record<string, any> = {};
  fp.querySelectorAll<HTMLElement>('[data-r]').forEach(e => { r[e.dataset.r!] = e; });

  const { system } = bundle;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let showAll = !!opts.showAll;
  let view: View = opts.view === 'sequence' ? 'sequence' : 'architecture';
  let fitMode: Fit = opts.fit === 'all' ? 'all' : 'follow';
  const FULL = new Layout(system);
  let L = FULL;
  /** Narrowest column pitch: a standard-width node plus the smallest gap (wider nodes widen only their own column). */
  const COLW = G.COLW;
  const ICONS: Record<string, IconDef> = { ...(builtinIcons as Record<string, IconDef>), ...(system.icons ?? {}) };
  const NODES = Object.fromEntries(system.nodes.map(n => [n.id, n]));
  const svg = r.svg as SVGSVGElement;
  svg.setAttribute('aria-label', system.name);

  const el = (tag: string, attrs: Record<string, string | number> = {}, parent?: Element) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent?.appendChild(e);
    return e as SVGElement;
  };

  // ---- static drawing ----
  // Lanes and nodes are drawn at the origin and moved with a CSS transform, so switching flows can slide them
  // from one layout to the next.
  const lum = (hex: string) => {
    const c = [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  };
  /** A color readable on both themes, or null. An explicit color is trusted; an icon's brand color must not be near black or white. */
  const tint = (own: string | undefined, ic: IconDef | undefined) =>
    own ? '#' + own : ic?.hex && lum(ic.hex) > .05 && lum(ic.hex) < .8 ? '#' + ic.hex : null;
  const icon = (ic: IconDef, x: number, y: number, size: number, color: string | null, parent: Element) => {
    if (ic.src) return el('image', { href: ic.src, x, y, width: size, height: size }, parent);
    const p = el('path', { d: ic.path ?? '', transform: `translate(${x},${y}) scale(${size / 24})`, 'fill-rule': ic.evenodd ? 'evenodd' : 'nonzero' }, parent);
    p.style.fill = color || 'var(--_fg)';
    return p;
  };
  const laneEls: Record<string, { g: SVGElement; bg: SVGElement }> = {};
  // With groups the boxes say what belongs together, so the columns only place nodes and get no background.
  const useGroups = !!system.groups?.length;
  if (useGroups) r.lanes.setAttribute('display', 'none');
  const GROUPS = Object.fromEntries((system.groups ?? []).map(g => [g.id, g]));
  /** Group ids a node sits in, innermost first. */
  const groupChain = (id: string) => {
    const out: string[] = [];
    for (let g = NODES[id]?.group; g && GROUPS[g] && !out.includes(g); g = GROUPS[g].parent) out.push(g);
    return out;
  };
  let usedNodes = new Set<string>();
  /** Group color as CSS. Near-black (AWS "squid ink") becomes the text color so it reads in both themes. */
  const groupColor = (hex?: string) => !hex ? null : lum(hex) < .05 ? 'var(--_fg)' : '#' + hex;
  const styleGroup = (g: SVGElement, def: { color?: string; style?: string }) => {
    const c = groupColor(def.color);
    if (c) g.style.setProperty('--gc', c);
    if (def.style && def.style !== 'solid') g.classList.add(`grp-${def.style}`);
  };
  function drawGroups(lay: Layout) {
    r.groups.replaceChildren();
    const live = new Set([...usedNodes].flatMap(groupChain));
    lay.groups().forEach(R => {
      const def = GROUPS[R.id];
      const g = el('g', { class: 'grp' }, r.groups);
      g.classList.toggle('off', !live.has(R.id));
      styleGroup(g, def);
      el('rect', { x: R.x, y: R.y, width: R.w, height: R.h, rx: 10 }, g);
      const ic = def.icon ? ICONS[def.icon] : undefined;
      let tx = R.x + 10;
      if (ic) { icon(ic, tx, R.y + 5, 14, null, g).style.fill = 'var(--gc, var(--_muted))'; tx += 19; }
      el('text', { x: tx, y: R.y + 16 }, g).textContent = def.label;
    });
  }
  system.layers.forEach(layer => {
    const g = el('g', { class: 'lane' }, r.lanes);
    const laneW = Math.max(G.NW, ...system.nodes.filter(n => n.layer === layer.id).map(widthOf));
    const bg = el('rect', { class: 'lane-bg', x: -12, y: 12, width: laneW + 24, rx: 12 }, g);
    const ic = layer.icon ? ICONS[layer.icon] : undefined;
    let tx = 0;
    if (ic) {
      const p = icon(ic, 0, 22, 15, tint(layer.color, ic), g);
      if (!tint(layer.color, ic)) p.style.fill = 'var(--_muted)';
      tx = 21;
    }
    el('text', { class: 'lane-title', x: tx, y: 34 }, g).textContent = layer.label;
    laneEls[layer.id] = { g, bg };
  });
  const nodeEls: Record<string, SVGElement> = {};
  system.nodes.forEach(n => {
    const g = el('g', { class: 'node' }, r.nodes);
    const w = widthOf(n);
    el('rect', { class: 'box', x: 0, y: 0, width: w, height: G.NH, rx: 10 }, g);
    const tx = nodeTextX(n);
    const ic = n.icon ? ICONS[n.icon] : undefined;
    if (ic) {
      const color = tint(n.color, ic);
      if (ic.src) icon(ic, 12, 13, 32, null, g);
      else {
        const tile = el('rect', { x: 12, y: 13, width: 32, height: 32, rx: 8 }, g);
        tile.style.fill = color ? `color-mix(in srgb, ${color} 16%, var(--_bg))` : 'var(--_lane)';
        icon(ic, 18, 19, 20, color, g);
      }
    }
    // Each node is as wide as its own text (widthOf), up to a limit; past it, cut short with the whole in a tooltip.
    el('text', { class: 't', x: tx, y: 25 }, g).textContent = fitText(n.label, w - tx - 10, NAME_W);
    if (n.tech) el('text', { class: 's', x: tx, y: 43 }, g).textContent = fitText(n.tech, w - tx - 10, TECH_W);
    el('title', {}, g).textContent = n.tech ? `${n.label}（${n.tech}）` : n.label;
    nodeEls[n.id] = g;
  });

  // ---- glossary ----
  // Explanations live beside the diagram, not in it. Nodes, groups and steps point at terms; the current
  // step card links to them, and clicking a node opens its first term.
  const TERMS = new Map((bundle.glossary ?? []).map(t => [t.id, t]));
  const termEls = new Map<string, HTMLElement>();
  let shownTerm: string | null = null, termAnimation: Animation | null = null;
  const stopTermAnimation = () => { termAnimation?.cancel(); termAnimation = null; };
  const termsOfNode = (id: string) => [...(NODES[id]?.terms ?? []), ...groupChain(id).flatMap(g => GROUPS[g].terms ?? [])];
  const termsOfStep = (s: StepSpec) => [...new Set([...(s.terms ?? []), ...termsOfNode(s.from), ...termsOfNode(s.to)])].filter(t => TERMS.has(t));
  // General knowledge first, then how this system uses it (boxed), then the pitfalls (caution colour),
  // and the sources last, so a reader can jump to the part they need.
  const termBody = (t: TermSpec) => {
    const body = document.createElement('div'); body.className = 'fp-term-body';
    body.innerHTML = section('何か', renderMd(t.about))
      + renderSections(t.body)
      + section(`${system.name} では`, renderMd(t.here), 'fp-sec-here')
      + section('つまずきやすいところ', renderMd(t.pitfalls), 'fp-sec-warn');
    if (t.links?.length || t.checked) {
      const foot = document.createElement('footer'); foot.className = 'fp-term-foot';
      if (t.links?.length) {
        const h = document.createElement('h4'); h.textContent = 'もっと詳しく';
        const ul = document.createElement('ul');
        t.links.forEach(l => {
          const li = document.createElement('li'), a = document.createElement('a');
          a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = l.label;
          li.append(a); ul.append(li);
        });
        foot.append(h, ul);
      }
      if (t.checked) { const c = document.createElement('p'); c.className = 'fp-term-checked'; c.textContent = `出典と突き合わせた日: ${t.checked}`; foot.append(c); }
      body.append(foot);
    }
    return body;
  };
  /** The icon of the first node (or group) that points at a term, so the explanation looks like the box it explains. */
  const termTile = (id: string, size: 'lg' | 'sm' = 'lg') => {
    const t = TERMS.get(id);
    const owner = (t?.icon && ICONS[t.icon] ? t : undefined)
      ?? system.nodes.find(n => n.terms?.includes(id) && n.icon && ICONS[n.icon])
      ?? (system.groups ?? []).find(g => g.terms?.includes(id) && g.icon && ICONS[g.icon]);
    if (!owner?.icon) return null;
    const ic = ICONS[owner.icon], color = tint(owner.color, ic);
    const tile = document.createElement('span'); tile.className = `fp-tile ${size}`;
    if (ic.src) {
      const img = document.createElement('img'); img.src = ic.src; img.alt = '';
      tile.classList.add('img'); tile.append(img);
      return tile;
    }
    tile.style.background = color ? `color-mix(in srgb, ${color} 16%, var(--_bg))` : 'var(--_lane)';
    const svgEl = document.createElementNS(NS, 'svg'); svgEl.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', ic.path ?? '');
    if (ic.evenodd) path.setAttribute('fill-rule', 'evenodd');
    path.style.fill = color || 'var(--_fg)';
    svgEl.append(path); tile.append(svgEl);
    return tile;
  };
  // The list in the panel is an index: name and one-line summary. The explanation itself always opens in
  // the drawer, the same as from a node or a step, so the list keeps its shape and terms can be compared.
  TERMS.forEach((t: TermSpec) => {
    const item = document.createElement('button');
    item.type = 'button'; item.className = 'fp-term'; item.dataset.id = t.id;
    const b = document.createElement('b'); b.textContent = t.title;
    if (t.subtitle) { const sub = document.createElement('small'); sub.textContent = t.subtitle; b.append(sub); }
    const sp = document.createElement('span'); sp.textContent = t.summary;
    const words = document.createElement('span'); words.className = 'fp-term-words';
    words.append(b, sp);
    const tile = termTile(t.id, 'sm');
    item.append(...(tile ? [tile] : []), words);
    item.addEventListener('click', () => openTerm(t.id));
    termEls.set(t.id, item);
  });
  r.gloss.hidden = TERMS.size === 0;
  /** Show one term in a drawer at the side of the window, so the diagram stays where it is. */
  function openTerm(id: string) {
    const t = TERMS.get(id);
    if (!t) return;
    const switching = !r.drawer.hidden && shownTerm !== id;
    const head = document.createElement('div'); head.className = 'fp-drawer-title';
    const tile = termTile(id);
    const words = document.createElement('div');
    const h = document.createElement('h3'); h.textContent = t.title;
    words.append(h);
    if (t.subtitle) { const sub = document.createElement('p'); sub.className = 'fp-drawer-subtitle'; sub.textContent = t.subtitle; words.append(sub); }
    head.append(...(tile ? [tile] : []), words);
    const p = document.createElement('p'); p.className = 'fp-drawer-sum'; p.textContent = t.summary;
    const parts: HTMLElement[] = [head, p];
    if (opts.glossaryHref) {
      const a = document.createElement('a');
      a.className = 'fp-term-page'; a.href = opts.glossaryHref + encodeURIComponent(id); a.textContent = '用語集のページで見る';
      parts.push(a);
    }
    // Re-selecting the same term keeps its text steady. Update other selections immediately,
    // cancelling the previous animation so rapid clicks always show the latest term.
    if (shownTerm !== id) {
      stopTermAnimation();
      r.drawerBody.replaceChildren(...parts, termBody(t));
      if (switching && !reduce.matches) {
        termAnimation = (r.drawerBody as HTMLElement).animate([
          { opacity: 0.25, transform: 'translateX(8px)' },
          { opacity: 1, transform: 'translateX(0)' },
        ], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      shownTerm = id;
    }
    termEls.forEach((el, k) => el.classList.toggle('current', k === id));
    r.drawer.hidden = false;
    r.drawer.scrollTop = 0;
    (r.drawerClose as HTMLElement).focus({ preventScroll: true });
  }
  r.drawerClose.addEventListener('click', () => {
    stopTermAnimation();
    r.drawer.hidden = true;
    termEls.forEach(el => el.classList.remove('current'));
  });
  const nodeTermHook = (g: SVGElement, id: string) => {
    const first = termsOfNode(id).find(t => TERMS.has(t));
    if (!first) return;
    g.classList.add('has-term');
    el('title', {}, g).textContent = `${NODES[id].label}: クリックで「${TERMS.get(first)!.title}」の解説`;
    onAction(g, () => openTerm(first));
  };
  Object.entries(nodeEls).forEach(([id, g]) => nodeTermHook(g, id));

  let vb = { w: 0, h: 0 }, vbRaf = 0, movingTimer = 0;
  // How far the drawing may shrink before the canvas scrolls sideways instead. The architecture view
  // keeps to 75% when that fits, and goes down to 60% only when it would otherwise not fit the canvas
  // (a map with many or wide columns). The sequence view aims for 90% unless the height cap scales it down.
  const updateSvgWidth = () => {
    if (!vb.w) return;
    if (view === 'sequence') {
      const min = `${vb.w * 0.9}px`;
      // Keep the scrollable SVG the same width as the drawing when the height cap applies.
      // Otherwise SVG centers the scaled drawing inside the wider box, leaving blank space on both sides.
      const capped = getComputedStyle(svg).maxHeight.endsWith('px');
      const max = `calc(var(--_maxh) * ${vb.w / vb.h})`;
      svg.style.setProperty('--_maxw', capped ? max : 'none');
      svg.style.setProperty('--_minw', capped ? `min(${min}, ${max})` : min);
      r.fit.hidden = true;
      return;
    }
    const canvasW = (r.canvas as HTMLElement).clientWidth - 12;
    const min = Math.min(vb.w * 0.75, Math.max(vb.w * 0.5, canvasW));
    // max-height shrinks the drawing uniformly. Keeping a wider SVG box would leave empty space on
    // both sides of it, including a long blank tail at the end of the horizontal scrollbar.
    const maxH = parseFloat(getComputedStyle(svg).maxHeight);
    const heightWidth = Number.isFinite(maxH) && maxH > 0 ? vb.w * maxH / vb.h : Infinity;
    const readable = Math.floor(Math.min(min, heightWidth));
    // The fit switch only matters when the readable size overflows; where it already fits, both are the same.
    r.fit.hidden = !(canvasW > 0) || readable <= canvasW;
    // 100% rather than 0 for `all`: the same width, but a transition from it to the readable size starts moving at once.
    svg.style.setProperty('--_minw', fitMode === 'all' ? '100%' : `${readable}px`);
  };
  const setViewBox = (w: number, h: number) => {
    vb = { w, h };
    svg.setAttribute('viewBox', `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
    updateSvgWidth();
  };
  /** Move lanes and nodes to `next`. Nodes and columns it leaves out fade away where they were in the full layout. */
  function applyLayout(next: Layout, animate: boolean) {
    L = next;
    const move = animate && !reduce.matches && vb.w > 0;
    svg.classList.toggle('moving', move);
    clearTimeout(movingTimer);
    if (move) movingTimer = window.setTimeout(() => svg.classList.remove('moving'), 480);
    svg.classList.toggle('instant', !move);
    system.layers.forEach(layer => {
      const i = next.layerIndex(layer.id), { g, bg } = laneEls[layer.id];
      g.classList.toggle('gone', i < 0);
      if (i < 0) return;
      g.style.transform = `translate(${next.layerX(i)}px,0)`;
      bg.setAttribute('height', String(next.H - 24));
    });
    system.nodes.forEach(n => {
      const g = nodeEls[n.id], here = next.has(n.id);
      g.classList.toggle('gone', !here);
      const B = (here ? next : FULL).box(n.id);
      if (here || !g.style.transform) g.style.transform = `translate(${B.x}px,${B.y}px)`;
    });
    drawGroups(next);
    cancelAnimationFrame(vbRaf);
    if (!move) { setViewBox(next.W, next.H); return; }
    const from = { ...vb }, t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 450), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setViewBox(from.w + (next.W - from.w) * e, from.h + (next.H - from.h) * e);
      if (t < 1) vbRaf = requestAnimationFrame(step);
    };
    vbRaf = requestAnimationFrame(step);
  }

  // ---- sequence view ----
  // Participants are the nodes the flow uses, in the order they first take part, as is usual for sequence
  // diagrams: it keeps most arrows short and reads left to right in the order things happen.
  const SQ = { SP: 150, HW: 134, HH: 44, PADL: 34, TOP: 14, GAP: 34, ROW: 42, BOT: 30 } as const;
  // Like the architecture view, the spacing follows the room: rows get just tall enough to fit the height
  // (so the whole diagram is not shrunk to fit and the width left unused), participants spread across the
  // width, and nodes and text grow no more than MAX_NODE_SCALE.
  let seqSp = { sp: SQ.SP as number, hw: SQ.HW as number, row: SQ.ROW as number };
  let seqShape = { n: 0, steps: 0, bandRows: 0 };
  const seqSpacingFor = (n: number, steps: number, bandRows: number) => {
    const width = (r.canvas as HTMLElement).clientWidth - 12;
    const maxH = parseFloat(getComputedStyle(svg).maxHeight);
    if (!(width > 0)) return { sp: SQ.SP, hw: SQ.HW, row: SQ.ROW };
    const room = Number.isFinite(maxH) && maxH > 0 ? maxH : Infinity;
    const fixed = SQ.TOP + bandRows * 22 + SQ.HH + SQ.GAP + SQ.BOT;
    const row = steps > 1 && room < Infinity ? Math.min(56, Math.max(34, (room / MAX_NODE_SCALE - fixed) / (steps - 1))) : SQ.ROW;
    const scale = Math.min(MAX_NODE_SCALE, room / (fixed + Math.max(0, steps - 1) * row));
    const spFor = (hw: number) => n > 1 ? Math.min(360, Math.max(SQ.SP, (width / scale - SQ.PADL - hw - 16) / (n - 1))) : SQ.SP;
    let sp = spFor(SQ.HW);
    const hw = Math.min(180, Math.max(SQ.HW, sp - 44));
    sp = Math.max(hw + 16, spFor(hw));
    return { sp, hw, row };
  };
  interface StepBox { x: number; y: number; w: number; h: number }
  let seq: { paths: (string | null)[]; boxes: StepBox[]; labels: SVGTextElement[]; heads: Record<string, SVGElement>; W: number; H: number } | null = null;
  const textW = (t: string) => [...t].reduce((w, c) => w + (c.charCodeAt(0) > 0x2E7F ? 11.5 : 6.7), 0);
  const fit = (t: string, max: number) => {
    if (textW(t) <= max) return t;
    let out = '';
    for (const c of t) { if (textW(out + c + '…') > max) break; out += c; }
    return out + '…';
  };
  function buildSeq(f: FlowSpec) {
    r.seq.replaceChildren();
    const first = [...new Set(f.steps.flatMap(s => [s.from, s.to]))];
    // With groups, members of a group sit next to each other so the group can be shown as one band:
    // groups and ungrouped nodes are ordered by their first appearance, and the same inside each group.
    const chain = (id: string) => groupChain(id).reverse(); // outermost first
    let ids = first;
    if (useGroups) {
      const fa = new Map(first.map((id, k) => [id, k]));
      type Item = { key: number; id?: string; kids?: Map<string, Item> };
      const root: Item = { key: 0, kids: new Map() };
      first.forEach(id => {
        let at = root;
        for (const g of chain(id)) {
          if (!at.kids!.has('g:' + g)) at.kids!.set('g:' + g, { key: fa.get(id)!, kids: new Map() });
          at = at.kids!.get('g:' + g)!;
        }
        at.kids!.set('n:' + id, { key: fa.get(id)!, id });
      });
      const flat = (it: Item): string[] => it.id ? [it.id] : [...it.kids!.values()].sort((a, b) => a.key - b.key).flatMap(flat);
      ids = flat(root);
    }
    const col = new Map(ids.map((id, k) => [id, k]));
    // One band row per nesting level above the participant boxes.
    const bandRows = useGroups ? Math.max(0, ...ids.map(id => chain(id).length)) : 0;
    seqShape = { n: ids.length, steps: f.steps.length, bandRows };
    seqSp = seqSpacingFor(ids.length, f.steps.length, bandRows);
    const { sp: SP, hw: HW, row: ROW } = seqSp;
    const X = (id: string) => SQ.PADL + col.get(id)! * SP + HW / 2;
    const top = SQ.TOP + bandRows * 22;
    const Y = (i: number) => top + SQ.HH + SQ.GAP + i * ROW;
    const W = SQ.PADL + (ids.length - 1) * SP + HW + 16, H = Y(f.steps.length - 1) + SQ.BOT;
    if (bandRows) {
      // Each group: its label at its level with a thin line spanning its members. No tint behind the
      // lifelines: across a long sequence it reads as noise. Outer groups reach a little further sideways.
      const spans = new Map<string, { a: number; b: number; level: number }>();
      ids.forEach((id, k) => chain(id).forEach((g, level) => {
        const sp = spans.get(g);
        if (sp) sp.b = k; else spans.set(g, { a: k, b: k, level });
      }));
      const height = (g: string): number => 1 + Math.max(0, ...[...spans.keys()].filter(c => GROUPS[c].parent === g).map(height));
      [...spans].sort((x, y) => x[1].level - y[1].level).forEach(([gid, sp]) => {
        const def = GROUPS[gid], pad = 4 + (height(gid) - 1) * 6;
        const x0 = SQ.PADL + sp.a * SP - pad, x1 = SQ.PADL + sp.b * SP + HW + pad, y0 = SQ.TOP + sp.level * 22;
        const g = el('g', { class: 'sq-grp' }, r.seq);
        styleGroup(g, def);
        el('line', { class: 'sq-span', x1: x0, y1: y0 + 18, x2: x1, y2: y0 + 18 }, g);
        const ic = def.icon ? ICONS[def.icon] : undefined;
        let tx = x0 + 8;
        if (ic) { icon(ic, tx, y0 + 3, 12, null, g).style.fill = 'var(--gc, var(--_muted))'; tx += 16; }
        el('text', { x: tx, y: y0 + 13 }, g).textContent = fit(def.label, x1 - tx - 6);
      });
    }
    const heads: Record<string, SVGElement> = {};
    ids.forEach(id => {
      const n = NODES[id], x0 = X(id) - HW / 2;
      el('line', { class: 'life', x1: X(id), y1: top + SQ.HH, x2: X(id), y2: H - 8 }, r.seq);
      const g = el('g', { class: 'node seqhead', transform: `translate(${x0},${top})` }, r.seq);
      el('rect', { class: 'box', x: 0, y: 0, width: HW, height: SQ.HH, rx: 9 }, g);
      const ic = n.icon ? ICONS[n.icon] : undefined;
      let tx = 12;
      if (ic) {
        const color = tint(n.color, ic);
        if (ic.src) icon(ic, 8, 9, 26, null, g);
        else {
          const tile = el('rect', { x: 8, y: 9, width: 26, height: 26, rx: 7 }, g);
          tile.style.fill = color ? `color-mix(in srgb, ${color} 16%, var(--_bg))` : 'var(--_lane)';
          icon(ic, 13, 14, 16, color, g);
        }
        tx = 42;
      }
      // Name, and under it what it is (as on the architecture view): a product name alone may not explain its role.
      const t = el('text', { class: 't', x: tx, y: n.tech ? 21 : 27 }, g);
      t.textContent = fit(n.label, HW - tx - 8);
      if (n.tech) el('text', { class: 's', x: tx, y: 35 }, g).textContent = fit(n.tech, (HW - tx - 8) * 1.05);
      el('title', {}, g).textContent = n.tech ? `${n.label}（${n.tech}）` : n.label;
      heads[id] = g;
      nodeTermHook(g, id);
    });
    const paths: (string | null)[] = [], boxes: StepBox[] = [], labels: SVGTextElement[] = [];
    f.steps.forEach((s, i) => {
      const y = Y(i), xa = X(s.from);
      el('text', { class: 'sq-n', x: 6, y: y + 4 }, r.seq).textContent = String(i + 1);
      let lbl: SVGTextElement;
      const text = s.data ? `${s.label} {…}` : s.label;
      const tag = s.via ? `[${viaText(s)}]` : '', tagW = tag ? textW(tag) * 0.85 + 6 : 0;
      // The tag goes first in smaller, muted type so the label stays the main text.
      const fill = (t: SVGTextElement, max: number) => {
        if (tag) { const v = el('tspan', { class: 'sq-via' }, t); v.textContent = tag + ' '; }
        t.append(fit(text, max - tagW));
      };
      if (s.from === s.to) {
        el('rect', { class: 'act', x: xa - 5, y: y - 12, width: 10, height: 24, rx: 3 }, r.seq);
        const last = col.get(s.from) === ids.length - 1;
        lbl = el('text', { class: 'sq-l', x: last ? xa - 12 : xa + 12, y: y + 4, 'text-anchor': last ? 'end' : 'start' }, r.seq) as SVGTextElement;
        fill(lbl, SP * 1.5);
        paths.push(null);
        boxes.push({ x: xa - 16, y: y - 16, w: 32, h: 32 });
      } else {
        const xb = X(s.to), dir = Math.sign(xb - xa);
        paths.push(`M${xa + dir * 3},${y} L${xb - dir * 3},${y}`);
        boxes.push({ x: Math.min(xa, xb), y: y - 16, w: Math.abs(xb - xa), h: 32 });
        lbl = el('text', { class: 'sq-l', x: (xa + xb) / 2, y: y - 7, 'text-anchor': 'middle' }, r.seq) as SVGTextElement;
        fill(lbl, Math.abs(xb - xa) - 14);
      }
      el('title', {}, lbl).textContent = `STEP ${i + 1}: ${s.label}`;
      onAction(lbl, () => inspectStep(i));
      labels.push(lbl);
    });
    seq = { paths, boxes, labels, heads, W, H };
  }
  /** Draw the current flow in the current view. */
  function refreshView(animate: boolean) {
    const isSeq = view === 'sequence';
    svg.classList.toggle('seqmode', isSeq);
    r.allOpt.hidden = isSeq || !showAllChangesLayout(flow);
    [...r.view.children].forEach((b: Element) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === view)));
    [...r.fit.children].forEach((b: Element) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.f === fitMode)));
    if (isSeq) {
      buildSeq(flow);
      cancelAnimationFrame(vbRaf);
      svg.classList.remove('moving');
      setViewBox(seq!.W, seq!.H);
    } else {
      seq = null;
      r.seq.replaceChildren();
      applyLayout(layoutFor(flow), animate);
    }
  }
  const stepPath = (i: number) => {
    const s = flow.steps[i];
    return seq ? seq.paths[i] ?? '' : s.from === s.to ? '' : L.route(s.from, s.to);
  };
  const stepBox = (i: number): StepBox => {
    if (seq) return seq.boxes[i];
    const B = L.box(flow.steps[i].from);
    return { x: B.x, y: B.y, w: B.w, h: G.NH };
  };

  // ---- data viewer ----
  function renderData(target: HTMLElement, s: StepSpec) {
    target.replaceChildren();
    const d = s.data;
    if (!d) { target.hidden = true; return; }
    target.hidden = false;
    target.style.setProperty('--c', `var(--_${s.type})`);
    if (d.start) { const p = document.createElement('div'); p.className = 'fp-start'; p.textContent = d.start; target.append(p); }
    const keys = Object.keys(d).filter(k => k !== 'start');
    if (!keys.length) return;
    const tabs = document.createElement('div'); tabs.className = 'fp-dtabs'; tabs.setAttribute('role', 'tablist');
    const pre = document.createElement('pre');
    const sel = (k: string) => {
      [...tabs.children].forEach(b => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.k === k)));
      pre.innerHTML = formatData(k, d[k]);
    };
    keys.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-dtab'; b.setAttribute('role', 'tab'); b.dataset.k = k; b.textContent = tabLabel(k);
      b.addEventListener('click', () => { target.dataset.pref = k; sel(k); });
      tabs.append(b);
    });
    target.append(tabs, pre);
    const pref = target.dataset.pref;
    sel(pref && keys.includes(pref) ? pref : (keys.find(k => k !== 'headers') ?? keys[0]));
  }
  function routeText(target: HTMLElement, s: StepSpec) {
    target.replaceChildren();
    const b = (t: string) => { const e = document.createElement('b'); e.textContent = t; return e; };
    // A person's own step is something they do (press a button, run a command), not processing inside a box.
    if (s.from === s.to) target.append(b(NODES[s.from].label), s.via === 'manual' ? ' が操作する' : ' の中で処理');
    else target.append(b(NODES[s.from].label), ' → ', b(NODES[s.to].label));
  }

  // ---- state ----
  const trail = r.trail as SVGPathElement, trailHit = r.trailHit as SVGPathElement;
  const packet = r.packet as SVGGElement, pill = r.pill as SVGGElement, pulse = r.pulse as SVGRectElement;
  const insp = r.insp as HTMLElement, stage = r.stage as HTMLElement;
  let flow: FlowSpec = bundle.flows[0];
  let idx = 0, playing = false, speed = 1, raf = 0, timer = 0, run = 0, pinned = false, animating = false;
  let shownStep: StepSpec | null = null, stepAnimation: Animation | null = null;
  const stopStepAnimation = () => { stepAnimation?.cancel(); stepAnimation = null; };
  const onMotionChange = () => {
    if (reduce.matches) { stopStepAnimation(); stopTermAnimation(); }
  };
  reduce.addEventListener('change', onMotionChange);

  r.tabs.hidden = bundle.flows.length < 2;

  // `hide` uses its own attribute rather than `hidden`, so code that shows a part when it has content (the
  // terms card) cannot bring back a part the page asked to leave out. With the whole side panel gone, the
  // diagram takes the full width.
  function setHide(names: string[]) {
    for (const n of names) if (!(HIDEABLE as readonly string[]).includes(n)) console.warn(`[flow-player] hide: 知らない名前「${n}」は無視します（${HIDEABLE.join(' / ')}）`);
    const parts: Record<(typeof HIDEABLE)[number], HTMLElement> = { now: r.now, steps: r.stepsCard, gloss: r.gloss, legend: r.legend };
    for (const [n, el] of Object.entries(parts)) el.toggleAttribute('data-off', names.includes(n));
    const empty = [r.now, r.stepsCard, r.gloss].every((c: HTMLElement) => c.hasAttribute('data-off') || c.hidden);
    r.panel.toggleAttribute('data-off', empty);
    r.panel.parentElement!.classList.toggle('fp-solo', empty);
  }
  setHide(opts.hide ?? []);

  // Each card in the side panel folds to its header row, so the cards you need stay in view. The state
  // is remembered per browser; storage may be unavailable, which only means it isn't remembered.
  fp.querySelectorAll<HTMLElement>('.fp-panel [data-fold]').forEach(card => {
    const key = `flow-player:fold:${card.dataset.fold}`;
    const btn = card.querySelector<HTMLButtonElement>('.fp-fold')!;
    const head = card.querySelector<HTMLElement>('.fp-card-h')!;
    // A single grid row can animate between zero and the content's natural height, even when the
    // current step or flow changes its length. Keep the original content elements (and their refs).
    const content = document.createElement('div'); content.className = 'fp-card-content';
    const body = document.createElement('div'); body.className = 'fp-card-body';
    body.append(...[...card.children].filter(child => child !== head));
    content.append(body); card.append(content);
    content.id = `${uid}-fold-${card.dataset.fold}`;
    btn.setAttribute('aria-controls', content.id);
    const set = (folded: boolean) => {
      if (folded && card === r.now) stopStepAnimation();
      card.classList.toggle('folded', folded);
      content.inert = folded;
      content.setAttribute('aria-hidden', String(folded));
      btn.setAttribute('aria-expanded', String(!folded));
      btn.setAttribute('aria-label', folded ? '開く' : 'たたむ');
    };
    let folded = false;
    try { folded = localStorage.getItem(key) === '1'; } catch { /* no storage */ }
    set(folded);
    // The whole header row toggles, not only the small button at its end (which stays for the keyboard).
    // A click on something else in the row that does its own thing (a link, another button) is left alone.
    onAction(head, e => {
      const hit = (e.target as Element).closest('a, input, select, button');
      if (hit && hit !== btn) return;
      folded = !folded;
      set(folded);
      try { localStorage.setItem(key, folded ? '1' : '0'); } catch { /* no storage */ }
    });
  });
  bundle.flows.forEach(f => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fp-tab'; b.setAttribute('role', 'tab'); b.textContent = f.title; b.dataset.id = f.id;
    b.addEventListener('click', () => {
      select(f.id);
      opts.onFlowChange?.(f.id);
      // Bring the tabs and the diagram to the top of the window, so the new flow starts in view.
      fp.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'auto' : 'smooth' });
    });
    r.tabs.append(b);
  });

  // Spacing follows the room the diagram has. Without this a wide screen only scales everything up, so
  // nodes grow while the gaps that hold the arrows and their labels stay just as cramped. Instead, nodes
  // grow to at most MAX_NODE_SCALE and the rest of the width goes into the gaps between columns.
  // Rows open up a little with the columns (30% as much), not to fill the height: a flow with few rows would
  // otherwise push its lower nodes far down. Only when the result is taller than the room do rows close
  // up again, and then the columns are set for the scale that height allows.
  const MAX_NODE_SCALE = 1.15;
  const ROW_FOLLOWS = 0.3;
  const spacingFor = (base: Layout) => {
    const width = (r.canvas as HTMLElement).clientWidth - 12;
    const maxH = parseFloat(getComputedStyle(svg).maxHeight);
    if (!(width > 0)) return {};
    const rows = base.maxRow, cols = base.layers.length - 1;
    const room = Number.isFinite(maxH) && maxH > 0 ? maxH : Infinity;
    const clamp = (v: number, lo: number) => Math.min(lo * 2.4, Math.max(lo, v));
    // Gaps take what the columns (each as wide as its widest node) leave; colW is a standard column plus a gap.
    const colsFor = (scale: number) => (cols > 0 ? clamp((width / scale - 2 * G.PX - base.columnsWidth) / cols + G.NW, COLW) : COLW);
    const heightOf = (rowH: number) => G.TOP + rows * rowH + G.NH + G.BOT;
    let colW = colsFor(MAX_NODE_SCALE);
    let rowH = clamp(G.ROWH * (1 + (colW / COLW - 1) * ROW_FOLLOWS), G.ROWH);
    if (rows > 0 && heightOf(rowH) * MAX_NODE_SCALE > room) {
      rowH = clamp((room / MAX_NODE_SCALE - G.TOP - G.NH - G.BOT) / rows, G.ROWH);
      colW = colsFor(Math.min(MAX_NODE_SCALE, room / heightOf(rowH)));
    }
    return { colW, rowH };
  };
  let spacing: { colW?: number; rowH?: number } = {};
  const layoutFor = (f: FlowSpec) => {
    const keep = showAll ? undefined : f.steps.flatMap(s => [s.from, s.to]);
    spacing = spacingFor(new Layout(system, keep));
    return new Layout(system, keep, spacing);
  };
  const showAllChangesLayout = (f: FlowSpec) => {
    const compact = new Layout(system, f.steps.flatMap(s => [s.from, s.to]));
    if (compact.W !== FULL.W || compact.H !== FULL.H) return true;
    return system.nodes.some(n => {
      if (!compact.has(n.id)) return true;
      const a = compact.box(n.id), b = FULL.box(n.id);
      return a.x !== b.x || a.y !== b.y;
    });
  };
  // Lay out again when the room changes enough (window resized, the focus view, the side panel moving).
  let respaceTimer = 0;
  let introUntil = 0;
  const INTRO_DELAY = 500;
  const relayout = (animate: boolean) => {
    if (!flow) return;
    if (view === 'sequence') {
      // The sequence view is redrawn, not slid: its rows and columns all move together.
      const next = seqSpacingFor(seqShape.n, seqShape.steps, seqShape.bandRows);
      if (Math.abs(next.sp - seqSp.sp) <= 6 && Math.abs(next.row - seqSp.row) <= 3) return;
      buildSeq(flow);
      setViewBox(seq!.W, seq!.H);
      if (introPending) show(idx, true, Infinity);
      else if (performance.now() < introUntil && idx === 0) show(idx, true, INTRO_DELAY);
      else show(idx, false);
      return;
    }
    const keep = showAll ? undefined : flow.steps.flatMap(s => [s.from, s.to]);
    const next = spacingFor(new Layout(system, keep));
    const moved = Math.abs((next.colW ?? COLW) - (spacing.colW ?? COLW)) > 6 || Math.abs((next.rowH ?? G.ROWH) - (spacing.rowH ?? G.ROWH)) > 6;
    if (!moved) return;
    applyLayout(layoutFor(flow), animate);
    // Still in the opening moment: replay step 1 once the nodes are in place rather than jumping to its end.
    if (introPending) show(idx, true, Infinity);
    else if (performance.now() < introUntil && idx === 0) show(idx, true, INTRO_DELAY);
    else show(idx, false);
  };
  // A small change (dragging the window's edge) settles first, then the nodes slide. A big jump in width
  // (the focus view opening or closing) is a new view: lay it out at once, without sliding, so the old
  // layout is never shown stretched to the new size with step 1 already playing over it.
  let laidW = 0;
  const respace = () => {
    const w = (r.canvas as HTMLElement).clientWidth;
    const jump = laidW > 0 && w > 0 && Math.abs(w - laidW) / laidW > 0.2;
    if (w > 0) laidW = w;
    clearTimeout(respaceTimer);
    if (jump) { relayout(false); return; }
    respaceTimer = window.setTimeout(() => relayout(true), 150);
  };
  r.all.checked = showAll;
  r.all.addEventListener('change', () => {
    showAll = r.all.checked;
    applyLayout(layoutFor(flow), true);
    show(idx, false);
  });
  r.view.addEventListener('click', (e: Event) => {
    const v = (e.target as HTMLElement).closest<HTMLElement>('[data-v]')?.dataset.v as View | undefined;
    if (!v || v === view) return;
    view = v;
    refreshView(false);
    show(idx, false);
  });

  // Switching grows or shrinks the drawing smoothly, keeping the current step in the middle of the canvas
  // the whole way, so it reads as zooming in on (or out from) where the flow is. Reduced motion switches at once.
  let fitRaf = 0, fitTimer = 0;
  const FIT_MS = 400;
  function setFit(f: Fit) {
    if (f === fitMode) return;
    fitMode = f;
    [...r.fit.children].forEach((b: Element) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.f === fitMode)));
    cancelAnimationFrame(fitRaf); clearTimeout(fitTimer);
    const animate = !reduce.matches && view === 'architecture' && !r.fit.hidden;
    svg.classList.toggle('fitting', animate);
    updateSvgWidth();
    // Back to the readable size: bring the current step into view, wherever the canvas was left.
    const settle = () => { followEnd(true); placeInsp(); };
    if (!animate) { settle(); return; }
    const end = performance.now() + FIT_MS + 50;
    const tick = (now: number) => {
      settle();
      if (now < end) fitRaf = requestAnimationFrame(tick);
    };
    fitRaf = requestAnimationFrame(tick);
    fitTimer = window.setTimeout(() => { svg.classList.remove('fitting'); settle(); }, FIT_MS + 80);
  }
  r.fit.addEventListener('click', (e: Event) => {
    const f = (e.target as HTMLElement).closest<HTMLElement>('[data-f]')?.dataset.f as Fit | undefined;
    if (f) setFit(f);
  });

  function select(id: string) {
    const f = bundle.flows.find(x => x.id === id) ?? bundle.flows[0];
    if (f === flow && r.steps.children.length) return;
    flow = f; playing = false;
    [...r.tabs.children].forEach((t: Element) => t.setAttribute('aria-selected', String((t as HTMLElement).dataset.id === f.id)));
    r.summary.textContent = f.summary ?? '';
    r.summary.hidden = !f.summary;
    r.steps.replaceChildren(); r.progress.replaceChildren();
    f.steps.forEach((s, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--c', `var(--_${s.type})`);
      li.innerHTML = '<button type="button"><span class="fp-num"></span><span><span class="fp-lbl"></span><span class="fp-rt"><span class="fp-via"></span><span></span></span></span></button>';
      li.querySelector('.fp-num')!.textContent = String(i + 1);
      li.querySelector('.fp-lbl')!.textContent = s.label;
      const via = li.querySelector('.fp-rt .fp-via') as HTMLElement;
      via.textContent = viaText(s); via.hidden = !s.via;
      (li.querySelector('.fp-rt')!.lastElementChild as HTMLElement).textContent = s.from === s.to ? `${NODES[s.from].label} ${s.via === 'manual' ? 'が操作' : '内'}` : `${NODES[s.from].label} → ${NODES[s.to].label}`;
      li.querySelector('button')!.addEventListener('click', () => { stopPlayback(); show(i, true); });
      r.steps.append(li);
      const seg = document.createElement('button');
      seg.type = 'button'; seg.className = 'fp-seg'; seg.setAttribute('aria-label', `ステップ ${i + 1}`);
      seg.addEventListener('click', () => { stopPlayback(); show(i, true); });
      r.progress.append(seg);
    });
    const used = new Set(f.steps.flatMap(s => [s.from, s.to]));
    usedNodes = used;
    const inFlow = [...new Set(f.steps.flatMap(termsOfStep))];
    r.glossNow.replaceChildren(...inFlow.map(id => termEls.get(id)!));
    const rest = [...TERMS.keys()].filter(id => !inFlow.includes(id));
    r.glossMore.replaceChildren(...rest.map(id => termEls.get(id)!));
    r.glossMoreBox.hidden = rest.length === 0;
    Object.entries(nodeEls).forEach(([nid, g]) => g.classList.toggle('off', !used.has(nid)));
    refreshView(true);
    startIntro();
  }

  // Play the selected flow once when it first enters view. Until then it waits at step 1. Leaving and
  // returning must not restart a finished/paused flow or override a manually chosen step.
  let inView = false, introPending = false;
  function stopPlayback() {
    introPending = false; introUntil = 0;
    playing = false; clearTimeout(timer);
  }
  function startIntro() {
    if (!inView) { introPending = true; show(0, true, Infinity); return; }
    introPending = false;
    playing = true;
    introUntil = performance.now() + 1500;
    show(0, true, INTRO_DELAY);
  }
  const io = new IntersectionObserver(entries => {
    inView = entries.some(e => e.isIntersecting);
    if (inView && introPending && idx === 0 && !playing) startIntro();
  }, { threshold: 0.35 });
  io.observe(fp);

  function updateUI() {
    const s = flow.steps[idx], n = flow.steps.length;
    const changed = shownStep !== null && shownStep !== s;
    shownStep = s;
    r.now.style.setProperty('--c', `var(--_${s.type})`);
    r.nowCount.textContent = `STEP ${idx + 1} / ${n}`;
    r.nowKind.textContent = KIND[s.type];
    r.nowVia.textContent = viaText(s); r.nowVia.hidden = !s.via;
    r.nowLabel.textContent = s.label;
    routeText(r.nowRoute, s);
    r.nowNote.textContent = s.note ?? '';
    r.nowNote.hidden = !s.note;
    const ts = termsOfStep(s);
    r.nowTerms.replaceChildren();
    r.nowTerms.hidden = ts.length === 0;
    if (ts.length) {
      const lab = document.createElement('span'); lab.className = 'fp-terms-l'; lab.textContent = '解説:';
      r.nowTerms.append(lab, ...ts.map(id => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-term-link';
        b.textContent = TERMS.get(id)!.title;
        b.addEventListener('click', () => openTerm(id));
        return b;
      }));
    }
    renderData(r.nowData, s);
    // Update immediately so fast navigation never queues stale content. Only the new explanation
    // fades/slides in; the fold wrapper keeps its own independent height animation.
    if (changed) {
      stopStepAnimation();
      if (!reduce.matches && !r.now.classList.contains('folded')) {
        const body = r.now.querySelector('.fp-card-body') as HTMLElement;
        stepAnimation = body.animate([
          { opacity: 0.25, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    const lis = [...r.steps.children] as HTMLElement[];
    lis.forEach((li, i) => { li.classList.toggle('past', i < idx); li.classList.toggle('now', i === idx); });
    ([...r.progress.children] as HTMLElement[]).forEach((sg, i) => { sg.classList.toggle('done', i < idx); sg.classList.toggle('now', i === idx); });
    const cur = lis[idx], ol = r.steps as HTMLElement;
    if (cur && (cur.offsetTop < ol.scrollTop || cur.offsetTop + cur.offsetHeight > ol.scrollTop + ol.clientHeight)) {
      ol.scrollTop = cur.offsetTop - ol.clientHeight / 2 + cur.offsetHeight / 2;
    }
    r.prev.disabled = idx === 0;
    r.next.disabled = idx === n - 1;
    updatePlay();
  }
  function updatePlay() {
    const atEnd = idx === flow.steps.length - 1;
    r.playTxt.textContent = playing ? '一時停止' : (atEnd ? 'もう一度' : '再生');
    r.playIco.innerHTML = playing ? '<path d="M3 2h4v12H3zM9 2h4v12H9z"/>' : '<path d="M4 2v12l10-6z"/>';
  }

  /** Steps already shown keep their color; steps still to come are a faint dashed line. Both open on click. */
  function drawHistory(i: number) {
    r.hist.replaceChildren();
    flow.steps.forEach((s, j) => {
      if (s.from === s.to || j === i) return;
      const hg = el('g', { class: `hg ${j < i ? 'past' : 'next'}` }, r.hist);
      const d = stepPath(j);
      const line = el('path', { class: 'hist', d }, hg);
      if (j < i) line.style.stroke = `var(--_${s.type})`;
      if (seq) line.setAttribute('marker-end', `url(#${uid}-ah-${j < i ? s.type : 'muted'})`);
      else r.hist.prepend(hg); // keep upcoming lines under the colored ones
      const hit = el('path', { class: 'hit', d }, hg);
      el('title', {}, hit).textContent = `STEP ${j + 1}: ${s.label}`;
      onAction(hit, () => inspectStep(j));
    });
  }

  /** Writes the step into the pill. Only the via tag, a leading status code and {…} use the monospace font. */
  function fillPill(s: StepSpec) {
    const chars = Array.from(s.label); // code points, so a cut never splits a surrogate pair
    const short = chars.length > 34 ? chars.slice(0, 33).join('') + '…' : s.label;
    const pt = pill.querySelector('text')!;
    pt.replaceChildren();
    const span = (text: string, cls: string) => { el('tspan', { class: cls }, pt).textContent = text; };
    if (s.via) span(`[${viaText(s)}] `, 'code via');
    const status = /^\d{3}(?=[\s（(]|$)/.exec(short)?.[0];
    if (status) span(status, 'code');
    span(short.slice(status?.length ?? 0), 'main');
    if (s.data) span('  {…}', 'code more');
  }

  /** Shortens the label, then the via tag, until the pill fits the diagram. The inspector keeps the full text. */
  function fitPill(t: SVGTextElement, max: number) {
    for (const sel of ['.main', '.via']) {
      const sp = t.querySelector(sel);
      if (!sp) continue;
      const full = Array.from(sp.textContent ?? ''); // code points, so a cut never splits a surrogate pair
      if (t.getComputedTextLength() <= max) return;
      // Binary search for the longest prefix that fits: via tags have no length limit, and each measurement is synchronous.
      const cut = (n: number) => { sp.textContent = full.slice(0, n).join('').trimEnd() + '…'; return t.getComputedTextLength() <= max; };
      let lo = 0, hi = full.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cut(mid)) lo = mid; else hi = mid - 1; }
      cut(lo);
      // A cut via tag already ends in "…"; a label cut down to "…" would only print it twice.
      const main = t.querySelector('.main');
      if (sel === '.via' && main?.textContent === '…') main.textContent = '';
    }
  }

  let pillAt: { x: number; y: number } | null = null;
  /** Puts the pill above (x, y), then lifts it past any node it would cover so node names stay readable. */
  function placePill(x: number, y: number) {
    pillAt = { x, y };
    const t = pill.querySelector('text') as SVGTextElement, rect = pill.querySelector('rect')!;
    const PAD = 10, H = 26, GAP = 6;
    fitPill(t, L.W - 8 - PAD * 2);
    const w = t.getComputedTextLength() + PAD * 2;
    const px = Math.max(4, Math.min(L.W - w - 4, x - w / 2));
    const boxes = system.nodes.filter(n => L.has(n.id)).map(n => L.box(n.id));
    const hit = (py: number) => boxes.find(B => px < B.x + B.w + GAP && px + w > B.x - GAP && py < B.y + G.NH + GAP && py + H > B.y - GAP);
    const clear = (py: number, dir: -1 | 1) => {
      for (let k = 0, B = hit(py); B && k < boxes.length; k++, B = hit(py)) py = dir < 0 ? B.y - GAP - H : B.y + G.NH + GAP;
      return py;
    };
    let py = clear(y - H - 8, -1);
    if (py < 4) py = clear(y + 8, 1); // no room above: go below the line instead
    py = Math.max(4, Math.min(L.H - H - 4, py));
    rect.setAttribute('x', String(px)); rect.setAttribute('y', String(py)); rect.setAttribute('width', String(w));
    t.setAttribute('x', String(px + PAD)); t.setAttribute('y', String(py + 17.5));
  }
  // Pages may load the body font late (font-display: swap); the pill was measured with the fallback, so measure it again.
  const onFonts = () => {
    if (!pillAt || seq || pill.getAttribute('visibility') !== 'visible') return;
    fillPill(flow.steps[idx]);
    placePill(pillAt.x, pillAt.y);
    placeInsp();
  };
  document.fonts?.addEventListener('loadingdone', onFonts);

  // ---- inspector ----
  function openInsp() {
    const s = flow.steps[idx];
    insp.style.setProperty('--c', `var(--_${s.type})`);
    r.inspCount.textContent = `STEP ${idx + 1} / ${flow.steps.length}`;
    r.inspKind.textContent = KIND[s.type];
    r.inspVia.textContent = viaText(s); r.inspVia.hidden = !s.via;
    routeText(r.inspRoute, s);
    renderData(r.inspData, s);
    if (!s.data) { r.inspData.hidden = false; r.inspData.textContent = 'このステップには通信内容が書かれていません。'; }
    insp.hidden = false;
    placeInsp();
  }
  function placeInsp() {
    if (insp.hidden) return;
    const anchor = seq ? seq.labels[idx] : pill.querySelector('rect')!;
    const st = stage.getBoundingClientRect(), pr = anchor.getBoundingClientRect();
    const w = Math.min(420, st.width - 16);
    insp.style.width = w + 'px';
    const h = insp.offsetHeight;
    const left = Math.max(8, Math.min(st.width - w - 8, pr.left + pr.width / 2 - st.left - w / 2));
    const below = pr.bottom - st.top + 8, above = pr.top - st.top - 8 - h;
    insp.style.left = left + 'px';
    insp.style.top = ((below + h <= st.height - 8 || above < 8) ? below : above) + 'px';
  }
  function setPinned(v: boolean) { pinned = v; r.auto.checked = v; }
  function inspectStep(i: number) { stopPlayback(); setPinned(true); show(i, false); }
  [pill, packet, trailHit].forEach(e => onAction(e, () => inspectStep(idx)));
  r.inspClose.addEventListener('click', () => { setPinned(false); insp.hidden = true; });
  r.auto.addEventListener('change', () => {
    pinned = r.auto.checked;
    if (pinned && !animating) openInsp(); else if (!pinned) insp.hidden = true;
  });
  r.canvas.addEventListener('scroll', placeInsp, { passive: true });
  const onResize = () => { updateSvgWidth(); respace(); followEnd(); placeInsp(); };
  const ro = new ResizeObserver(onResize);
  ro.observe(stage);
  ro.observe(r.canvas as HTMLElement); // the canvas narrows with the page even when the drawing inside does not
  // A viewport-height change can raise max-height without resizing either observed box: the cached
  // SVG minimum width still holds the drawing at its old size. Refresh it even when no box changed.
  window.addEventListener('resize', onResize);

  // ---- playback ----
  // Keep the moving step in view when the drawing is wider than the canvas: the sequence view always, the
  // architecture view while it is at its readable size (fit `follow`). With fit `all` nothing overflows.
  function followPoint(x: number, y: number, center = false) {
    const c = r.canvas as HTMLElement;
    if (c.scrollWidth <= c.clientWidth) return;
    // Use the rendered SVG transform: max-height can letterbox the drawing inside its element.
    const m = svg.getScreenCTM();
    if (!m) return;
    const px = x * m.a + y * m.c + m.e - c.getBoundingClientRect().left - c.clientLeft;
    if (center) { c.scrollTo({ left: c.scrollLeft + px - c.clientWidth / 2, behavior: 'instant' }); return; }
    // Leave room for the arrowhead and the box it arrives at: half a participant's header in the sequence
    // view, a whole node in the architecture view (the arrow ends at the node's near edge). Only move near
    // an edge, so short arrows already in view do not make the canvas drift on every step.
    const room = seq ? seqSp.hw : G.NW;
    const pad = Math.min(c.clientWidth / 3, room * Math.abs(m.a) / (seq ? 2 : 1) + 16);
    const shift = px < pad ? px - pad : px > c.clientWidth - pad ? px - (c.clientWidth - pad) : 0;
    if (shift) c.scrollTo({ left: c.scrollLeft + shift, behavior: 'instant' });
  }

  /** Bring a whole architecture node into view (centered when asked, or when it is wider than the canvas). */
  function followBox(B: { x: number; w: number }, center: boolean) {
    const c = r.canvas as HTMLElement;
    if (c.scrollWidth <= c.clientWidth) return;
    const m = svg.getScreenCTM();
    if (!m) return;
    const off = m.e - c.getBoundingClientRect().left - c.clientLeft;
    const a = B.x * m.a + off, b = (B.x + B.w) * m.a + off, gap = 16;
    let shift = 0;
    if (center || b - a + 2 * gap > c.clientWidth) shift = (a + b) / 2 - c.clientWidth / 2;
    else if (a < gap) shift = a - gap;
    else if (b > c.clientWidth - gap) shift = b - (c.clientWidth - gap);
    if (shift) c.scrollTo({ left: c.scrollLeft + shift, behavior: 'instant' });
  }

  /** Where the moving packet (or a pulsing box) is now, so a fit change mid-step keeps that in view. */
  let tip: { x: number; y: number } | null = null;
  const followTip = (x: number, y: number) => { tip = { x, y }; followPoint(x, y); };

  function followEnd(center = false) {
    if (!flow) return;
    // While a step is moving, follow where it is now, not where it will arrive: playback follows the packet
    // each frame, and pulling the canvas to the destination would push the packet out of view. Resizes leave
    // it to playback; a fit change (center) centers the packet.
    if (animating) { if (center && tip) followPoint(tip.x, tip.y, true); return; }
    // Arrived (or scaled after arriving): the whole destination node in the architecture view, which can be
    // wider than the room left beside the arrowhead; the arrowhead's end in the sequence view.
    const s = flow.steps[idx];
    if (!seq) { const B = L.box(s.to); followBox({ x: B.x, w: B.w }, center); return; }
    if (s.from === s.to || !trail.getAttribute('d')) {
      const B = stepBox(idx);
      followPoint(B.x + B.w / 2, B.y + B.h / 2, center);
    } else {
      const p = trail.getPointAtLength(trail.getTotalLength());
      followPoint(p.x, p.y, center);
    }
  }

  function show(i: number, animate: boolean, delay = 0) {
    cancelAnimationFrame(raf); clearTimeout(timer);
    const my = ++run;
    idx = i;
    const s = flow.steps[i];
    svg.style.setProperty('--c', `var(--_${s.type})`);
    insp.hidden = true;
    updateUI();
    drawHistory(i);
    [nodeEls, seq?.heads ?? {}].forEach(m => Object.entries(m).forEach(([nid, g]) => {
      g.classList.toggle('from', nid === s.from && s.from !== s.to);
      g.classList.toggle('to', nid === s.to);
    }));
    seq?.labels.forEach((t, j) => { t.classList.toggle('now', j === i); t.classList.toggle('past', j < i); });
    fillPill(s);
    pillAt = null;
    // In the sequence view every step already carries its label, so the floating pill would only cover them.
    pill.setAttribute('visibility', seq ? 'hidden' : 'visible');
    const place = (x: number, y: number) => { if (!seq) placePill(x, y); };
    const dur = 1150 / speed;
    let frame: (t: number) => void;

    if (s.from === s.to) {
      trail.setAttribute('d', ''); trailHit.setAttribute('d', ''); trail.removeAttribute('marker-end');
      packet.setAttribute('visibility', 'hidden');
      const B = stepBox(i);
      place(B.x + B.w / 2, B.y - 2);
      frame = t => {
        followTip(B.x + B.w / 2, B.y + B.h / 2);
        const ph = (t * 2) % 1, k = t >= 1 ? 0 : ph * 14;
        pulse.setAttribute('x', String(B.x - k)); pulse.setAttribute('y', String(B.y - k));
        pulse.setAttribute('width', String(B.w + 2 * k)); pulse.setAttribute('height', String(B.h + 2 * k));
        pulse.setAttribute('opacity', String(t >= 1 ? 0 : 1 - ph));
        pulse.setAttribute('visibility', t >= 1 ? 'hidden' : 'visible');
      };
    } else {
      pulse.setAttribute('visibility', 'hidden');
      const d = stepPath(i);
      trail.setAttribute('d', d); trailHit.setAttribute('d', d);
      trail.removeAttribute('marker-end');
      const len = trail.getTotalLength();
      // The pill stays at the middle of the line: text that rides along with the packet is hard to read.
      const mid = trail.getPointAtLength(len / 2);
      place(mid.x, mid.y);
      trail.style.strokeDasharray = `${len} ${len}`;
      r.pkDot.style.display = s.type === 'async' ? 'none' : '';
      r.pkSq.style.display = s.type === 'async' ? '' : 'none';
      frame = t => {
        trail.style.strokeDashoffset = String(len * (1 - t));
        const p = trail.getPointAtLength(len * t);
        packet.setAttribute('transform', `translate(${p.x},${p.y})`);
        packet.setAttribute('visibility', t >= 1 ? 'hidden' : 'visible');
        followTip(p.x, p.y);
        if (t >= 1) trail.setAttribute('marker-end', `url(#${uid}-arrow)`);
      };
    }

    const arrive = () => {
      animating = false;
      followEnd();
      if (pinned) openInsp();
      if (!playing || my !== run) return;
      timer = window.setTimeout(() => {
        if (my !== run) return;
        if (idx < flow.steps.length - 1) show(idx + 1, true);
        else { playing = false; updatePlay(); }
      }, (pinned ? 2600 : 1500) / speed);
    };
    if (!animate || reduce.matches) { frame(1); arrive(); return; }
    animating = true;
    const t0 = performance.now() + delay;
    frame(0);
    if (delay === Infinity) return; // waiting for startIntro()
    const ease = (t: number) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const tick = (now: number) => {
      if (my !== run) return;
      if (now < t0) { raf = requestAnimationFrame(tick); return; }
      const t = Math.min(1, (now - t0) / dur);
      frame(t >= 1 ? 1 : ease(t));
      if (t < 1) raf = requestAnimationFrame(tick); else arrive();
    };
    raf = requestAnimationFrame(tick);
  }

  function togglePlay() {
    if (playing) { stopPlayback(); updatePlay(); return; }
    introPending = false; introUntil = 0;
    playing = true;
    show(idx === flow.steps.length - 1 ? 0 : idx, true);
  }
  r.play.addEventListener('click', togglePlay);
  r.prev.addEventListener('click', () => { stopPlayback(); if (idx > 0) show(idx - 1, true); });
  r.next.addEventListener('click', () => { stopPlayback(); if (idx < flow.steps.length - 1) show(idx + 1, true); });
  r.speed.addEventListener('change', () => { speed = Number(r.speed.value); });

  // Keys only act on the player that has focus, so several players can share a page.
  const onKey = (e: KeyboardEvent) => {
    const t = e.composedPath()[0] as HTMLElement;
    if (t.closest?.('select, input, textarea, summary')) return;
    if (e.key === ' ' && !(t instanceof HTMLButtonElement)) { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); r.next.click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); r.prev.click(); }
    else if (e.key === 'Escape' && !r.drawer.hidden) r.drawerClose.click();
    else if (e.key === 'Escape' && !insp.hidden) r.inspClose.click();
    else if (e.key === 'i' || e.key === 'I') r.auto.click();
  };
  opts.keyTarget?.addEventListener('keydown', onKey);

  flow = null as unknown as FlowSpec;
  select(opts.flow ?? bundle.flows[0].id);

  return {
    select,
    showStep(i: number) {
      if (!Number.isInteger(i) || i < 0 || i >= flow.steps.length) return;
      // A link from the page decides what is shown; the opening play of step 1 must not take over.
      stopPlayback();
      show(i, true);
    },
    setView(v: View) { if (v !== view) { view = v; refreshView(false); show(idx, false); } },
    setFit,
    setTheme(theme) { fp.dataset.theme = theme; },
    setHide,
    destroy() {
      stopPlayback(); ++run;
      cancelAnimationFrame(raf); cancelAnimationFrame(vbRaf); cancelAnimationFrame(fitRaf); clearTimeout(fitTimer);
      clearTimeout(respaceTimer); clearTimeout(movingTimer);
      stopStepAnimation();
      stopTermAnimation();
      reduce.removeEventListener('change', onMotionChange);
      window.removeEventListener('resize', onResize);
      ro.disconnect();
      io.disconnect();
      opts.keyTarget?.removeEventListener('keydown', onKey);
      document.fonts?.removeEventListener('loadingdone', onFonts);
      root.replaceChildren();
    },
  };
}
