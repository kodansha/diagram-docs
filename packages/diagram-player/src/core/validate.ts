import builtinIcons from '../icons/builtin.json';
import { STATES_LABELS, STATES_STATE_FIELDS, STATES_TRANSITION_FIELDS, STEP_TYPES, type Bundle, type DecisionSpec, type FlowSpec, type StatesSpec, type GlossarySpec, type GroupSpec, type Issue, type SystemSpec } from './types.js';

/**
 * Checks that JSON Schema cannot express: references between nodes, layers, flows and icons.
 * Shared by the CLI (after schema validation) and the browser element (instead of drawing a broken diagram).
 * Also does light shape checks so the browser gives a readable message without bundling a schema validator.
 */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export const BUILTIN_ICON_NAMES: readonly string[] = Object.keys(builtinIcons);

export function validateSystem(system: SystemSpec, file = 'system.json'): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });
  const warn = (path: string, message: string) => issues.push({ level: 'warning', file, path, message });
  const checkColor = (path: string, v: unknown) => {
    if (v !== undefined && !/^[0-9A-Fa-f]{6}$/.test(String(v))) err(path, '色は "ED7100" のような6桁の16進数にしてください（# なし）');
  };

  if (!isStr(system.name)) err('name', 'name（システム名）は必須です');
  if (!Array.isArray(system.layers) || system.layers.length === 0) {
    err('layers', 'layers に1つ以上の列を定義してください');
    return issues;
  }
  if (!Array.isArray(system.nodes) || system.nodes.length === 0) {
    err('nodes', 'nodes に1つ以上のノードを定義してください');
    return issues;
  }

  const layerIds = new Set<string>();
  system.layers.forEach((l, i) => {
    if (!isObj(l) || !isStr(l.id)) return err(`layers[${i}].id`, 'id は必須です');
    if (layerIds.has(l.id)) err(`layers[${i}].id`, `列 "${l.id}" が重複しています`);
    layerIds.add(l.id);
    if (!isStr(l.label)) err(`layers[${i}].label`, 'label は必須です');
    checkColor(`layers[${i}].color`, l.color);
  });

  const icons = new Set([...BUILTIN_ICON_NAMES, ...Object.keys(system.icons ?? {})]);
  system.layers.forEach((l, i) => {
    if (isObj(l) && l.icon !== undefined && !icons.has(l.icon)) {
      warn(`layers[${i}].icon`, `アイコン "${l.icon}" が見つかりません。アイコンなしで描画します（system.json の icons で追加できます）`);
    }
  });
  const nodeIds = new Set<string>();
  const cells = new Map<string, string>();
  system.nodes.forEach((n, i) => {
    const p = `nodes[${i}]`;
    if (!isObj(n) || !isStr(n.id)) return err(`${p}.id`, 'id は必須です');
    if (nodeIds.has(n.id)) err(`${p}.id`, `ノード "${n.id}" が重複しています`);
    nodeIds.add(n.id);
    if (!isStr(n.label)) err(`${p}.label`, 'label は必須です');
    if (!layerIds.has(n.layer)) {
      err(`${p}.layer`, `列 "${String(n.layer)}" は layers にありません（使える列: ${[...layerIds].join(', ')}）`);
    }
    if (typeof n.row !== 'number' || !Number.isInteger(n.row) || n.row < 0) {
      err(`${p}.row`, 'row は 0 以上の整数にしてください');
    } else {
      const cell = `${n.layer}#${n.row}`;
      const other = cells.get(cell);
      if (other) err(`${p}.row`, `"${n.id}" と "${other}" が同じ位置（${n.layer} 列 ${n.row} 行目）に重なっています`);
      else cells.set(cell, n.id);
    }
    checkColor(`${p}.color`, n.color);
    if (n.icon !== undefined && !icons.has(n.icon)) {
      warn(`${p}.icon`, `アイコン "${n.icon}" が見つかりません。アイコンなしで描画します（system.json の icons で追加できます）`);
    }
  });

  const groupIds = new Set<string>();
  const parentOf = new Map<string, string>();
  // Shape problems are reported, never thrown: the browser shows these issues instead of the diagram, and
  // the CLI runs this even after the schema check failed.
  const groups: unknown[] = system.groups === undefined ? [] : Array.isArray(system.groups) ? system.groups : [];
  if (system.groups !== undefined && !Array.isArray(system.groups)) err('groups', 'groups は配列で書いてください');
  (groups as GroupSpec[]).forEach((g, i) => {
    const p = `groups[${i}]`;
    if (!isObj(g) || !isStr(g.id)) return err(`${p}.id`, 'id は必須です');
    if (groupIds.has(g.id)) err(`${p}.id`, `枠 "${g.id}" が重複しています`);
    groupIds.add(g.id);
    if (!isStr(g.label)) err(`${p}.label`, 'label は必須です');
    checkColor(`${p}.color`, g.color);
    if (g.style !== undefined && !['solid', 'dashed', 'dotted'].includes(g.style)) err(`${p}.style`, 'style は solid・dashed・dotted のどれかにしてください');
    if (g.icon !== undefined && !icons.has(g.icon)) warn(`${p}.icon`, `アイコン "${g.icon}" が見つかりません。アイコンなしで描画します`);
    if (g.parent !== undefined) parentOf.set(g.id, g.parent);
  });
  (groups as GroupSpec[]).forEach((g, i) => {
    if (!isObj(g) || g.parent === undefined) return;
    if (!groupIds.has(g.parent)) return err(`groups[${i}].parent`, `枠 "${g.parent}" は groups にありません`);
    const seen = new Set([g.id]);
    for (let q = parentOf.get(g.id); q !== undefined; q = parentOf.get(q)) {
      if (seen.has(q)) return err(`groups[${i}].parent`, `枠 "${g.id}" の parent がたどると自分に戻ります`);
      seen.add(q);
    }
  });
  system.nodes.forEach((n, i) => {
    if (isObj(n) && n.group !== undefined && !groupIds.has(n.group)) {
      err(`nodes[${i}].group`, `枠 "${String(n.group)}" は groups にありません（使える枠: ${[...groupIds].join(', ') || 'なし'}）`);
    }
  });

  if (system.icons !== undefined && !isObj(system.icons)) err('icons', 'icons はアイコン名をキーにしたオブジェクトで書いてください');
  for (const [name, def] of Object.entries(isObj(system.icons) ? system.icons : {})) {
    if (!isObj(def) || (!isStr(def.path) && !isStr(def.src))) err(`icons.${name}`, 'path（24×24 の SVG パス）か src（画像ファイル）のどちらかが要ります');
    else if (isStr(def.path) && !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\-\s e]+$/.test(def.path)) err(`icons.${name}.path`, 'SVG パスに使えない文字が含まれています');
    if (isObj(def) && def.hex !== undefined && !/^[0-9A-Fa-f]{6}$/.test(String(def.hex))) err(`icons.${name}.hex`, 'hex は "635BFF" のような6桁の16進数にしてください');
  }
  return issues;
}

