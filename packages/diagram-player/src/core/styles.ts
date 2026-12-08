/**
 * Theming: every color reads a public custom property with a built-in fallback.
 *   light: --fp-<name>        dark: --fp-dark-<name>
 * Set them on the host element from outside, e.g. `flow-player { --fp-request: #0B6BCB }`.
 * Fonts inherit from the host page unless --fp-font / --fp-mono are set.
 */
const LIGHT = `
  --_bg: var(--fp-bg, #FFFFFF); --_lane: var(--fp-lane, #EEF1F5); --_line: var(--fp-line, #D2D9E2);
  --_fg: var(--fp-fg, #17202B); --_muted: var(--fp-muted, #5A6576);
  --_request: var(--fp-request, #2F5BD3); --_response: var(--fp-response, #12805B);
  --_async: var(--fp-async, #9A5B00); --_internal: var(--fp-internal, #7346BD);
  --_error: var(--fp-error, #B42318); --_shadow: var(--fp-shadow, rgb(23 32 43 / .16));
  color-scheme: light;`;
const DARK = `
  --_bg: var(--fp-dark-bg, #161D27); --_lane: var(--fp-dark-lane, #121821); --_line: var(--fp-dark-line, #2A3442);
  --_fg: var(--fp-dark-fg, #E4E9F0); --_muted: var(--fp-dark-muted, #93A0B2);
  --_request: var(--fp-dark-request, #7E9DFF); --_response: var(--fp-dark-response, #3EC598);
  --_async: var(--fp-dark-async, #EFA83A); --_internal: var(--fp-dark-internal, #B697F2);
  --_error: var(--fp-dark-error, #F97066); --_shadow: var(--fp-dark-shadow, rgb(0 0 0 / .5));
  color-scheme: dark;`;

