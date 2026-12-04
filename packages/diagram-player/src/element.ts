import { fromBundle, loadFlows, type LoadResult } from './core/load.js';
import { mount, renderIssues, renderLoading, type Controller, type Fit, type Theme } from './core/render.js';
import type { Bundle } from './core/types.js';

/**
 * <flow-player src="flows/login.json flows/checkout.json" flow="checkout" theme="auto" hash-nav>
 *
 *   src       one or more flow JSON files (space separated). More than one shows tabs.
 *   flow      id of the flow shown first.
 *   theme     auto (follows the OS) | light | dark | document (follows `dark` class / data-theme on <html>).
 *   hash-nav  opt-in: tabs update location.hash, and #<flow-id> in the URL picks the flow.
 *   hide      parts to leave out (space separated): now, steps, gloss, legend. E.g. hide="steps gloss legend".
 *   fit       how a wide architecture view first opens: follow (default; readable size, scrolls to the step)
 *             | all (the whole diagram shrunk to the width). The viewer can switch with the 全体／追う buttons.
 *
 * Or set the `data` property to { system, flows } instead of using src.
 */
// Importing on a server (SSR builds of VitePress / Astro / Next.js) must not throw, so fall back to a plain base class there.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class FlowPlayerElement extends Base {
  static observedAttributes = ['src', 'flow', 'theme', 'hide', 'fit'];

  #ctrl: Controller | null = null;
  #data: Bundle | null = null;
  #loadSeq = 0;
  #pendingStep: { step: number; flow?: string } | null = null;
  #docObserver: MutationObserver | null = null;
  #onHash = () => this.#fromHash();
  // The focus ring is for reaching the player with Tab. After a click it only gets in the way (arrow keys
  // would otherwise draw it around the whole player), so it is held back until focus leaves.
  #onPointer = () => this.toggleAttribute('data-pointer', true);
  #onBlur = () => this.removeAttribute('data-pointer');

  get data() { return this.#data; }
  set data(v: Bundle | null) { this.#data = v; if (this.isConnected) this.#load(); }

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.addEventListener('pointerdown', this.#onPointer);
    this.addEventListener('blur', this.#onBlur);
    if (this.hasAttribute('hash-nav')) window.addEventListener('hashchange', this.#onHash);
    this.#load();
  }

  disconnectedCallback() {
    ++this.#loadSeq;
    this.#ctrl?.destroy(); this.#ctrl = null;
    this.#docObserver?.disconnect(); this.#docObserver = null;
    window.removeEventListener('hashchange', this.#onHash);
    this.removeEventListener('pointerdown', this.#onPointer);
    this.removeEventListener('blur', this.#onBlur);
  }

  attributeChangedCallback(name: string, old: string | null, val: string | null) {
    // On upgrade the browser reports every existing attribute before connectedCallback runs; that first load happens there.
    if (!this.isConnected || !this.shadowRoot || old === val) return;
    if (name === 'src') this.#load();
    else if (name === 'flow' && val) this.#ctrl?.select(val);
    else if (name === 'theme') this.#applyTheme();
    else if (name === 'hide') this.#ctrl?.setHide(this.#hide());
    else if (name === 'fit') this.#ctrl?.setFit(this.#fit());
  }

  #hide(): string[] { return (this.getAttribute('hide') ?? '').split(/\s+/).filter(Boolean); }

  #fit(): Fit {
    const v = this.getAttribute('fit');
    if (v && v !== 'all' && v !== 'follow') console.warn(`[flow-player] fit: 知らない値「${v}」は無視します（all / follow）`);
    return v === 'all' ? 'all' : 'follow';
  }

  #theme(): Theme {
    const t = this.getAttribute('theme') ?? 'auto';
    if (t === 'light' || t === 'dark') return t;
    if (t === 'document') {
      const html = document.documentElement;
      const explicit = html.dataset.theme;
      if (explicit === 'dark' || explicit === 'light') return explicit;
      return html.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'auto';
  }

  #applyTheme() {
    this.#ctrl?.setTheme(this.#theme());
    const watch = this.getAttribute('theme') === 'document';
    if (watch && !this.#docObserver) {
      this.#docObserver = new MutationObserver(() => this.#ctrl?.setTheme(this.#theme()));
      this.#docObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    } else if (!watch) {
      this.#docObserver?.disconnect(); this.#docObserver = null;
    }
  }

  async #load() {
    const seq = ++this.#loadSeq;
    const root = this.shadowRoot!;
    this.#ctrl?.destroy(); this.#ctrl = null;
    renderLoading(root, this.#theme());
    let result: LoadResult;
    if (this.#data) result = fromBundle(this.#data);
    else result = await loadFlows((this.getAttribute('src') ?? '').split(/\s+/).filter(Boolean));
    if (seq !== this.#loadSeq || !this.isConnected) return;
    for (const i of result.issues.filter(x => x.level === 'warning')) console.warn(`[flow-player] ${i.file} › ${i.path}: ${i.message}`);
    if (!result.ok) { renderIssues(root, result.issues, this.#theme()); return; }
    const hashFlow = this.hasAttribute('hash-nav') ? location.hash.slice(1) : '';
    const ids = result.bundle.flows.map(f => f.id);
    this.#ctrl = mount(root, result.bundle, {
      flow: ids.includes(hashFlow) ? hashFlow : (this.getAttribute('flow') ?? undefined),
      theme: this.#theme(),
      keyTarget: this,
      showAll: this.hasAttribute('show-all'),
      view: this.getAttribute('view') === 'sequence' ? 'sequence' : 'architecture',
      glossaryHref: this.getAttribute('glossary-href') ?? undefined,
      hide: this.#hide(),
      fit: this.#fit(),
      onFlowChange: id => {
        if (this.hasAttribute('hash-nav')) history.replaceState(null, '', `#${id}`);
        this.dispatchEvent(new CustomEvent('flowchange', { detail: { id }, bubbles: true }));
      },
    });
    this.#applyTheme();
    if (this.#pendingStep) {
      const { step, flow } = this.#pendingStep;
      this.#pendingStep = null;
      this.step(step, flow);
    }
  }

  /**
   * Show a step from outside, e.g. a "step 6" link in the surrounding text. `step` counts from 1, as the
   * player shows it; `flow` switches flows first when given.
   */
  step(step: number, flow?: string) {
    if (!this.#ctrl) { this.#pendingStep = { step, flow }; return; }
    if (flow) this.#ctrl.select(flow);
    this.#ctrl.showStep(step - 1);
  }

  #fromHash() {
    const id = location.hash.slice(1);
    if (id) this.#ctrl?.select(id);
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('flow-player')) {
  customElements.define('flow-player', FlowPlayerElement);
}

declare global {
  interface HTMLElementTagNameMap { 'flow-player': FlowPlayerElement }
}
