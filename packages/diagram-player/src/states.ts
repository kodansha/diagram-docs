import { esc, rich } from './core/text.js';
import { fetchJSON } from './core/fetch-json.js';
import { textWidth } from './core/geometry.js';
import { STATES_LABELS, STATES_STATE_FIELDS, STATES_TRANSITION_FIELDS, type StateFieldDef, type StateSpec, type StatesLabels, type StatesSpec, type StateTransition, type TermSpec } from './core/types.js';
import { validateStates } from './core/validate.js';

/**
 * <states-player src="flows/domain-states.json" theme="auto" glossary-href="glossary.html#term-">
 *
 * Draws a state machine and plays scenarios through it. Each step lights the arrow taken and the state
 * reached, and the card below says when it happens, what is done on the way (notices, operation log), and
 * what the screen, the scheduled job and people do in the state reached. A transition back to the same
 * state is a loop above it: a run that changed nothing worth a new state, which is often the point
 * (waiting, retrying, telling someone once). States and arrows can be clicked on their own.
 *
 *   src            the states JSON (kind: "states").
 *   theme          auto | light | dark.
 *   glossary-href  prefix for term links, e.g. "glossary.html#term-".
 */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

const LIGHT = `--_bg:#FFFFFF; --_line:#D3D8DF; --_fg:#0F172A; --_fg2:#3F4B5C; --_muted:#6B7789; --_accent:#2563EB;
  --_wait:#D97706; --_progress:#2563EB; --_ok:#059669; --_error:#DC2626; color-scheme:light;`;
const DARK = `--_bg:#161B22; --_line:#343C46; --_fg:#E6EAF0; --_fg2:#C2C9D1; --_muted:#8C96A1; --_accent:#6EA0FF;
  --_wait:#FBBF24; --_progress:#6EA0FF; --_ok:#34D399; --_error:#F87171; color-scheme:dark;`;

const LABEL_FONT = { size: 13.5, weight: 600 } as const;

