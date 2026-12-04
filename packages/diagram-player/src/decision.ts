import type { DecisionCase, DecisionInput, DecisionRule, DecisionSpec, TermSpec } from './core/types.js';
import { fetchJSON } from './core/fetch-json.js';
import { esc, rich } from './core/text.js';
import { validateDecision } from './core/validate.js';

/**
 * <decision-player src="flows/viewer-request.json" theme="auto" glossary-href="glossary.html#term-">
 *
 * Draws a decision (rules read top to bottom; the first that matches decides) as a ladder, with worked
 * examples. Picking an example walks down the ladder: each rule it passes is crossed off, the one that
 * decides lights up with its result, and the rules below it fade out (they are never looked at).
 *
 *   src            the decision JSON (kind: "decision").
 *   theme          auto | light | dark.
 *   glossary-href  prefix for term links, e.g. "glossary.html#term-" (term id is appended).
 */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

const LIGHT = `--_bg:#FFFFFF; --_panel:#F6F7F9; --_line:#E3E6EA; --_fg:#0F172A; --_fg2:#3F4B5C; --_muted:#6B7789;
  --_accent:#2563EB; --_reject:#DC2626; --_redirect:#EA580C; --_pass:#64748B; --_rewrite:#059669; --_error:#7C3AED; color-scheme:light;`;
const DARK = `--_bg:#161B22; --_panel:#11161D; --_line:#2A323D; --_fg:#E6EAF0; --_fg2:#C2C9D1; --_muted:#8C96A1;
  --_accent:#6EA0FF; --_reject:#F87171; --_redirect:#FB923C; --_pass:#94A3B8; --_rewrite:#34D399; --_error:#B392FF; color-scheme:dark;`;