export function validateFlow(flow: FlowSpec, system: SystemSpec | null, file = 'flow.json'): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });

  if (!isStr(flow.id)) err('id', 'id は必須です');
  else if (!/^[a-z0-9][a-z0-9-]*$/.test(flow.id)) err('id', 'id は英小文字・数字・ハイフンで書いてください（URLの #id に使うため）');
  if (!isStr(flow.title)) err('title', 'title は必須です');
  if (!Array.isArray(flow.steps) || flow.steps.length === 0) {
    err('steps', 'steps に1つ以上のステップを書いてください');
    return issues;
  }

  const nodeIds = system ? new Set(system.nodes.map(n => n.id)) : null;
  const known = nodeIds ? [...nodeIds].join(', ') : '';
  flow.steps.forEach((s, i) => {
    const p = `steps[${i}]`;
    if (!isObj(s)) return err(p, 'ステップはオブジェクトで書いてください');
    for (const end of ['from', 'to'] as const) {
      const v = s[end];
      if (!isStr(v)) err(`${p}.${end}`, `${end} は必須です`);
      else if (nodeIds && !nodeIds.has(v)) err(`${p}.${end}`, `ノード "${v}" は system.json にありません（あるノード: ${known}）`);
    }
    if (!STEP_TYPES.includes(s.type)) {
      err(`${p}.type`, `type "${String(s.type)}" は使えません（${STEP_TYPES.join(' | ')}）`);
    } else if (s.from === s.to && s.type !== 'internal') {
      err(`${p}.type`, `from と to が同じ（${s.from}）なので type は "internal" にしてください`);
    } else if (s.from !== s.to && s.type === 'internal') {
      err(`${p}.type`, `"internal" は from と to が同じノードのときだけ使えます（${s.from} → ${s.to}）`);
    }
    if (!isStr(s.label)) err(`${p}.label`, 'label は必須です');
    if (s.via !== undefined && !isStr(s.via)) err(`${p}.via`, 'via は空でない文字列にしてください（例: http, aws-api）');
    if (s.data !== undefined) {
      if (!isObj(s.data)) err(`${p}.data`, 'data はオブジェクトで書いてください');
      else if (s.data.start !== undefined && typeof s.data.start !== 'string') err(`${p}.data.start`, 'data.start は文字列にしてください');
    }
  });
  return issues;
}

