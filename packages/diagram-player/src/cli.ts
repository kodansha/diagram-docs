import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import Ajv2020, { type ErrorObject } from 'ajv/dist/2020.js';
import decisionSchema from '../schema/decision.schema.json';
import statesSchema from '../schema/states.schema.json';
import flowSchema from '../schema/flow.schema.json';
import glossarySchema from '../schema/glossary.schema.json';
import systemSchema from '../schema/system.schema.json';
import { migrate } from './core/migrate.js';
import type { DecisionSpec, FlowSpec, GlossarySpec, Issue, StatesSpec, SystemSpec } from './core/types.js';
import { validateDecision, validateFlow, validateStates, validateGlossary, validateSystem, validateTermRefs } from './core/validate.js';

const HELP = `diagram-player <command>

  validate [paths...] [--json]
      flow / system（と system が指す glossary）/ decision（kind: "decision"）/ states（kind: "states"）の JSON を検証する。ディレクトリを渡すと中の *.json をすべて調べる（既定: カレント）。
      エラーがあれば終了コード 1。--json で結果を JSON で出力する（CI やエージェント向け）。
`;

const ajv = new Ajv2020({ allErrors: true, strict: false });
const checkSystem = ajv.compile(systemSchema);
const checkFlow = ajv.compile(flowSchema);
const checkGlossary = ajv.compile(glossarySchema);
const checkDecision = ajv.compile(decisionSchema);
const checkStates = ajv.compile(statesSchema);

const toPath = (instancePath: string) =>
  instancePath.split('/').filter(Boolean).reduce((acc, seg) => (/^\d+$/.test(seg) ? `${acc}[${seg}]` : acc ? `${acc}.${seg}` : seg), '');

function schemaMessage(e: ErrorObject): { path: string; message: string } {
  const path = toPath(e.instancePath);
  const p = e.params as Record<string, unknown>;
  switch (e.keyword) {
    case 'required': return { path: path ? `${path}.${p.missingProperty}` : String(p.missingProperty), message: `"${p.missingProperty}" は必須です` };
    case 'additionalProperties': return { path: path ? `${path}.${p.additionalProperty}` : String(p.additionalProperty), message: `"${p.additionalProperty}" は使えないキーです（綴りを確認してください）` };
    case 'enum': return { path, message: `次のどれかにしてください: ${(p.allowedValues as unknown[]).join(' | ')}` };
    case 'const': return { path, message: `${JSON.stringify(p.allowedValue)} にしてください` };
    case 'type': return { path, message: `型は ${p.type} にしてください` };
    case 'pattern': return { path, message: `形式が違います（${p.pattern}）` };
    case 'minItems': return { path, message: `${p.limit} 個以上必要です` };
    case 'minLength': return { path, message: '空にはできません' };
    case 'minimum': return { path, message: `${p.limit} 以上にしてください` };
    default: return { path, message: e.message ?? e.keyword };
  }
}

function listJSON(target: string): string[] {
  const st = statSync(target);
  if (st.isFile()) return target.endsWith('.json') ? [target] : [];
  return readdirSync(target).flatMap(name => {
    if (name.startsWith('.') || name === 'node_modules') return [];
    return listJSON(join(target, name));
  });
}