export const CSS = `
:host{display:block; outline:none}
:host(:focus-visible:not([data-pointer])) .fp{box-shadow:0 0 0 2px var(--_request)}
/* --fp-scroll-top: room left above the player when a tab brings it to the top of the window (scrollIntoView). */
.fp{scroll-margin-top:var(--fp-scroll-top, 8px); ${LIGHT}
  --_font: var(--fp-font, inherit);
  --_mono: var(--fp-mono, ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace);
  container: fp / inline-size;
  font-family:var(--_font); font-size:14px; line-height:1.6; color:var(--_fg);
  display:grid; gap:12px; border-radius:12px;
}
@media (prefers-color-scheme: dark){ .fp[data-theme="auto"]{${DARK}} }
.fp[data-theme="dark"]{${DARK}}
.fp *{box-sizing:border-box}
.fp [hidden],.fp [data-off]{display:none!important}
.fp button:focus-visible,.fp select:focus-visible,.fp summary:focus-visible,.fp input:focus-visible{outline:2px solid var(--_request); outline-offset:2px}

.fp-tabs{display:flex; flex-wrap:wrap; gap:6px}
.fp-tab{font:inherit; font-weight:500; padding:5px 14px; border-radius:999px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg); cursor:pointer}
.fp-tab:hover{border-color:var(--_muted)}
.fp-tab[aria-selected="true"]{background:var(--_fg); color:var(--_bg); border-color:var(--_fg)}

/* The side panel grows a little on wide screens; the diagram takes the rest. */
.fp-main{display:grid; grid-template-columns:minmax(0,1fr) clamp(340px, 24cqi, 460px); gap:12px; align-items:start}
@container fp (max-width: 920px){ .fp-main{grid-template-columns:minmax(0,1fr)} }
.fp-main.fp-solo{grid-template-columns:minmax(0,1fr)}

.fp-stage{position:relative; background:var(--_bg); border:1px solid var(--_line); border-radius:12px; min-width:0; display:grid}
.fp-canvas{overflow-x:auto; padding:6px}
/* Fill the width, but never grow taller than the window, so the whole diagram stays in view on wide screens. */
.fp-svg{--_maxh:var(--fp-max-height, calc(100vh - 160px)); display:block; width:100%; min-width:var(--_minw, 860px); height:auto; max-height:var(--_maxh)}
.fp-svg.seqmode{max-width:var(--_maxw, none)}
.fp-svg.fitting{transition:min-width .4s cubic-bezier(.4,0,.2,1)}

.fp-controls{display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; padding:12px 14px; border-top:1px solid var(--_line)}
.fp-transport{display:flex; gap:6px}
.fp-btn{display:inline-flex; align-items:center; justify-content:center; gap:6px; height:34px; min-width:34px; padding:0 10px;
  font:inherit; font-weight:600; border-radius:8px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg); cursor:pointer}
.fp-btn:hover:not(:disabled){border-color:var(--_muted)}
.fp-btn:disabled{opacity:.4; cursor:default}
.fp-btn.primary{background:var(--_fg); color:var(--_bg); border-color:var(--_fg); padding:0 14px}
.fp-btn svg{width:14px; height:14px; fill:currentColor}
.fp-progress{flex:1 1 180px; display:flex; gap:3px; min-width:140px}
.fp-seg{flex:1; height:8px; border-radius:3px; background:var(--_line); border:0; padding:0; cursor:pointer}
.fp-seg.done{background:color-mix(in srgb,var(--_fg) 40%,transparent)}
.fp-seg.now{background:var(--_fg)}
.fp-opt{display:flex; align-items:center; gap:6px; color:var(--_muted); font-size:12px; cursor:pointer}
.fp-opt select{font:inherit; color:var(--_fg); background:var(--_bg); border:1px solid var(--_line); border-radius:6px; padding:3px 6px}
.fp-opt input{accent-color:var(--_fg); width:15px; height:15px; margin:0}
.fp-view{display:inline-flex; border:1px solid var(--_line); border-radius:8px; overflow:hidden}
.fp-view button{font:inherit; font-size:12px; padding:3px 10px; border:0; background:var(--_bg); color:var(--_muted); cursor:pointer}
.fp-view button+button{border-left:1px solid var(--_line)}
.fp-view button[aria-pressed="true"]{background:var(--_fg); color:var(--_bg)}
.fp-via{display:inline-block; font-size:10.5px; font-weight:600; line-height:1.5; padding:0 6px; border-radius:4px;
  border:1px solid var(--_line); color:var(--_muted); background:var(--_bg); white-space:nowrap; vertical-align:1px}
.fp-rt .fp-via{margin-right:6px}
.fp-legend{display:flex; flex-wrap:wrap; gap:6px 14px; padding:0 14px 12px; font-size:12px; color:var(--_muted)}
.fp-legend span{display:inline-flex; align-items:center; gap:6px}
.fp-legend i{width:16px; height:3px; border-radius:2px; display:inline-block}
.fp-legend i.ln-next{background:none; border-top:2px dashed var(--_muted); height:0; border-radius:0}
.fp-kbd{font-family:var(--_mono); font-size:11px; border:1px solid var(--_line); border-radius:4px; padding:0 4px}

.fp-panel{display:grid; gap:12px; min-width:0}
.fp-card-h{display:flex; align-items:center; gap:8px; cursor:pointer; user-select:none}
.fp-card-t{font-size:13px; font-weight:600; margin-right:auto}
.fp-fold{flex:none; display:grid; place-items:center; width:24px; height:24px; border:0; border-radius:6px; background:transparent; color:var(--_muted); cursor:pointer}
.fp-fold:hover{background:var(--_lane); color:var(--_fg)}
.fp-fold svg{width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.fp-card.folded .fp-fold svg{transform:rotate(-90deg)}
.fp-card{background:var(--_bg); border:1px solid var(--_line); border-radius:12px; padding:14px 16px; display:grid; gap:8px; min-width:0; transition:row-gap .22s cubic-bezier(.2,.8,.2,1)}
.fp-card-content{display:grid; grid-template-rows:1fr; opacity:1; transition:grid-template-rows .22s cubic-bezier(.2,.8,.2,1), opacity .18s ease}
.fp-card-body{min-height:0; overflow:hidden; display:grid; gap:8px}
.fp-card.folded{row-gap:0}
.fp-card.folded .fp-card-content{grid-template-rows:0fr; opacity:0}
@media (prefers-reduced-motion: reduce){ .fp-card, .fp-card-content, .fp-fold svg{transition:none} }
.fp-now-head{display:flex; align-items:center; gap:8px}
.fp-now-head .fp-count{margin-right:auto}
.fp-count{font-family:var(--_mono); font-size:12px; color:var(--_muted); font-variant-numeric:tabular-nums}
.fp-chip{font-size:11px; font-weight:600; padding:2px 8px; border-radius:999px; letter-spacing:.02em; white-space:nowrap;
  color:var(--c); background:color-mix(in srgb,var(--c) 14%,transparent)}
.fp-label{font-family:var(--_mono); font-size:14px; font-weight:500; word-break:break-word; margin:0}
.fp-route{font-size:13px; color:var(--_muted); margin:0}
.fp-route b{color:var(--_fg); font-weight:600}
.fp-note{margin:0}
.fp-terms{display:flex; flex-wrap:wrap; align-items:center; gap:6px}
.fp-terms-l{font-size:12px; color:var(--_muted)}
.fp-term-link{font:inherit; font-size:12px; padding:1px 8px; border-radius:999px; border:1px solid var(--_line); background:var(--_bg); color:var(--_fg); cursor:pointer}
.fp-term-link:hover{border-color:var(--_muted); background:var(--_lane)}
.fp-gloss-list{display:grid; gap:6px}
.fp-gloss-more>summary{font-size:12px; font-weight:500; color:var(--_muted)}
.fp-gloss-more[open]>summary{margin-bottom:6px}
.fp-term{display:flex; align-items:flex-start; gap:10px; width:100%; text-align:left; font:inherit; color:inherit; cursor:pointer;
  border:1px solid var(--_line); border-radius:8px; padding:8px 10px; background:var(--_bg); transition:border-color .15s, background .15s}
.fp-term:hover{border-color:var(--_muted)}
.fp-term.current{border-color:var(--_request); background:color-mix(in srgb, var(--_request) 6%, var(--_bg))}
.fp-term-words{display:grid; gap:2px; min-width:0}
.fp-term b{font-size:13px}
.fp-term-words>span{font-size:12px; color:var(--_muted); line-height:1.6}
.fp-term::after{content:"›"; margin-left:auto; padding-left:6px; color:var(--_muted); font-size:15px; line-height:1.3}
.fp-term-body{font-size:13.5px; line-height:1.8; margin-top:10px; display:grid; gap:16px}
.fp-term-body p,.fp-term-body ul{margin:0}
.fp-term-body ul{padding-left:18px; display:grid; gap:4px}
.fp-term-body code{font-family:var(--_mono); font-size:12px; background:var(--_lane); padding:0 4px; border-radius:4px}
.fp-term-body a{color:var(--_request)}
.fp-sec{display:grid; gap:6px}
.fp-sec h4,.fp-term-foot h4{margin:0; font-size:11px; font-weight:700; letter-spacing:.06em; color:var(--_muted)}
/* How this system uses it: the part a reader of these docs came for. */
.fp-sec-here{background:color-mix(in srgb, var(--_request) 6%, var(--_bg)); border:1px solid color-mix(in srgb, var(--_request) 22%, var(--_line)); border-radius:8px; padding:10px 12px}
.fp-sec-here h4{color:var(--_request)}
.fp-sec-warn{border-left:3px solid var(--_async); padding:2px 0 2px 12px}
.fp-sec-warn h4{color:var(--_async)}
.fp-term-foot{display:grid; gap:6px; border-top:1px solid var(--_line); padding-top:10px; font-size:12px}
.fp-term-foot ul{list-style:none; padding:0; margin:0; display:grid; gap:4px}
.fp-term-foot a{text-decoration:none}
.fp-term-foot a:hover{text-decoration:underline}
.fp-term-foot a::after{content:" ↗"; font-size:11px}
.fp-term-checked{margin:0; font-size:11px; color:var(--_muted)}
.fp-term b small{font-weight:500; font-size:11px; color:var(--_muted); margin-left:6px}
/* The drawer is only as tall as its text; long text scrolls inside it. */
/* --fp-drawer-top: where the drawer starts. A page with a fixed header sets it below the header. */
.fp-drawer{position:fixed; z-index:20; top:var(--fp-drawer-top, 16px); right:16px; max-height:calc(100vh - var(--fp-drawer-top, 16px) - 16px); width:min(620px, calc(100vw - 32px)); overflow:auto;
  background:var(--_bg); border:1px solid var(--_line); border-radius:14px; box-shadow:0 18px 48px var(--_shadow); padding:14px 18px 18px; display:grid; align-content:start; gap:10px}
.fp-drawer-head{display:flex; align-items:center; justify-content:space-between; margin-bottom:-4px}
.fp-drawer-kicker{font-size:11px; font-weight:600; letter-spacing:.06em; color:var(--_muted)}
.fp-drawer-title{display:flex; align-items:center; gap:12px}
.fp-tile{flex:none; width:40px; height:40px; border-radius:10px; display:grid; place-items:center}
.fp-tile svg{width:24px; height:24px}
.fp-tile.sm{width:30px; height:30px; border-radius:8px; margin-top:1px}
.fp-tile.sm svg{width:18px; height:18px}
.fp-tile.img{background:none!important; overflow:hidden}
.fp-tile.img img{width:100%; height:100%; display:block; border-radius:inherit}
.fp-drawer h3{margin:0; font-size:18px; line-height:1.35}
.fp-drawer-subtitle{margin:2px 0 0; font-size:12px; color:var(--_muted)}
.fp-drawer-sum{margin:0; font-size:14.5px; line-height:1.75; color:var(--_fg)}
.fp-term-page{justify-self:start; font-size:12.5px; font-weight:600; color:var(--_request); text-decoration:none}
.fp-term-page:hover{text-decoration:underline}
.node.has-term{cursor:pointer}
.fp-summary{margin:0; color:var(--_muted); font-size:13px}

.fp-data{display:grid; gap:6px; min-width:0}
.fp-start{font-family:var(--_mono); font-size:12px; font-weight:500; word-break:break-all; padding:6px 10px; border-radius:6px; background:color-mix(in srgb,var(--c) 10%,transparent)}
.fp-dtabs{display:flex; flex-wrap:wrap; gap:2px; border-bottom:1px solid var(--_line)}
.fp-dtab{font:inherit; font-size:12px; font-weight:500; padding:4px 10px; border:0; border-bottom:2px solid transparent; margin-bottom:-1px; background:transparent; color:var(--_muted); cursor:pointer}
.fp-dtab[aria-selected="true"]{color:var(--_fg); border-bottom-color:var(--c)}
.fp pre{margin:0; font-family:var(--_mono); font-size:12px; line-height:1.55; background:var(--_lane); color:var(--_fg); border-radius:8px; padding:10px 12px; overflow:auto; max-height:260px}
.fp-data pre{white-space:pre-wrap; overflow-wrap:anywhere}
.sk{color:var(--_request)} .ss{color:var(--_response)} .sn{color:var(--_async)} .sl,.kw{color:var(--_internal); font-weight:500}

.fp-steps{list-style:none; margin:0; padding:0; display:grid; gap:2px; max-height:400px; overflow:auto; position:relative}
.fp-steps button{width:100%; text-align:left; display:grid; grid-template-columns:26px minmax(0,1fr); gap:8px; align-items:start;
  padding:7px 8px; border-radius:8px; border:0; background:transparent; color:inherit; font:inherit; cursor:pointer}
.fp-steps button:hover{background:var(--_lane)}
.fp-num{width:22px; height:22px; border-radius:50%; display:grid; place-items:center; font-family:var(--_mono); font-size:11px;
  border:1.5px solid var(--c); color:var(--c); font-variant-numeric:tabular-nums; margin-top:1px}
.fp-lbl{font-family:var(--_mono); font-size:12px; word-break:break-word; display:block}
.fp-rt{font-size:12px; color:var(--_muted); display:block}
.fp-steps li.past .fp-num{background:var(--c); color:var(--_bg)}
.fp-steps li.past .fp-lbl{color:var(--_muted)}
.fp-steps li.now button{background:var(--_lane)}
.fp-steps li.now .fp-num{background:var(--c); color:var(--_bg); box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 25%,transparent)}
.fp details summary{cursor:pointer; font-size:13px; font-weight:600}
/* Grid items default to min-width:auto, so a long line in the JSON would widen the card; let them shrink and scroll instead. */
.fp-card > *, .fp-card-body > *{min-width:0}
.fp details pre{margin-top:10px; max-height:320px}

.fp-insp{position:absolute; z-index:5; background:var(--_bg); border:1px solid var(--_line); border-radius:10px;
  box-shadow:0 14px 36px var(--_shadow); padding:12px 14px; display:grid; gap:8px; max-height:380px; overflow:auto}
/* Opening and closing: the communication details rise a little out of the line that was clicked, and a term's
   explanation slides in from the right. Pure CSS on the hidden attribute (display is transitioned as a discrete
   property and the open state starts from @starting-style), so the code that shows and hides them is unchanged;
   browsers without this support just show and hide them as before. */
.fp-insp, .fp-drawer{transition:opacity .18s ease, transform .22s cubic-bezier(.2,.8,.2,1), display .22s allow-discrete}
.fp-insp[hidden]{opacity:0; transform:translateY(6px) scale(.98)}
.fp-drawer[hidden]{opacity:0; transform:translateX(18px)}
@starting-style{
  .fp-insp:not([hidden]){opacity:0; transform:translateY(6px) scale(.98)}
  .fp-drawer:not([hidden]){opacity:0; transform:translateX(18px)}
}
.fp-insp{transform-origin:top center}
@media (prefers-reduced-motion: reduce){ .fp-insp, .fp-drawer{transition:none} }
.fp-insp-head{display:flex; align-items:center; gap:8px}
.fp-insp-head .fp-count{margin-right:auto}
.fp-close{border:0; background:transparent; color:var(--_muted); font:inherit; font-size:18px; line-height:1; width:28px; height:28px; border-radius:6px; cursor:pointer}
.fp-close:hover{background:var(--_lane); color:var(--_fg)}

.fp-error{border:1px solid var(--_error); border-radius:12px; padding:14px 16px; display:grid; gap:8px; background:var(--_bg)}
.fp-error h3{margin:0; font-size:14px; color:var(--_error)}
.fp-error ul{margin:0; padding-left:18px; display:grid; gap:4px; font-size:13px}
.fp-error code{font-family:var(--_mono); font-size:12px; color:var(--_muted)}
.fp-loading{color:var(--_muted); font-size:13px; padding:24px; border:1px dashed var(--_line); border-radius:12px; text-align:center}

/* SVG */
.lane-bg{fill:var(--_lane)}
.lane-title{fill:var(--_muted); font-family:var(--_mono); font-size:11px; letter-spacing:.08em}
.hist{fill:none; stroke-width:1.75; stroke-linecap:round; transition:stroke-opacity .15s}
.hg.past .hist{stroke-opacity:.5}
.hg.next .hist{stroke:var(--_muted); stroke-opacity:.45; stroke-dasharray:3 5}
.hg:hover .hist{stroke-opacity:1; stroke-width:2.5}
.lane,.node{transition:transform .45s cubic-bezier(.45,0,.55,1), opacity .25s}
.fp-svg.instant .lane,.fp-svg.instant .node{transition:opacity .25s}
.gone{opacity:0!important; pointer-events:none}
[data-r="hist"],.trail,.pill,.packet{transition:opacity .15s}
.fp-svg.moving [data-r="hist"],.fp-svg.moving .trail,.fp-svg.moving .pill,.fp-svg.moving .packet{opacity:0; transition:none}
.hit{fill:none; stroke:transparent; stroke-width:16; pointer-events:stroke; cursor:pointer}
.trail{fill:none; stroke:var(--c); stroke-width:2.75; stroke-linecap:round; stroke-linejoin:round; pointer-events:none}
.node .box{fill:var(--_bg); stroke:var(--_line); stroke-width:1.5; transition:stroke .2s, fill .2s}
.node{transition:opacity .25s}
.node .t{fill:var(--_fg); font-family:var(--_font); font-size:13px; font-weight:600}
.node .s{fill:var(--_muted); font-family:var(--_mono); font-size:10.5px}
.node.off{opacity:.3}
.node.from .box{stroke:var(--c); stroke-width:2}
.node.to .box{stroke:var(--c); stroke-width:2.5; fill:color-mix(in srgb,var(--c) 10%,var(--_bg))}
.fp-svg.seqmode [data-r="lanes"],.fp-svg.seqmode [data-r="nodes"],.fp-svg.seqmode [data-r="groups"]{display:none}
.grp rect{fill:color-mix(in srgb, var(--gc, var(--_muted)) 5%, transparent); stroke:var(--gc, var(--_muted)); stroke-opacity:.55; stroke-width:1.25}
.grp-dashed rect,.grp-dashed .sq-span{stroke-dasharray:6 4}
.grp-dotted rect,.grp-dotted .sq-span{stroke-dasharray:1.5 3.5; stroke-linecap:round}
.grp text{fill:var(--gc, var(--_muted)); font-family:var(--_font); font-size:11.5px; font-weight:600}
.grp{transition:opacity .25s}
.grp.off{opacity:.35}
.fp-svg.moving [data-r="groups"]{opacity:0; transition:none}
[data-r="groups"]{transition:opacity .2s}
.sq-span{stroke:var(--gc, var(--_muted)); stroke-width:1.5; stroke-opacity:.6; stroke-linecap:round}
.sq-grp text{fill:var(--gc, var(--_muted)); font-family:var(--_font); font-size:11px; font-weight:600}
.life{stroke:var(--_line); stroke-width:1.5; stroke-dasharray:4 4}
.act{fill:var(--_lane); stroke:var(--_muted); stroke-width:1}
.sq-n{fill:var(--_muted); font-family:var(--_mono); font-size:10px}
.sq-l{fill:var(--_muted); font-family:var(--_font); font-size:11px; cursor:pointer}
.sq-l.past{fill:var(--_fg)}
.sq-via{font-size:9.5px; font-weight:600; fill:var(--_muted); letter-spacing:.02em}
.sq-l.now{fill:var(--c); font-weight:700}
.sq-l:hover{text-decoration:underline}
.seqhead .t{font-size:12px}
.fp-svg.seqmode .hg.past .hist{stroke-opacity:.9}
.fp-svg.seqmode .hg.next .hist{stroke-opacity:.55}
.pulse{fill:none; stroke:var(--c); stroke-width:2; pointer-events:none}
.pk-halo{fill:var(--c); opacity:.22}
.pk-dot{fill:var(--c)}
.packet,.pill{cursor:pointer}
/* A tinted surface with a colored edge: a solid saturated fill glares on dark backgrounds and drowns thin text. */
.pill rect{fill:color-mix(in srgb, var(--c) 16%, var(--_bg)); stroke:var(--c); stroke-width:1.5}
.pill text{fill:var(--_fg); font-family:var(--_font); font-size:13px; font-weight:600; white-space:pre}
/* Monospace fonts have no Japanese glyphs, so only the code-like parts use them. */
.pill .code{font-family:var(--_mono); font-size:12px}
.pill .via{fill:var(--_muted); font-weight:500}
.pill .more{fill:var(--c)}
.pill:hover rect{fill:color-mix(in srgb, var(--c) 28%, var(--_bg))}
.arrowhead{fill:var(--c)}
`;