/** Shape checks for glossary.json that JSON Schema can't express (duplicate ids). */
export function validateGlossary(glossary: GlossarySpec, file = 'glossary.json'): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });
  if (!Array.isArray(glossary.terms)) { err('terms', 'terms は配列で書いてください'); return issues; }
  const ids = new Set<string>();
  glossary.terms.forEach((t, i) => {
    const p = `terms[${i}]`;
    if (!isObj(t) || !isStr(t.id)) return err(`${p}.id`, 'id は必須です');
    if (ids.has(t.id)) err(`${p}.id`, `用語 "${t.id}" が重複しています`);
    ids.add(t.id);
    if (!isStr(t.title)) err(`${p}.title`, 'title は必須です');
    if (!isStr(t.summary)) err(`${p}.summary`, 'summary（ひとことで言うと何か）は必須です');
    if (t.color !== undefined && !/^[0-9A-Fa-f]{6}$/.test(String(t.color))) err(`${p}.color`, '色は "ED7100" のような6桁の16進数にしてください（# なし）');
    if (t.links !== undefined && !Array.isArray(t.links)) err(`${p}.links`, 'links は配列で書いてください');
    (Array.isArray(t.links) ? t.links : []).forEach((l, j) => {
      if (!isObj(l) || !isStr(l.url) || !/^https?:\/\//.test(l.url)) err(`${p}.links[${j}].url`, 'url は http:// か https:// で始めてください');
    });
  });
  return issues;
}

/**
 * Every `terms` entry in the system and the flows must name a glossary term. `termIds` is null when the
 * system has no glossary (or it could not be read).
 */