const CSS = `
:host{display:block}
.dp{${LIGHT} font:inherit; font-size:14px; line-height:1.6; color:var(--_fg2); display:grid; gap:14px}
@media (prefers-color-scheme: dark){ .dp[data-theme="auto"]{${DARK}} }
.dp[data-theme="dark"]{${DARK}}
code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace; font-size:.88em; padding:0 4px; border-radius:4px; background:color-mix(in srgb,var(--_fg) 6%,transparent)}
.head{display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px}
.title{margin:0; font-size:15px; font-weight:600; color:var(--_fg)}
.sum{margin:0; color:var(--_muted); font-size:13px}
.cases{display:flex; flex-wrap:wrap; gap:6px; align-items:center}
.cases-k{font-size:12.5px; color:var(--_muted); margin-right:4px}
.case{font:inherit; font-size:13px; padding:3px 11px; border-radius:999px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg2); cursor:pointer}
.case:hover{border-color:var(--_accent); color:var(--_accent)}
.case[aria-pressed="true"]{background:var(--_accent); border-color:var(--_accent); color:#fff}
.case:focus-visible,.rule:focus-visible,.again:focus-visible{outline:2px solid var(--_accent); outline-offset:2px}
.inbox{padding:12px 14px; border-radius:10px; background:var(--_bg); border:1px solid var(--_line); display:grid; gap:8px}
.in-title{margin:0; font-size:12.5px; font-weight:600; color:var(--_fg2)}
.input{display:grid; grid-template-columns:max-content minmax(0,1fr); gap:14px 16px; margin:0; font-size:13px}
.input > dt{color:var(--_muted); line-height:1.7}
.input > dd{margin:0; min-width:0; overflow-wrap:anywhere; display:grid; gap:4px}
.val{color:var(--_fg); font-size:13px; line-height:1.7}
.val code,.kv dd code{background:none; padding:0; color:var(--_fg); font-weight:400}
.txt{color:var(--_fg)}
/* An object value, one field per row. */
.kv{display:grid; grid-template-columns:max-content minmax(0,1fr); gap:0; margin:0; width:fit-content; max-width:100%;
  border:1px solid var(--_line); border-radius:8px; overflow:hidden; font-size:12.5px}
.kv dt,.kv dd{margin:0; padding:3px 10px; border-top:1px solid var(--_line)}
.kv dt:first-of-type,.kv dt:first-of-type + dd{border-top:0}
.kv dt{color:var(--_muted); background:color-mix(in srgb,var(--_fg) 3%,transparent)}
.sample{margin-top:2px}
.sample[open]{display:grid; gap:6px}
.sp-title{margin:0; font-size:12.5px; color:var(--_accent); cursor:pointer; list-style:none; display:block}
.sp-title::-webkit-details-marker{display:none}
.sp-title::before{content:"▸"; display:inline-block; margin-right:6px; font-size:11px; transition:transform .15s}
.sample[open] > .sp-title::before{transform:rotate(90deg)}
.sp-title:hover{text-decoration:underline}
.sample[open] > .sp-title{color:var(--_muted)}
.sp-parts{display:grid; gap:6px}
.sp-note{margin:0; font-size:12px; color:var(--_muted)}
.sp-part{border:1px solid var(--_line); border-radius:8px; overflow:hidden}
.sp-name{margin:0; padding:2px 10px; font-size:11.5px; color:var(--_muted); background:color-mix(in srgb,var(--_fg) 3%,transparent); border-bottom:1px solid var(--_line)}
.sp-json{margin:0; padding:8px 10px; overflow-x:auto; font-size:12px; line-height:1.55}
.sp-json code{background:none; padding:0; color:var(--_fg2); font-weight:400}
.sp-json .jk{color:var(--_accent)}
.sp-text{margin:0; padding:6px 10px; font-size:12.5px; color:var(--_fg2)}
.in-read{margin:0; font-size:13px; color:var(--_fg2); line-height:1.7}
.in-tag{display:inline-block; margin-right:8px; font-size:11px; line-height:1.6; font-weight:600; padding:0 7px; border-radius:999px; color:var(--_accent); background:color-mix(in srgb,var(--_accent) 10%,transparent)}
.in-note{margin:0; font-size:12.5px; color:var(--_muted); line-height:1.6}
.in-note a{color:var(--_accent); text-decoration:none; white-space:nowrap; margin-left:.6em}
.in-note a:hover{text-decoration:underline}
@container (max-width: 560px){ .input{grid-template-columns:minmax(0,1fr); gap:2px} .input > dd{margin-bottom:10px} }
.ladder{list-style:none; margin:0; padding:0; display:grid; gap:4px}
.rule{display:grid; grid-template-columns:26px minmax(0,1fr) auto; align-items:center; gap:10px; width:100%; text-align:left; font:inherit; color:inherit;
  padding:7px 10px; border-radius:8px; border:1px solid transparent; background:transparent; cursor:pointer; transition:opacity .25s, background .2s, border-color .2s}
.rule:hover{background:color-mix(in srgb,var(--_fg) 4%,transparent)}
.mark{width:22px; height:22px; border-radius:50%; display:grid; place-items:center; font-size:11.5px; font-weight:600;
  border:1.5px solid var(--_line); color:var(--_muted); background:var(--_bg); transition:all .2s}
.when{min-width:0; color:var(--_fg2)}
.then{--o:var(--_pass); font-size:12.5px; font-weight:600; white-space:nowrap; padding:1px 9px; border-radius:6px;
  color:color-mix(in srgb,var(--o) 85%,var(--_fg)); background:color-mix(in srgb,var(--o) 10%,transparent); border:1px solid color-mix(in srgb,var(--o) 25%,transparent)}
.then.reject{--o:var(--_reject)} .then.redirect{--o:var(--_redirect)} .then.pass{--o:var(--_pass)} .then.rewrite{--o:var(--_rewrite)} .then.error{--o:var(--_error)}
.result .data{flex-basis:100%; margin:0; font-size:12.5px}
.then::before{content:"→ "; opacity:.6}
/* walking down the ladder */
.rule.checking{border-color:color-mix(in srgb,var(--_accent) 40%,transparent); background:color-mix(in srgb,var(--_accent) 5%,transparent)}
.rule.checking .mark{border-color:var(--_accent); color:var(--_accent)}
.rule.no .when{color:var(--_muted)}
.rule.no .mark{border-style:dashed}
.rule.no .then{opacity:.45}
.rule.yes{border-color:color-mix(in srgb,var(--_accent) 45%,transparent); background:color-mix(in srgb,var(--_accent) 8%,transparent)}
.rule.yes .mark{background:var(--_accent); border-color:var(--_accent); color:#fff}
.rule.yes .when{color:var(--_fg); font-weight:600}
.rule.later{opacity:.35}
.rule.open{background:color-mix(in srgb,var(--_fg) 4%,transparent)}
.note{margin:2px 0 6px 46px; padding:2px 0 2px 14px; border-left:2px solid var(--_line); font-size:13px; color:var(--_fg2)}
.note[hidden]{display:none}
.note .terms{display:flex; flex-wrap:wrap; gap:6px; margin-top:4px}
.note a{color:var(--_accent); font-size:12.5px; text-decoration:none}
.note a:hover{text-decoration:underline}
.result{display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:12px 14px; border-radius:10px; background:var(--_bg); border:1px solid var(--_line); min-height:24px}
.result[data-state="pending"]{color:var(--_muted)}
.result .k{font-size:12.5px; color:var(--_muted)}
.result .v{font-weight:600; color:var(--_fg); overflow-wrap:anywhere}
.result .v code{background:none; padding:0}
.again{margin-left:auto; font:inherit; font-size:12.5px; padding:2px 10px; border-radius:6px; border:1px solid var(--_line); background:transparent; color:var(--_fg2); cursor:pointer}
.again:hover{border-color:var(--_accent); color:var(--_accent)}
.issues{color:var(--_reject); font-size:13px}
:host{outline:none}
:host(:focus-visible:not([data-pointer])) .dp{outline:2px solid var(--_accent); outline-offset:6px; border-radius:6px}
.keys{margin-left:auto; font-size:12px; color:var(--_muted)}
.keys kbd{font-family:inherit; font-size:11px; padding:0 5px; border:1px solid var(--_line); border-bottom-width:2px; border-radius:4px; background:var(--_bg)}
@media (hover: none){ .keys{display:none} }

@container (max-width: 560px){ .rule{grid-template-columns:26px minmax(0,1fr)} .then{grid-column:2; justify-self:start} .note{margin-left:36px} }
.dp{container-type:inline-size}
@media (prefers-reduced-motion: reduce){ .rule,.mark{transition:none} }
`;