const CSS = `
:host{display:block}
.sp{${LIGHT} font:inherit; font-size:14px; line-height:1.6; color:var(--_fg2); display:grid; gap:12px; container-type:inline-size}
@media (prefers-color-scheme: dark){ .sp[data-theme="auto"]{${DARK}} }
.sp[data-theme="dark"]{${DARK}}
code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace; font-size:.88em; padding:0 4px; border-radius:4px; background:color-mix(in srgb,var(--_fg) 6%,transparent)}
button{font:inherit}
button:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--_accent); outline-offset:2px}
.head{display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px}
.title{margin:0; font-size:15px; font-weight:600; color:var(--_fg)}
.sum{margin:0; color:var(--_muted); font-size:13px}
.chips{display:flex; flex-wrap:wrap; gap:6px; align-items:center}
.chips-k{font-size:12.5px; color:var(--_muted); margin-right:4px}
.chip{font-size:13px; padding:3px 11px; border-radius:999px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg2); cursor:pointer}
.chip:hover{border-color:var(--_accent); color:var(--_accent)}
.chip[aria-pressed="true"]{background:var(--_accent); border-color:var(--_accent); color:#fff}
.stage{overflow-x:auto; border-radius:10px; background:var(--_bg); border:1px solid color-mix(in srgb,var(--_line) 70%,transparent)}
svg{display:block; margin:0 auto; max-width:100%; height:auto; font-family:inherit}
.st rect{fill:var(--_bg); stroke:color-mix(in srgb,var(--t) 45%,var(--_line)); stroke-width:1.5; transition:fill .25s, stroke .25s, stroke-width .25s}
.st .dot{fill:var(--t)}
.st text{fill:var(--_fg); font-size:${LABEL_FONT.size}px; font-weight:${LABEL_FONT.weight}; direction:ltr}
.st{cursor:pointer; outline:none}
.st.now rect{fill:color-mix(in srgb,var(--t) 13%,var(--_bg)); stroke:var(--t); stroke-width:2.5}
.st.seen rect{stroke:color-mix(in srgb,var(--t) 70%,var(--_line))}
.st.pick rect{stroke:var(--_accent); stroke-dasharray:4 3}
.ed{cursor:pointer}
.ed path.line{fill:none; stroke:var(--_line); stroke-width:1.6; transition:stroke .25s}
.ed path.hit{fill:none; stroke:transparent; stroke-width:14}
.ed text,.loop-label,.start text{paint-order:stroke; stroke:var(--_bg); stroke-width:5px; stroke-linejoin:round}
.ed text{fill:var(--_muted); font-size:11.5px}
.ed.now path.line{stroke:var(--_accent); stroke-width:2.4}
.ed.now text{fill:var(--_accent); font-weight:600}
.ed.done path.line{stroke:color-mix(in srgb,var(--_accent) 40%,var(--_line))}
.ed.pick path.line{stroke:var(--_accent); stroke-dasharray:4 3}
.ed.person path.line{stroke-dasharray:6 4}
.legend{display:flex; flex-wrap:wrap; gap:4px 16px; margin:0; padding:6px 12px 8px; font-size:12px; color:var(--_muted)}
.lg{display:inline-block; width:24px; margin-right:6px; vertical-align:middle; border-top:1.6px solid var(--_fg2)}
.lg.person{border-top-style:dashed}
.loop-label{fill:var(--_accent); font-size:11.5px; font-weight:600}
.start circle{fill:var(--_fg2)} .start path{fill:none; stroke:var(--_fg2); stroke-width:1.6} .start text{fill:var(--_muted); font-size:11.5px}
.bar{display:flex; flex-wrap:wrap; align-items:center; gap:8px}
.ctl{display:flex; gap:4px}
.btn{min-width:34px; height:30px; padding:0 10px; border-radius:8px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg2); cursor:pointer; font-size:13px}
.btn:hover{border-color:var(--_accent); color:var(--_accent)}
.btn.play{background:var(--_fg); border-color:var(--_fg); color:var(--_bg); font-weight:600}
.steps{display:flex; flex-wrap:wrap; gap:4px; list-style:none; margin:0; padding:0}
.step{display:flex; align-items:center; gap:6px; font-size:12.5px; padding:2px 9px 2px 3px; border-radius:999px; border:1px solid transparent; background:transparent; color:var(--_muted); cursor:pointer}
.step .n{width:18px; height:18px; border-radius:50%; display:grid; place-items:center; font-size:11px; border:1px solid var(--_line); background:var(--_bg)}
.step.done{color:var(--_fg2)}
.step.now{border-color:color-mix(in srgb,var(--_accent) 45%,transparent); background:color-mix(in srgb,var(--_accent) 8%,transparent); color:var(--_fg); font-weight:600}
.step.now .n{background:var(--_accent); border-color:var(--_accent); color:#fff}
.card{display:grid; gap:10px; padding:14px 16px; border-radius:10px; background:var(--_bg); border:1px solid var(--_line)}
.card h4{margin:0; font-size:15px; color:var(--_fg)}
.card .route{margin:-6px 0 0; font-size:12.5px; color:var(--_muted)}
.card dl{display:grid; grid-template-columns:max-content minmax(0,1fr); gap:4px 14px; margin:0; font-size:13.5px}
.card dt{color:var(--_muted)}
.card dd{margin:0}
.card ul{margin:0; padding-left:1.2em}
.card li+li{margin-top:2px}
.state-box{display:grid; gap:6px; padding-top:10px; border-top:1px solid var(--_line)}
.state-box:first-child{padding-top:0; border-top:0}
.state-name{display:flex; align-items:center; gap:8px; margin:0; font-weight:600; color:var(--_fg)}
.state-name i{width:10px; height:10px; border-radius:50%; background:var(--t)}
.terms{display:flex; flex-wrap:wrap; gap:4px 12px}
.terms a{color:var(--_accent); font-size:12.5px; text-decoration:none}
.terms a:hover{text-decoration:underline}
.issues{color:var(--_error); font-size:13px}
:host{outline:none}
:host(:focus-visible:not([data-pointer])) .sp{outline:2px solid var(--_accent); outline-offset:6px; border-radius:6px}
.keys{margin-left:auto; font-size:12px; color:var(--_muted)}
.keys kbd{font-family:inherit; font-size:11px; padding:0 5px; border:1px solid var(--_line); border-bottom-width:2px; border-radius:4px; background:var(--_bg)}
@media (hover: none){ .keys{display:none} }

@container (max-width: 560px){ .card dl{grid-template-columns:minmax(0,1fr); gap:0} .card dd{margin-bottom:6px} }
/* On a narrow screen, keep the diagram readable and let it scroll sideways instead of shrinking it. */
@container (max-width: 640px){ svg{max-width:none; margin:0} }
`;