export function validateTermRefs(
  target: { system?: SystemSpec; flow?: FlowSpec }, termIds: Set<string> | null, file: string,
): Issue[] {
  const issues: Issue[] = [];
  const check = (path: string, refs: unknown) => {
    if (refs === undefined) return;
    if (!Array.isArray(refs)) { issues.push({ level: 'error', file, path, message: 'terms は用語 id の配列で書いてください' }); return; }
    refs.forEach((id, k) => {
      if (termIds && termIds.has(id)) return;
      issues.push({
        level: 'error', file, path: `${path}[${k}]`,
        message: termIds ? `用語 "${String(id)}" は用語集にありません` : `用語 "${String(id)}" を使っていますが、system.json に glossary（用語集のファイル）がありません`,
      });
    });
  };
  // Shape errors in these lists are reported by the other checks; here they are only skipped.
  const each = (list: unknown, f: (x: Record<string, unknown>, i: number) => void) =>
    Array.isArray(list) && list.forEach((x, i) => { if (isObj(x)) f(x, i); });
  each(target.system?.nodes, (n, i) => check(`nodes[${i}].terms`, n.terms));
  each(target.system?.groups, (g, i) => check(`groups[${i}].terms`, g.terms));
  each(target.flow?.steps, (s, i) => check(`steps[${i}].terms`, s.terms));
  return issues;
}

/** Validate a whole player bundle, including duplicate flow ids across files. */
export function validateBundle(bundle: Bundle, files: { system?: string; flows?: string[]; glossary?: string } = {}): Issue[] {
  const issues = validateSystem(bundle.system, files.system);
  const systemOk = !issues.some(i => i.level === 'error');
  let termIds: Set<string> | null = null;
  if (bundle.glossary !== undefined) {
    issues.push(...validateGlossary({ specVersion: 1, terms: bundle.glossary }, files.glossary));
    // A malformed glossary is reported above; treat it as having no terms rather than throwing here.
    termIds = new Set(Array.isArray(bundle.glossary) ? bundle.glossary.filter(isObj).map(t => t.id) : []);
  }
  issues.push(...validateTermRefs({ system: bundle.system }, termIds, files.system ?? 'system.json'));
  const seen = new Map<string, string>();
  bundle.flows.forEach((f, i) => {
    const file = files.flows?.[i] ?? `flows[${i}]`;
    issues.push(...validateFlow(f, systemOk ? bundle.system : null, file));
    issues.push(...validateTermRefs({ flow: f }, termIds, file));
    if (isStr(f.id)) {
      const prev = seen.get(f.id);
      if (prev) issues.push({ level: 'error', file, path: 'id', message: `フロー id "${f.id}" が ${prev} と重複しています` });
      else seen.set(f.id, file);
    }
  });
  return issues;
}

/** Checks for a decision that its schema cannot express: unique ids, cases naming real rules, results that agree with the rule. */
export function validateDecision(spec: DecisionSpec, termIds: Set<string> | null, file = 'decision.json'): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });
  if (!Array.isArray(spec.rules) || !Array.isArray(spec.cases) || !Array.isArray(spec.inputs)) {
    err('', 'inputs・rules・cases は配列で書いてください');
    return issues;
  }
  const ruleIds = new Map<string, DecisionSpec['rules'][number]>();
  spec.rules.forEach((r, i) => {
    if (ruleIds.has(r.id)) err(`rules[${i}].id`, `規則の id "${r.id}" が重複しています`);
    ruleIds.set(r.id, r);
    (r.terms ?? []).forEach((t, j) => {
      if (termIds && !termIds.has(t)) err(`rules[${i}].terms[${j}]`, `用語 "${t}" が用語集にありません`);
    });
  });
  const keys = new Set(spec.inputs.map(x => x.key));
  spec.inputs.forEach((x, i) => {
    if (x.term && termIds && !termIds.has(x.term)) err(`inputs[${i}].term`, `用語 "${x.term}" が用語集にありません`);
  });
  const caseIds = new Set<string>();
  spec.cases.forEach((c, i) => {
    if (caseIds.has(c.id)) err(`cases[${i}].id`, `例の id "${c.id}" が重複しています`);
    caseIds.add(c.id);
    for (const k of Object.keys(c.input ?? {})) if (!keys.has(k)) err(`cases[${i}].input.${k}`, `"${k}" は inputs にありません`);
    const rule = ruleIds.get(c.rule);
    if (!rule) { err(`cases[${i}].rule`, `規則 "${c.rule}" がありません（ある id: ${[...ruleIds.keys()].join(', ')}）`); return; }
    const e = c.expect ?? {};
    const forms = [e.uri, e.status, e.value].filter(x => x !== undefined).length;
    if (forms !== 1) { err(`cases[${i}].expect`, 'expect には uri（書き換えたパス）・status（応答）・value（通したときのこと）のどれか 1 つを書いてください'); return; }
    const kind = e.status === undefined ? ['pass', 'rewrite'] : e.status >= 500 ? ['error'] : e.status >= 400 ? ['reject'] : ['redirect'];
    if (!kind.includes(rule.outcome)) err(`cases[${i}].expect`, `規則 "${rule.id}" は ${rule.outcome} なのに、結果が ${e.status ?? 'uri'} になっています`);
  });
  return issues;
}