function readJSON(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function validateFiles(paths: string[]): { issues: Issue[]; checked: number } {
  const issues: Issue[] = [];
  const rel = (f: string) => relative(process.cwd(), f) || f;
  const systems = new Map<string, SystemSpec | null>(); // abs path → parsed system, or null if broken / missing
  const termIds = new Map<string, Set<string> | null>(); // system abs path → its glossary's term ids
  let checked = 0;

  const loadSystem = (abs: string): SystemSpec | null => {
    if (systems.has(abs)) return systems.get(abs)!;
    let doc: unknown;
    try { doc = readJSON(abs); } catch (e) {
      systems.set(abs, null);
      // A missing file is reported on the flow that points to it (see below), where it can be fixed.
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        issues.push({ level: 'error', file: rel(abs), path: '', message: `JSON として読めません: ${(e as Error).message}` });
      }
      return null;
    }
    checked++;
    const sys = checkDoc(doc, abs, 'system') as SystemSpec | null;
    systems.set(abs, sys);
    if (sys) {
      for (const [name, def] of Object.entries(sys.icons ?? {})) {
        if (def?.src && !/^https?:/.test(def.src)) {
          try { statSync(resolve(dirname(abs), def.src)); } catch {
            issues.push({ level: 'warning', file: rel(abs), path: `icons.${name}.src`, message: `画像 "${def.src}" が見つかりません（system.json からの相対パスで書いてください）` });
          }
        }
      }
      const ids = typeof sys.glossary === 'string' ? loadGlossary(resolve(dirname(abs), sys.glossary), rel(abs)) : null;
      termIds.set(abs, ids);
      issues.push(...validateTermRefs({ system: sys }, ids, rel(abs)));
    }
    return sys;
  };

  // The glossary a system points to: schema + duplicate checks. Returns its term ids, or null if unreadable.
  // Cached: a system and a decision can point at the same glossary; check (and count) it once.
  const glossaries = new Map<string, Set<string> | null>();
  const loadGlossary = (abs: string, from: string): Set<string> | null => {
    if (!glossaries.has(abs)) glossaries.set(abs, readGlossary(abs, from));
    return glossaries.get(abs)!;
  };
  const readGlossary = (abs: string, from: string): Set<string> | null => {
    const file = rel(abs);
    let doc: unknown;
    try { doc = migrate(readJSON(abs), file); } catch (e) {
      const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
      issues.push(missing
        ? { level: 'error', file: from, path: 'glossary', message: `用語集 "${file}" が見つかりません（system.json からの相対パスで書いてください）` }
        : { level: 'error', file, path: '', message: (e as Error).message.replace(`${file}: `, '') });
      return null;
    }
    checked++;
    const found: Issue[] = [];
    if (!checkGlossary(doc)) for (const e of checkGlossary.errors ?? []) found.push({ level: 'error', file, ...schemaMessage(e) });
    const seen = new Set(found.map(i => i.path));
    for (const i of validateGlossary(doc as GlossarySpec, file)) if (!seen.has(i.path)) found.push(i);
    issues.push(...found);
    const terms = (doc as GlossarySpec).terms;
    return new Set(Array.isArray(terms) ? terms.map(t => t?.id).filter(Boolean) : []);
  };

  // Schema + reference checks for one document. Returns the document if it has no errors.
  const checkDoc = (doc: unknown, abs: string, kind: 'system' | 'flow', system?: SystemSpec | null) => {
    const file = rel(abs);
    let spec: unknown;
    try { spec = migrate(doc, file); } catch (e) {
      issues.push({ level: 'error', file, path: 'specVersion', message: (e as Error).message.replace(`${file}: `, '') });
      return null;
    }
    const check = kind === 'system' ? checkSystem : checkFlow;
    const found: Issue[] = [];
    if (!check(spec)) {
      for (const e of check.errors ?? []) found.push({ level: 'error', file, ...schemaMessage(e) });
    }
    const semantic = kind === 'system'
      ? validateSystem(spec as SystemSpec, file)
      : validateFlow(spec as FlowSpec, system ?? null, file);
    const seen = new Set(found.map(i => i.path));
    for (const i of semantic) if (!seen.has(i.path)) found.push(i);
    issues.push(...found);
    return found.some(i => i.level === 'error') ? null : spec;
  };

  const flowIds = new Map<string, string>(); // `${system}#${id}` → file
  for (const file of paths) {
    const abs = resolve(file);
    let doc: unknown;
    try { doc = readJSON(abs); } catch (e) {
      issues.push({ level: 'error', file: rel(abs), path: '', message: `JSON として読めません: ${(e as Error).message}` });
      continue;
    }
    if (!doc || typeof doc !== 'object') continue;
    const o = doc as Record<string, unknown>;
    if ('nodes' in o || 'layers' in o) { loadSystem(abs); continue; }
    if (o.kind === 'decision' || o.kind === 'states') {
      checked++;
      const check = o.kind === 'decision' ? checkDecision : checkStates;
      if (!check(doc)) {
        for (const e of check.errors ?? []) issues.push({ level: 'error', file: rel(abs), ...schemaMessage(e) });
        continue;
      }
      const ids = typeof o.glossary === 'string' ? loadGlossary(resolve(dirname(abs), o.glossary), rel(abs)) : null;
      issues.push(...(o.kind === 'decision'
        ? validateDecision(doc as unknown as DecisionSpec, ids, rel(abs))
        : validateStates(doc as unknown as StatesSpec, ids, rel(abs))));
      continue;
    }
    // A flow is anything with steps or a system reference, so a flow whose `steps` is missing or misspelled is
    // still checked (and fails) instead of being skipped. Other JSON (package.json etc.) is ignored.
    if (!('steps' in o) && !('system' in o)) continue;
    checked++;
    let system: SystemSpec | null = null;
    let sysAbs = '';
    if (typeof o.system === 'string') {
      sysAbs = resolve(dirname(abs), o.system);
      system = loadSystem(sysAbs);
      if (!system && !issues.some(i => i.file === rel(sysAbs))) {
        issues.push({ level: 'error', file: rel(abs), path: 'system', message: `"${o.system}" が見つかりません（このフローファイルからの相対パスで書いてください）` });
      }
    }
    const flow = checkDoc(doc, abs, 'flow', system) as FlowSpec | null;
    if (flow && system) issues.push(...validateTermRefs({ flow }, termIds.get(sysAbs) ?? null, rel(abs)));
    if (flow && sysAbs) {
      const key = `${sysAbs}#${flow.id}`;
      const prev = flowIds.get(key);
      if (prev) issues.push({ level: 'error', file: rel(abs), path: 'id', message: `フロー id "${flow.id}" が ${prev} と重複しています` });
      else flowIds.set(key, rel(abs));
    }
  }
  return { issues, checked };
}