/** Does a value fit a `values[].match`? null fits a missing value; an object, a value with all its fields. */
const fits = (match: Record<string, unknown> | null, v: unknown) => match === null
  ? v === null || v === undefined
  : !!v && typeof v === 'object' && Object.entries(match).every(([k, x]) => (v as Record<string, unknown>)[k] === x);
/** An input value: an object as a small table of its fields (easier to read than JSON), anything else as code. */
function valueHtml(v: unknown): string {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const rows = Object.entries(v as Record<string, unknown>);
    return `<dl class="kv">${rows.map(([k, x]) =>
      `<dt>${esc(k)}</dt><dd>${word(typeof x === 'string' ? x : JSON.stringify(x))}</dd>`).join('')}</dl>`;
  }
  return `<span class="val">${word(show(v))}</span>`;
}
/** The sample of what a value really looks like, filled in from this example (see DecisionInput.sample). */
function sampleHtml(sample: NonNullable<DecisionInput['sample']>, v: unknown, key: string, open: boolean): string {
  if (!v || typeof v !== 'object') return '';
  const ex = v as Record<string, unknown>;
  const pick = (s: string): unknown => {
    const m = /^\{\{(.+)\}\}$/.exec(s);
    if (!m) return s;
    const raw = ex[m[1]!];
    if (raw === undefined) return undefined;
    const mapped = sample.values?.[m[1]!]?.[String(raw)];
    return mapped === undefined ? raw : mapped;
  };
  const fill = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o)
    .map(([k, x]) => [k, typeof x === 'string' ? pick(x) : x && typeof x === 'object' && !Array.isArray(x) ? fill(x as Record<string, unknown>) : x] as const)
    .filter(([, x]) => x !== undefined));
  const json = (o: Record<string, unknown>) => esc(JSON.stringify(o, null, 2))
    .replace(/^(\s*)(&quot;[^&]*?&quot;)(:)/gm, '$1<span class="jk">$2</span>$3');
  const parts = Object.entries(sample.parts).map(([name, part]) => {
    const body = typeof part === 'string' ? `<p class="sp-text">${rich(String(pick(part) ?? ''))}</p>` : `<pre class="sp-json"><code>${json(fill(part))}</code></pre>`;
    return `<div class="sp-part"><p class="sp-name">${esc(name)}</p>${body}</div>`;
  }).join('');
  // Folded by default: it is long, and the ladder below is what a click on an example should show.
  return `<details class="sample" data-key="${esc(key)}"${open ? ' open' : ''}><summary class="sp-title">${rich(sample.title)}</summary>${sample.note ? `<p class="sp-note">${rich(sample.note)}</p>` : ''}<div class="sp-parts">${parts}</div></details>`;
}