/** Checks for a state machine that its schema cannot express: ids, references, grid cells, scenarios that follow the arrows. */
export function validateStates(spec: StatesSpec, termIds: Set<string> | null, file = 'states.json'): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });
  const warn = (path: string, message: string) => issues.push({ level: 'warning', file, path, message });
  if (!Array.isArray(spec.states) || !Array.isArray(spec.transitions) || !Array.isArray(spec.scenarios)) {
    err('', 'states・transitions・scenarios は配列で書いてください');
    return issues;
  }
  const states = new Set<string>();
  const cells = new Map<string, string>();
  spec.states.forEach((s, i) => {
    if (states.has(s.id)) err(`states[${i}].id`, `状態の id "${s.id}" が重複しています`);
    states.add(s.id);
    const cell = `${s.pos?.col},${s.pos?.row}`;
    if (cells.has(cell)) err(`states[${i}].pos`, `"${cells.get(cell)}" と同じ場所です`);
    cells.set(cell, s.id);
    (s.terms ?? []).forEach((t, j) => { if (termIds && !termIds.has(t)) err(`states[${i}].terms[${j}]`, `用語 "${t}" が用語集にありません`); });
  });
  if (!states.has(spec.start?.to)) err('start.to', `状態 "${spec.start?.to}" がありません`);
  const trs = new Map<string, StatesSpec['transitions'][number]>();
  spec.transitions.forEach((t, i) => {
    if (trs.has(t.id)) err(`transitions[${i}].id`, `遷移の id "${t.id}" が重複しています`);
    trs.set(t.id, t);
    if (!states.has(t.from)) err(`transitions[${i}].from`, `状態 "${t.from}" がありません`);
    if (!states.has(t.to)) err(`transitions[${i}].to`, `状態 "${t.to}" がありません`);
  });
  spec.scenarios.forEach((s, i) => {
    let at = s.from ?? spec.start?.to;
    if (s.from && !states.has(s.from)) err(`scenarios[${i}].from`, `状態 "${s.from}" がありません`);
    s.steps.forEach((id, j) => {
      const t = trs.get(id);
      if (!t) { err(`scenarios[${i}].steps[${j}]`, `遷移 "${id}" がありません`); return; }
      if (t.from !== at) err(`scenarios[${i}].steps[${j}]`, `"${id}" は「${t.from}」からの遷移ですが、ここでは「${at}」にいます`);
      at = t.to;
    });
  });
  if (spec.labels !== undefined) {
    if (!isObj(spec.labels)) err('labels', 'labels は「キー: 表示する言葉」のオブジェクトで書いてください');
    else for (const [k, v] of Object.entries(spec.labels)) {
      if (!Object.hasOwn(STATES_LABELS, k)) warn(`labels.${k}`, `"${k}" は使われないキーです。無視します（使えるキー: ${Object.keys(STATES_LABELS).join(', ')}）`);
      else if (!isStr(v)) err(`labels.${k}`, 'labels の値は空でない文字列にしてください');
    }
  }
  checkStateFields(spec, err, warn);
  return issues;
}

type Report = (path: string, message: string) => void;