function main(argv: string[]) {
  const [cmd, ...rest] = argv;
  if (cmd !== 'validate') {
    process.stdout.write(HELP);
    process.exit(cmd && cmd !== '--help' && cmd !== '-h' ? 2 : 0);
  }
  const json = rest.includes('--json');
  const targets = rest.filter(a => a !== '--json');
  let files: string[] = [];
  for (const t of targets.length ? targets : ['.']) {
    try { files.push(...listJSON(t)); } catch {
      process.stderr.write(`見つかりません: ${t}\n`);
      process.exit(2);
    }
  }
  files = [...new Set(files.map(f => resolve(f)))];
  const { issues, checked } = validateFiles(files);
  const errors = issues.filter(i => i.level === 'error').length;
  const warnings = issues.length - errors;

  if (json) {
    process.stdout.write(JSON.stringify({ checked, errors, warnings, issues }, null, 2) + '\n');
  } else {
    const byFile = new Map<string, Issue[]>();
    for (const i of issues) byFile.set(i.file, [...(byFile.get(i.file) ?? []), i]);
    for (const [file, list] of byFile) {
      const mark = list.some(i => i.level === 'error') ? '✖' : '⚠';
      process.stdout.write(`${mark} ${file}\n`);
      for (const i of list) process.stdout.write(`    ${i.level === 'error' ? 'error' : 'warn '}  ${i.path || '(file)'}  ${i.message}\n`);
    }
    if (checked === 0) process.stdout.write('diagram-player の JSON（system / flow）が見つかりませんでした\n');
    else process.stdout.write(`${byFile.size ? '\n' : ''}${checked} ファイルを検証: エラー ${errors} 件, 警告 ${warnings} 件\n`);
  }
  process.exit(errors > 0 || checked === 0 ? 1 : 0);
}

main(process.argv.slice(2));