/** Code-like values (paths, IDs, headers) in the monospace face; words in Japanese in the text face. */
const word = (s: string) => /[\u3000-\u9fff\uff00-\uffef]/.test(s) ? `<span class="txt">${esc(s)}</span>` : `<code>${esc(s)}</code>`;
const show = (v: unknown) => v === null || v === undefined ? '（無し）' : typeof v === 'string' ? v : JSON.stringify(v);

function resultText(c: DecisionCase, labels: DecisionSpec['resultLabels'] = {}): { k: string; v: string } {
  const e = c.expect;
  const data = e.data ? `<p class="data"><code>${esc(JSON.stringify(e.data))}</code></p>` : '';
  if (e.status !== undefined) {
    const v = `<code>${e.status}</code>${e.code ? ` <code>${esc(e.code)}</code>` : ''}${e.location ? ` → <code>${esc(e.location)}</code>` : ''}`;
    return { k: labels.status ?? '応答', v: v + data };
  }
  if (e.value !== undefined) return { k: labels.value ?? '結果', v: rich(e.value) + data };
  return { k: labels.uri ?? '書き換えたパス', v: `<code>${esc(e.uri ?? '')}</code>` + data };
}

export class DecisionPlayerElement extends Base {
  static observedAttributes = ['src', 'theme'];
  #spec: DecisionSpec | null = null;
  #loadSeq = 0;
  #terms = new Map<string, TermSpec>();
  #timer = 0;
  #case = 0;
  #io: IntersectionObserver | null = null;
  #seen = false;
  /** Samples the reader has opened; they stay open when another example is picked. */
  #openSamples = new Set<string>();

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    // Focusable, so that after a click ← → switch examples and Space walks the current one again.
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
    const n = this.#spec.cases.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.#pick((this.#case + (e.key === 'ArrowRight' ? 1 : n - 1)) % n, true);
    } else if (e.key === ' ') {
      const inner = e.composedPath()[0] as Element;
      if (inner instanceof HTMLButtonElement) return;
      e.preventDefault();
      this.#pick(this.#case, true);
    }
  };
  attributeChangedCallback(name: string, old: string | null, val: string | null) {
    if (!this.isConnected || !this.shadowRoot || old === val) return;
    if (name === 'src') this.#load();
    else this.#root()?.setAttribute('data-theme', val ?? 'auto');
  }

  #root() { return this.shadowRoot!.querySelector<HTMLElement>('.dp'); }

  async #load() {
    const seq = ++this.#loadSeq;
    const current = () => seq === this.#loadSeq && this.isConnected;
    const src = this.getAttribute('src');
    const sr = this.shadowRoot!;
    if (!src) return;
    try {
      const url = new URL(src, document.baseURI);
      const spec = await fetchJSON(url.href) as DecisionSpec;
      if (!current()) return;
      const terms = new Map<string, TermSpec>();
      if (spec.glossary) {
        try {
          const g = await fetchJSON(new URL(spec.glossary, url).href) as { terms?: TermSpec[] };
          for (const t of g.terms ?? []) terms.set(t.id, t);
        } catch { /* terms are a nicety; draw without them */ }
      }
      if (!current()) return;
      const issues = validateDecision(spec, terms.size ? new Set(terms.keys()) : null, src).filter(i => i.level === 'error');
      if (issues.length) {
        sr.innerHTML = `<style>${CSS}</style><div class="dp"><p class="issues">${issues.map(i => esc(`${i.path}: ${i.message}`)).join('<br>')}</p></div>`;
        return;
      }
      this.#spec = spec;
      this.#terms = terms;
      this.#render();
    } catch (e) {
      if (!current()) return;
      sr.innerHTML = `<style>${CSS}</style><div class="dp"><p class="issues">${esc(`${src} を読めません: ${(e as Error).message}`)}</p></div>`;
    }
  }

  #render() {
    const spec = this.#spec!;
    const sr = this.shadowRoot!;
    const href = this.getAttribute('glossary-href');
    sr.innerHTML = `<style>${CSS}</style>
<div class="dp" data-theme="${esc(this.getAttribute('theme') ?? 'auto')}">
  <div class="head"><p class="title">${esc(spec.title)}</p>${spec.summary ? `<p class="sum">${rich(spec.summary)}</p>` : ''}</div>
  <div class="cases" role="group" aria-label="例を選ぶ"><span class="cases-k">例を選ぶ</span>${spec.cases.map((c, i) =>
    `<button type="button" class="case" data-i="${i}" aria-pressed="false">${esc(c.label)}</button>`).join('')}<span class="keys"><kbd>←</kbd> <kbd>→</kbd> 例を切り替え　<kbd>Space</kbd> もう一度</span></div>
  <section class="inbox"><p class="in-title">${esc(spec.inputsTitle ?? '入力')}</p><dl class="input"></dl></section>
  <ol class="ladder">${spec.rules.map((r, i) => this.#ruleHtml(r, i, href)).join('')}</ol>
  <div class="result" aria-live="polite"></div>
</div>`;
    sr.querySelectorAll<HTMLButtonElement>('.case').forEach(b => b.addEventListener('click', () => this.#pick(Number(b.dataset.i), true)));
    sr.querySelectorAll<HTMLButtonElement>('.rule').forEach(b => b.addEventListener('click', () => {
      const note = b.parentElement!.querySelector<HTMLElement>('.note');
      if (!note) return;
      note.hidden = !note.hidden;
      b.classList.toggle('open', !note.hidden);
      b.setAttribute('aria-expanded', String(!note.hidden));
    }));
    // Show the first example at its start; walk it once the reader can see it.
    this.#pick(0, false);
    this.#io?.disconnect();
    this.#io = new IntersectionObserver(es => {
      if (this.#seen || !es.some(e => e.isIntersecting)) return;
      this.#seen = true;
      this.#pick(this.#case, true);
    }, { threshold: 0.35 });
    this.#io.observe(this);
  }

  #ruleHtml(r: DecisionRule, i: number, href: string | null) {
    const terms = (r.terms ?? []).map(id => this.#terms.get(id)).filter((t): t is TermSpec => !!t);
    const termLinks = href && terms.length
      ? `<span class="terms">${terms.map(t => `<a href="${esc(href + encodeURIComponent(t.id))}">${esc(t.title)}</a>`).join('')}</span>` : '';
    const note = r.why || termLinks ? `<div class="note" hidden>${r.why ? rich(r.why) : ''}${termLinks}</div>` : '';
    return `<li><button type="button" class="rule" data-id="${esc(r.id)}"${note ? ' aria-expanded="false"' : ''}>
  <span class="mark" aria-hidden="true">${i + 1}</span><span class="when">${rich(r.when)}</span><span class="then ${r.outcome}">${rich(r.then)}</span>
</button>${note}</li>`;
  }

  /** Select an example; walk down the ladder (animate) or just show where it starts. */
  #pick(index: number, animate: boolean) {
    const spec = this.#spec!, sr = this.shadowRoot!;
    const c = spec.cases[index];
    this.#case = index;
    clearTimeout(this.#timer);
    sr.querySelectorAll<HTMLButtonElement>('.case').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === index)));
    sr.querySelector('.input')!.innerHTML = spec.inputs.map(x => {
      const v = c.input[x.key];
      const reading = x.values?.find(e => fits(e.match, v))?.note;
      const href = this.getAttribute('glossary-href');
      const term = x.term && this.#terms.get(x.term);
      const link = href && term ? `<a href="${esc(href + encodeURIComponent(term.id))}">${esc(term.title)}を用語集で読む</a>` : '';
      // The value, then how to read it in this example, then what it is in general: one line each.
      return `<dt>${esc(x.label)}</dt><dd>${valueHtml(v)}${reading ? `<p class="in-read"><span class="in-tag">この例</span>${rich(reading)}</p>` : ''}${x.sample ? sampleHtml(x.sample, v, x.key, this.#openSamples.has(x.key)) : ''}${x.note || link ? `<p class="in-note">${x.note ? rich(x.note) : ''}${link}</p>` : ''}</dd>`;
    }).join('');
    sr.querySelectorAll<HTMLDetailsElement>('details.sample').forEach(d => d.addEventListener('toggle', () => {
      if (d.open) this.#openSamples.add(d.dataset.key!); else this.#openSamples.delete(d.dataset.key!);
    }));
    const rows = [...sr.querySelectorAll<HTMLButtonElement>('.rule')];
    const notes = rows.map(r => r.parentElement!.querySelector<HTMLElement>('.note'));
    const stop = spec.rules.findIndex(r => r.id === c.rule);
    rows.forEach(r => r.classList.remove('checking', 'no', 'yes', 'later', 'open'));
    notes.forEach((n, i) => { if (n) { n.hidden = true; rows[i].setAttribute('aria-expanded', 'false'); } });
    const result = sr.querySelector<HTMLElement>('.result')!;
    result.dataset.state = 'pending';
    result.innerHTML = '<span class="k">上から順に見ていく</span>';

    const finish = () => {
      rows.forEach((r, i) => { r.classList.remove('checking'); r.classList.toggle('no', i < stop); r.classList.toggle('yes', i === stop); r.classList.toggle('later', i > stop); });
      const n = notes[stop];
      if (n) { n.hidden = false; rows[stop].classList.add('open'); rows[stop].setAttribute('aria-expanded', 'true'); }
      const { k, v } = resultText(c, spec.resultLabels);
      result.dataset.state = 'done';
      result.innerHTML = `<span class="k">${esc(k)}</span><span class="v">${v}</span><button type="button" class="again">もう一度</button>`;
      result.querySelector('.again')!.addEventListener('click', () => this.#pick(this.#case, true));
    };
    if (!animate) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    let i = 0;
    const step = () => {
      if (i > 0) { rows[i - 1].classList.remove('checking'); rows[i - 1].classList.add('no'); }
      if (i === stop) { finish(); return; }
      rows[i].classList.add('checking');
      i++;
      this.#timer = window.setTimeout(step, 260);
    };
    step();
  }
}

if (globalThis.customElements && !customElements.get('decision-player')) {
  customElements.define('decision-player', DecisionPlayerElement);
}

declare global {
  interface HTMLElementTagNameMap { 'decision-player': DecisionPlayerElement }
}