/** Whether a row would show something for this item: the same test the player uses (empty text and empty lists show nothing). */
function hasFieldValue(item: unknown, key: string, standard: boolean): boolean {
  if (!isObj(item)) return false;
  const v = standard ? item[key] : isObj(item.fields) ? item.fields[key] : undefined;
  if (key === 'by' && standard) return v === 'job' || v === 'person';
  return isStr(v) || (Array.isArray(v) && v.some(isStr));
}
const FIELD_KEY = /^[A-Za-z][A-Za-z0-9_-]*$/;

/** fields: well-formed rows, free values that some row shows, rows that some item fills. */
function checkStateFields(spec: StatesSpec, err: Report, warn: Report) {
  const kinds = [
    { kind: 'transition', std: STATES_TRANSITION_FIELDS, items: spec.transitions as { fields?: unknown }[], at: 'transitions' },
    { kind: 'state', std: STATES_STATE_FIELDS, items: spec.states as { fields?: unknown }[], at: 'states' },
  ] as const;
  if (spec.fields !== undefined && !isObj(spec.fields)) { err('fields', 'fields は { "transition": [...], "state": [...] } の形で書いてください'); return; }
  for (const k of Object.keys(spec.fields ?? {})) {
    if (k !== 'transition' && k !== 'state') warn(`fields.${k}`, `"${k}" は使われないキーです。無視します（使えるキー: transition, state）`);
  }
  for (const { kind, std, items, at } of kinds) {
    const stdKeys = new Set(std.map(f => f.key));
    const given = (spec.fields as Record<string, unknown> | undefined)?.[kind];
    let shown: Set<string>;
    if (given === undefined) shown = stdKeys;
    else if (!Array.isArray(given)) { err(`fields.${kind}`, `fields.${kind} は配列で書いてください`); continue; }
    else {
      shown = new Set();
      given.forEach((f, i) => {
        const p = `fields.${kind}[${i}]`;
        if (!isObj(f) || !isStr(f.key)) return err(`${p}.key`, 'key は必須です');
        if (shown.has(f.key)) err(`${p}.key`, `"${f.key}" が重複しています`);
        shown.add(f.key);
        if (!stdKeys.has(f.key) && !FIELD_KEY.test(f.key)) err(`${p}.key`, 'key は英字で始め、英数字・-・_ で書いてください');
        if (f.label !== undefined && !isStr(f.label)) err(`${p}.label`, 'label は空でない文字列にしてください');
        if (f.empty !== undefined && !isStr(f.empty)) err(`${p}.empty`, 'empty は空でない文字列にしてください');
        const key = f.key;
        if (f.empty === undefined && Array.isArray(items) && !items.some(it => hasFieldValue(it, key, stdKeys.has(key)))) {
          warn(`${p}.key`, stdKeys.has(key)
            ? `どの ${at} にも "${key}" の値が無いため、この行は表示されません（empty を書くと、値が無いときの言葉を出せます）`
            : `どの ${at} の fields にも "${key}" の値が無いため、この行は表示されません（empty を書くと、値が無いときの言葉を出せます）`);
        }
      });
    }
    if (!Array.isArray(items)) continue;
    items.forEach((it, i) => {
      if (!isObj(it) || it.fields === undefined) return;
      const p = `${at}[${i}].fields`;
      if (!isObj(it.fields)) return err(p, 'fields は「キー: 文字列（または文字列の配列）」のオブジェクトで書いてください');
      for (const [k, v] of Object.entries(it.fields)) {
        if (stdKeys.has(k)) { err(`${p}.${k}`, `"${k}" は標準の項目です。fields の外に書いてください`); continue; }
        if (!(isStr(v) || (Array.isArray(v) && v.every(isStr)))) err(`${p}.${k}`, '値は空でない文字列か、その配列にしてください');
        if (!shown.has(k)) warn(`${p}.${k}`, `"${k}" は fields.${kind} に無いため、表示されません`);
      }
    });
  }
}