const G = { COL_GAP: 102, ROWH: 140, MIN_BW: 160, BH: 50, PADL: 92, PADR: 116, TOP: 76, BOT: 22,
  DOT_X: 18, DOT_R: 5, DOT_GAP: 11, LABEL_OFFSET_X: 8, LABEL_PAD: 14 } as const;
const TONE: Record<StateSpec['tone'], string> = { wait: 'var(--_wait)', progress: 'var(--_progress)', ok: 'var(--_ok)', error: 'var(--_error)' };

type Pt = { x: number; y: number };
type StateBox = Pt & { w: number; cx: number; cy: number };

export class StatesPlayerElement extends Base {
  static observedAttributes = ['src', 'theme'];
  #spec: StatesSpec | null = null;
  #boxes = new Map<string, StateBox>();
  #loadSeq = 0;
  #terms = new Map<string, TermSpec>();
  #scenario = 0;
  #step = 0;
  #timer = 0;
  #playing = false;
  #io: IntersectionObserver | null = null;
  #seen = false;

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    // Focusable, so that after a click on the diagram ← → step through it and Space plays or stops.
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.addEventListener('keydown', this.#onKey);
    // The focus ring is for reaching the diagram with Tab; after a click it would only frame the whole thing.
    this.addEventListener('pointerdown', this.#onPointer);
    this.addEventListener('blur', this.#onBlur);
    this.#load();
  }
  disconnectedCallback() { ++this.#loadSeq; clearTimeout(this.#timer); this.#io?.disconnect(); this.removeEventListener('keydown', this.#onKey); this.removeEventListener('pointerdown', this.#onPointer); this.removeEventListener('blur', this.#onBlur); }
  #onPointer = () => this.toggleAttribute('data-pointer', true);
  #onBlur = () => this.removeAttribute('data-pointer');
  #onKey = (e: KeyboardEvent) => {
    if (!this.#spec || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.#stop();
      this.#go(this.#step + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === ' ') {
      // Space on a button (or a state / arrow) presses it instead.
      const inner = e.composedPath()[0] as Element;
      if (inner instanceof HTMLButtonElement || inner?.getAttribute?.('role') === 'button') return;
      e.preventDefault();
      if (this.#playing) this.#stop(); else this.#play();
    }
  };
  attributeChangedCallback(name: string, old: string | null, val: string | null) {
    if (!this.isConnected || !this.shadowRoot || old === val) return;
    if (name === 'src') this.#load();
    else this.shadowRoot.querySelector('.sp')?.setAttribute('data-theme', val ?? 'auto');
  }

  async #load() {
    const seq = ++this.#loadSeq;
    const current = () => seq === this.#loadSeq && this.isConnected;
    const src = this.getAttribute('src');
    const sr = this.shadowRoot!;
    if (!src) return;
    const fail = (msg: string) => { sr.innerHTML = `<style>${CSS}</style><div class="sp"><p class="issues">${msg}</p></div>`; };
    try {
      const url = new URL(src, document.baseURI);
      const spec = await fetchJSON(url.href) as StatesSpec;
      if (!current()) return;
      const terms = new Map<string, TermSpec>();
      if (spec.glossary) {
        try {
          const g = await fetchJSON(new URL(spec.glossary, url).href) as { terms?: TermSpec[] };
          for (const t of g.terms ?? []) terms.set(t.id, t);
        } catch { /* draw without term links */ }
      }
      if (!current()) return;
      const issues = validateStates(spec, terms.size ? new Set(terms.keys()) : null, src).filter(i => i.level === 'error');
      if (issues.length) { fail(issues.map(i => esc(`${i.path}: ${i.message}`)).join('<br>')); return; }
      this.#spec = spec;
      this.#terms = terms;
      this.#layoutBoxes(spec.states, this.#measureLabels(spec.states));
      this.#render();
    } catch (e) {
      if (!current()) return;
      fail(esc(`${src} を読めません: ${(e as Error).message}`));
    }
  }

  // ---- drawing ----
  #measureLabels(states: StateSpec[]): number[] {
    const doc = this.ownerDocument;
    const ctx = doc.createElement('canvas').getContext('2d');
    const font = `${LABEL_FONT.weight} ${LABEL_FONT.size}px ${getComputedStyle(this).fontFamily}`;
    if (ctx) {
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.direction = 'ltr';
    }
    const sample = states.map(s => s.label).join('');
    // Allow room for a web font still loading without blocking the diagram on the font request.
    const estimate = !ctx || (doc.fonts && !doc.fonts.check(font, sample));
    return states.map(s => {
      const text = ctx?.measureText(s.label);
      const fallback = estimate ? textWidth(s.label, { latin: LABEL_FONT.size, cjk: LABEL_FONT.size }) : 0;
      return Math.max((text?.width ?? 0) / 2, text?.actualBoundingBoxLeft ?? 0, text?.actualBoundingBoxRight ?? 0, fallback / 2);
    });
  }
  #layoutBoxes(states: StateSpec[], labels: number[]) {
    const labelMargin = Math.max(G.DOT_X + G.DOT_R + G.DOT_GAP - G.LABEL_OFFSET_X, G.LABEL_PAD + G.LABEL_OFFSET_X);
    const widths = labels.map(halfWidth => Math.max(G.MIN_BW, Math.ceil(2 * (halfWidth + labelMargin))));
    const columns = new Map<number, number>();
    states.forEach(({ pos }, i) => columns.set(pos.col, Math.max(columns.get(pos.col) ?? G.MIN_BW, widths[i])));
    const centers = new Map<number, number>();
    let extra = 0;
    // Keep the existing space for empty columns and widen only the columns that need it.
    for (const [col, width] of [...columns].sort(([a], [b]) => a - b)) {
      centers.set(col, G.PADL + col * (G.MIN_BW + G.COL_GAP) + extra + width / 2);
      extra += width - G.MIN_BW;
    }
    this.#boxes = new Map(states.map(({ id, pos }, i) => {
      const w = widths[i], cx = centers.get(pos.col)!, y = G.TOP + pos.row * G.ROWH;
      return [id, { x: cx - w / 2, y, w, cx, cy: y + G.BH / 2 }];
    }));
  }
  /** Where a ray from the box centre in direction d leaves the box (plus a small gap). */
  #edgeOf(c: StateBox, dx: number, dy: number, gap = 5): Pt {
    const t = Math.min(dx ? (c.w / 2 + gap) / Math.abs(dx) : Infinity, dy ? (G.BH / 2 + gap) / Math.abs(dy) : Infinity);
    return { x: c.cx + dx * t, y: c.cy + dy * t };
  }

  #svg(): string {
    const spec = this.#spec!;
    const boxes = [...this.#boxes.values()];
    const W = Math.max(...boxes.map(b => b.x + b.w)) + G.PADR;
    const H = Math.max(...boxes.map(b => b.y)) + G.BH + G.BOT;
    const pairs = new Set(spec.transitions.filter(t => t.from !== t.to).map(t => `${t.from}>${t.to}`));
    const parts: string[] = [];
    parts.push(`<defs>
      <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--_line)"/></marker>
      <marker id="ah-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--_accent)"/></marker>
      <marker id="ah-start" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--_fg2)"/></marker>
    </defs>`);

    // How the first state is entered.
    const first = this.#boxes.get(spec.start.to)!;
    parts.push(`<g class="start"><circle cx="${first.x - 66}" cy="${first.cy}" r="5"/><path d="M${first.x - 60},${first.cy} L${first.x - 6},${first.cy}" marker-end="url(#ah-start)"/><text x="${first.x - 34}" y="${first.cy - 9}" text-anchor="middle">${esc(spec.start.label)}</text></g>`);

    // Arrows between different states; a pair that goes both ways is drawn as two parallel arrows.
    for (const t of spec.transitions) {
      if (t.from === t.to) continue;
      const a = this.#boxes.get(t.from)!, b = this.#boxes.get(t.to)!;
      let dx = b.cx - a.cx, dy = b.cy - a.cy;
      const len = Math.hypot(dx, dy); dx /= len; dy /= len;
      const n = { x: -dy, y: dx };
      const off = pairs.has(`${t.to}>${t.from}`) ? 10 : 0;
      const p = this.#edgeOf(a, dx, dy), q = this.#edgeOf(b, -dx, -dy, 7);
      const P = { x: p.x + n.x * off, y: p.y + n.y * off }, Q = { x: q.x + n.x * off, y: q.y + n.y * off };
      const mid = { x: (P.x + Q.x) / 2 + n.x * 12, y: (P.y + Q.y) / 2 + n.y * 12 };
      const anchor = Math.abs(dx) > Math.abs(dy) ? 'middle' : n.x < 0 ? 'end' : 'start';
      const ty = Math.abs(dx) > Math.abs(dy) ? (n.y > 0 ? mid.y + 9 : mid.y - 2) : mid.y + 4;
      const d = `M${P.x.toFixed(1)},${P.y.toFixed(1)} L${Q.x.toFixed(1)},${Q.y.toFixed(1)}`;
      parts.push(`<g class="ed${t.by === 'person' ? ' person' : ''}" data-t="${esc(t.id)}" tabindex="0" role="button" aria-label="${esc(t.label)}"><path class="hit" d="${d}"/><path class="line" d="${d}" marker-end="url(#ah)"/><text x="${mid.x.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}">${esc(t.label)}</text></g>`);
    }
    // One loop above each state that has transitions back to itself; its label shows the one being played.
    for (const s of spec.states) {
      const loops = spec.transitions.filter(t => t.from === s.id && t.to === s.id);
      if (!loops.length) continue;
      const b = this.#boxes.get(s.id)!, l = b.cx - 22, r = b.cx + 22, top = b.y - 3;
      const d = `M${l},${top} C${l - 8},${top - 46} ${r + 8},${top - 46} ${r},${top - 4}`;
      parts.push(`<g class="ed loop" data-loop="${esc(s.id)}" data-t="${esc(loops[0].id)}" tabindex="0" role="button" aria-label="${esc(loops.map(t => t.label).join('・'))}"><title>${esc(loops.map(t => t.label).join(' / '))}</title><path class="hit" d="${d}"/><path class="line" d="${d}" marker-end="url(#ah)"/><text class="loop-label" x="${b.cx}" y="${top - 50}" text-anchor="middle"></text></g>`);
    }
    for (const s of spec.states) {
      const b = this.#boxes.get(s.id)!;
      parts.push(`<g class="st" data-s="${esc(s.id)}" style="--t:${TONE[s.tone]}" tabindex="0" role="button" aria-label="${esc(s.label)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${G.BH}" rx="12"/><circle class="dot" cx="${b.x + G.DOT_X}" cy="${b.cy}" r="${G.DOT_R}"/><text x="${b.cx + G.LABEL_OFFSET_X}" y="${b.cy + 5}" text-anchor="middle">${esc(s.label)}</text></g>`);
    }
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(spec.title)}">${parts.join('')}</svg>`;
  }

  #render() {
    const spec = this.#spec!, sr = this.shadowRoot!;
    sr.innerHTML = `<style>${CSS}</style>
<div class="sp" data-theme="${esc(this.getAttribute('theme') ?? 'auto')}">
  <div class="head"><p class="title">${esc(spec.title)}</p>${spec.summary ? `<p class="sum">${rich(spec.summary)}</p>` : ''}</div>
  <div class="chips" role="group" aria-label="シナリオを選ぶ"><span class="chips-k">シナリオを選ぶ</span>${spec.scenarios.map((s, i) =>
    `<button type="button" class="chip" data-i="${i}" aria-pressed="false">${esc(s.label)}</button>`).join('')}</div>
  <div class="stage">${this.#svg()}${spec.transitions.some(t => t.by) ? `<p class="legend"><span><i class="lg"></i>${esc(this.#label('job'))}</span><span><i class="lg person"></i>${esc(this.#label('person'))}</span></p>` : ''}</div>
  <div class="bar"><div class="ctl"><button type="button" class="btn prev" aria-label="前のステップ">◀</button><button type="button" class="btn play">▶ 再生</button><button type="button" class="btn next" aria-label="次のステップ">▶</button></div><ol class="steps"></ol><span class="keys"><kbd>←</kbd> <kbd>→</kbd> 移動　<kbd>Space</kbd> 再生/停止</span></div>
  <div class="card" aria-live="polite"></div>
</div>`;
    sr.querySelectorAll<HTMLButtonElement>('.chip').forEach(b => b.addEventListener('click', () => { this.#select(Number(b.dataset.i)); this.#play(); }));
    sr.querySelector('.prev')!.addEventListener('click', () => { this.#stop(); this.#go(this.#step - 1); });
    sr.querySelector('.next')!.addEventListener('click', () => { this.#stop(); this.#go(this.#step + 1); });
    sr.querySelector('.play')!.addEventListener('click', () => (this.#playing ? this.#stop() : this.#play()));
    const activate = (el: Element, fn: () => void) => {
      el.addEventListener('click', fn);
      el.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') { e.preventDefault(); fn(); } });
    };
    sr.querySelectorAll('.st').forEach(g => activate(g, () => { this.#stop(); this.#showState((g as SVGElement).dataset.s!); }));
    sr.querySelectorAll('.ed').forEach(g => activate(g, () => {
      this.#stop();
      const el = g as SVGElement;
      // A loop stands for every transition back to its state; show the one being played, else the first.
      const playing = this.#current();
      const id = el.dataset.loop && playing && playing.from === el.dataset.loop && playing.to === el.dataset.loop ? playing.id : el.dataset.t!;
      this.#showTransition(id);
    }));
    this.#select(0);
    this.#io?.disconnect();
    this.#io = new IntersectionObserver(es => {
      if (this.#seen || !es.some(e => e.isIntersecting)) return;
      this.#seen = true;
      this.#play();
    }, { threshold: 0.35 });
    this.#io.observe(this);
  }

  // ---- playing ----
  #steps() { return this.#spec!.scenarios[this.#scenario].steps; }
  #current(): StateTransition | null {
    if (this.#step === 0) return null;
    return this.#spec!.transitions.find(t => t.id === this.#steps()[this.#step - 1]) ?? null;
  }
  #select(i: number) {
    const spec = this.#spec!, sr = this.shadowRoot!;
    this.#stop();
    this.#scenario = i;
    sr.querySelectorAll<HTMLButtonElement>('.chip').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
    const s = spec.scenarios[i];
    const startLabel = s.from ? `「${spec.states.find(x => x.id === s.from)!.label}」から` : spec.start.label;
    const labels = [startLabel, ...s.steps.map(id => spec.transitions.find(t => t.id === id)!.label)];
    sr.querySelector('.steps')!.innerHTML = labels.map((l, k) =>
      `<li><button type="button" class="step" data-k="${k}"><span class="n">${k}</span>${esc(l)}</button></li>`).join('');
    sr.querySelectorAll<HTMLButtonElement>('.step').forEach(b => b.addEventListener('click', () => { this.#stop(); this.#go(Number(b.dataset.k)); }));
    this.#go(0, false);
  }
  #go(k: number, animate = true) {
    const spec = this.#spec!, sr = this.shadowRoot!;
    const steps = this.#steps();
    k = Math.max(0, Math.min(steps.length, k));
    this.#step = k;
    const sc = spec.scenarios[this.#scenario];
    const path = steps.slice(0, k).map(id => spec.transitions.find(t => t.id === id)!);
    const here = k === 0 ? (sc.from ?? spec.start.to) : path[k - 1].to;
    const seen = new Set([sc.from ?? spec.start.to, ...path.map(t => t.to)]);
    const cur = path[k - 1];
    sr.querySelectorAll<SVGElement>('.st').forEach(g => {
      g.classList.toggle('now', g.dataset.s === here);
      g.classList.toggle('seen', g.dataset.s !== here && seen.has(g.dataset.s!));
      g.classList.remove('pick');
    });
    sr.querySelectorAll<SVGElement>('.ed').forEach(g => {
      const isNow = !!cur && (g.dataset.loop ? cur.from === g.dataset.loop && cur.to === g.dataset.loop : g.dataset.t === cur.id);
      const done = path.slice(0, -1).some(t => (g.dataset.loop ? t.from === g.dataset.loop && t.to === g.dataset.loop : g.dataset.t === t.id));
      g.classList.toggle('now', isNow);
      g.classList.toggle('done', !isNow && done);
      g.classList.remove('pick');
      const label = g.querySelector('.loop-label');
      if (label) label.textContent = isNow ? cur!.label : '';
      const line = g.querySelector<SVGPathElement>('path.line')!;
      line.setAttribute('marker-end', `url(#${isNow ? 'ah-on' : 'ah'})`);
      if (isNow && animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const len = line.getTotalLength();
        line.animate([{ strokeDasharray: `${len}`, strokeDashoffset: len }, { strokeDasharray: `${len}`, strokeDashoffset: 0 }], { duration: 650, easing: 'ease-in-out' });
      }
    });
    // On a narrow screen the diagram scrolls sideways: keep the state we are in on screen.
    const stage = sr.querySelector<HTMLElement>('.stage')!;
    if (stage.scrollWidth > stage.clientWidth + 2) {
      const box = this.#boxes.get(here)!;
      const k2 = stage.scrollWidth / (sr.querySelector('svg')!.viewBox.baseVal.width || stage.scrollWidth);
      stage.scrollTo({ left: Math.max(0, box.cx * k2 - stage.clientWidth / 2), behavior: animate ? 'smooth' : 'auto' });
    }
    sr.querySelectorAll<HTMLButtonElement>('.step').forEach(b => {
      const n = Number(b.dataset.k);
      b.classList.toggle('now', n === k);
      b.classList.toggle('done', n < k);
    });
    // The card: how we got here, then the state we are in.
    const startCard = () => sc.from
      ? `<h4>「${esc(spec.states.find(x => x.id === sc.from)!.label)}」から始める</h4>`
      : `<h4>${esc(spec.start.label)}</h4>${this.#list(this.#defs('transition').find(f => f.key === 'does')?.label ?? STATES_TRANSITION_FIELDS.find(f => f.key === 'does')!.label, spec.start.does)}`;
    this.#card((k === 0 ? startCard() : this.#transitionHtml(cur)) + this.#stateHtml(here));
    this.#updatePlay();
  }
  #play() {
    const steps = this.#steps();
    if (this.#step >= steps.length) this.#go(0, false);
    this.#playing = true;
    this.#updatePlay();
    const tick = () => {
      if (!this.#playing) return;
      if (this.#step >= this.#steps().length) { this.#stop(); return; }
      this.#go(this.#step + 1);
      this.#timer = window.setTimeout(tick, 2600);
    };
    this.#timer = window.setTimeout(tick, 700);
  }
  #stop() { this.#playing = false; clearTimeout(this.#timer); this.#updatePlay(); }
  #updatePlay() {
    const b = this.shadowRoot?.querySelector('.play');
    if (b) b.textContent = this.#playing ? '❚❚ 止める' : this.#step >= this.#steps().length ? '↺ 最初から' : '▶ 再生';
  }

  // ---- cards ----
  #label(k: keyof StatesLabels): string {
    const v = this.#spec?.labels?.[k];
    return typeof v === 'string' && v ? v : STATES_LABELS[k];
  }
  #card(html: string) { this.shadowRoot!.querySelector('.card')!.innerHTML = html; }
  #list(k: string, items?: string[]) {
    return items?.length ? `<dl><dt>${esc(k)}</dt><dd><ul>${items.map(x => `<li>${rich(x)}</li>`).join('')}</ul></dd></dl>` : '';
  }
  /** The rows a card shows, in order: `fields.<kind>` of the JSON, else the standard rows. */
  #defs(kind: 'transition' | 'state'): (StateFieldDef & { label: string })[] {
    const std = kind === 'transition' ? STATES_TRANSITION_FIELDS : STATES_STATE_FIELDS;
    // The state's `job` heading names the same actor as `by: "job"`, so it follows labels.job.
    const stdLabel = (k: string) => (kind === 'state' && k === 'job' ? this.#label('job') : std.find(f => f.key === k)?.label);
    const given = this.#spec!.fields?.[kind];
    if (!Array.isArray(given)) return std.map(f => ({ ...f, label: stdLabel(f.key)! }));
    return given.map(f => ({ key: f.key, label: f.label || stdLabel(f.key) || f.key, empty: f.empty }));
  }
  #rows(defs: (StateFieldDef & { label: string })[], value: (key: string) => string) {
    return defs.map(f => {
      const v = value(f.key) || (f.empty ? esc(f.empty) : '');
      return v ? `<dt>${esc(f.label)}</dt><dd>${v}</dd>` : '';
    }).join('');
  }
  #free(v: string | string[] | undefined) {
    if (Array.isArray(v)) return v.length ? `<ul>${v.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : '';
    return typeof v === 'string' && v ? rich(v) : '';
  }
  #transitionHtml(t: StateTransition) {
    const spec = this.#spec!;
    const name = (id: string) => spec.states.find(s => s.id === id)!.label;
    const route = t.from === t.to ? `「${name(t.from)}」のまま` : `「${name(t.from)}」→「${name(t.to)}」`;
    const value = (key: string) => {
      switch (key) {
        case 'by': return t.by === 'person' || t.by === 'job' ? esc(this.#label(t.by)) : '';
        case 'when': return this.#free(t.when);
        case 'does': return this.#free(t.does);
        case 'notify': return this.#free(t.notify);
        case 'log': return t.log ? `<code>${esc(t.log)}</code>` : '';
        default: return this.#free(t.fields?.[key]);
      }
    };
    return `<h4>${esc(t.label)}</h4><p class="route">${esc(route)}</p><dl>${this.#rows(this.#defs('transition'), value)}</dl>`;
  }
  #stateHtml(id: string) {
    const s = this.#spec!.states.find(x => x.id === id)!;
    const href = this.getAttribute('glossary-href');
    const terms = (s.terms ?? []).map(t => this.#terms.get(t)).filter((t): t is TermSpec => !!t);
    const value = (key: string) =>
      key === 'screen' || key === 'job' || key === 'person' ? this.#free(s[key]) : this.#free(s.fields?.[key]);
    return `<div class="state-box" style="--t:${TONE[s.tone]}"><p class="state-name"><i></i>${esc(this.#label('current'))}：${esc(s.label)}</p><dl>${this.#rows(this.#defs('state'), value)}</dl>${href && terms.length ? `<p class="terms">${terms.map(t => `<a href="${esc(href + encodeURIComponent(t.id))}">${esc(t.title)}を用語集で読む</a>`).join('')}</p>` : ''}</div>`;
  }
  #showState(id: string) {
    const sr = this.shadowRoot!;
    sr.querySelectorAll<SVGElement>('.st').forEach(g => g.classList.toggle('pick', g.dataset.s === id));
    sr.querySelectorAll<SVGElement>('.ed').forEach(g => g.classList.remove('pick'));
    this.#card(this.#stateHtml(id));
  }
  #showTransition(id: string) {
    const sr = this.shadowRoot!;
    const t = this.#spec!.transitions.find(x => x.id === id)!;
    const others = this.#spec!.transitions.filter(x => x.from === t.from && x.to === t.to && x.from === x.to && x.id !== t.id);
    sr.querySelectorAll<SVGElement>('.st').forEach(g => g.classList.remove('pick'));
    sr.querySelectorAll<SVGElement>('.ed').forEach(g => g.classList.toggle('pick', g.dataset.loop ? t.from === t.to && g.dataset.loop === t.from : g.dataset.t === id));
    const more = others.length ? `<p class="route">同じ状態に戻る回はほかに: ${others.map(o => esc(o.label)).join('、')}</p>` : '';
    this.#card(this.#transitionHtml(t) + more);
  }
}

if (globalThis.customElements && !customElements.get('states-player')) {
  customElements.define('states-player', StatesPlayerElement);
}

declare global {
  interface HTMLElementTagNameMap { 'states-player': StatesPlayerElement }
}
